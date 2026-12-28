import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  Plus,
  QrCode,
  RotateCcw,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import {
  Caixinha,
  LedgerEntry,
  LedgerType,
  Member,
  PaymentMethod,
  Receipt,
} from '../types';
import {
  calculateLateInterest,
  compressReceiptImage,
  formatBRL,
  formatDateBR,
  getLedgerStatusLabel,
  getLedgerTypeLabel,
  isEntryOverdue,
  MONTH_NAMES,
  todayISO,
} from '../lib/finance';
import {
  buildGroupPendingSummaryMessage,
  buildOverdueMessage,
  buildPaymentConfirmationMessage,
  buildReminderMessage,
} from '../lib/pixPayload';
import { Modal } from './Modal';
import { OfficialPixBanner } from './OfficialPixBanner';
import { PixQrModal } from './PixQrModal';
import { ShareMessageModal, ShareMessageTemplate } from './ShareMessageModal';

export function UploadReceiptModal({
  open,
  entry,
  availableEntries,
  initialFile,
  caixinha,
  onClose,
  onSubmit,
  onNotify,
}: {
  open: boolean;
  entry: LedgerEntry | null;
  availableEntries?: LedgerEntry[];
  initialFile?: File | null;
  caixinha: Caixinha;
  onClose: () => void;
  onSubmit: (
    entry: LedgerEntry,
    input: {
      amount: number;
      paymentDate: string;
      paymentMethod: PaymentMethod;
      imageDataUrl: string;
      fileName: string;
      notes?: string;
    }
  ) => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [selectedEntryId, setSelectedEntryId] = useState('');
  const [amount, setAmount] = useState(0);
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const activeEntry = useMemo(() => {
    if (entry) return entry;
    if (availableEntries && availableEntries.length > 0) {
      return availableEntries.find((e) => e.id === selectedEntryId) || availableEntries[0];
    }
    return null;
  }, [entry, availableEntries, selectedEntryId]);

  // Reset form when modal opens with a new entry or shared file
  useEffect(() => {
    if (!open) return;
    if (entry) {
      setSelectedEntryId(entry.id);
    } else if (availableEntries && availableEntries.length > 0) {
      setSelectedEntryId((prev) =>
        availableEntries.some((e) => e.id === prev) ? prev : availableEntries[0].id
      );
    } else {
      setSelectedEntryId('');
    }
    setPaymentDate(todayISO());
    setNotes('');
    setError('');
    if (!initialFile) {
      setImageDataUrl('');
      setFileName('');
    }
  }, [open, entry, availableEntries, initialFile]);

  // Auto-process file received from Android Web Share Target
  useEffect(() => {
    if (!open || !initialFile) return;
    let cancelled = false;
    setError('');
    setFileName(initialFile.name.slice(0, 100));
    compressReceiptImage(initialFile)
      .then((compressed) => {
        if (!cancelled) {
          setImageDataUrl(compressed);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setImageDataUrl('');
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível ler o arquivo compartilhado. Envie uma imagem (JPG/PNG).'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, initialFile]);

  // Sync default amount when active entry changes
  useEffect(() => {
    if (activeEntry && open) {
      const remaining = Math.max(0, activeEntry.expectedAmount - activeEntry.paidAmount);
      setAmount(remaining > 0 ? Number(remaining.toFixed(2)) : activeEntry.expectedAmount);
    }
  }, [activeEntry, open]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressReceiptImage(file);
      setImageDataUrl(compressed);
      setFileName(file.name.slice(0, 100));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar arquivo.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeEntry) {
      setError('Selecione a qual lançamento este comprovante pertence.');
      return;
    }
    if (!imageDataUrl) {
      setError('Anexe a foto ou imagem do comprovante de pagamento.');
      return;
    }
    if (amount <= 0) {
      setError('Informe um valor válido.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await onSubmit(activeEntry, {
        amount,
        paymentDate,
        paymentMethod,
        imageDataUrl,
        fileName: fileName || 'comprovante.jpg',
        notes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao enviar comprovante.');
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;
  if (!activeEntry && !(availableEntries && availableEntries.length > 0)) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Enviar comprovante de pagamento"
      subtitle={
        activeEntry
          ? activeEntry.label
          : 'Selecione o lançamento correspondente ao comprovante recebido'
      }
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {initialFile && (
          <div className="p-3 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 text-xs text-teal-900 dark:text-teal-200">
            <strong>Comprovante recebido de outro aplicativo.</strong> Escolha o lançamento correto,
            confira o valor e toque em Enviar para conferência.
          </div>
        )}

        {!entry && availableEntries && availableEntries.length > 0 && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Qual lançamento você pagou? *
            </label>
            <select
              value={activeEntry?.id || ''}
              onChange={(e) => setSelectedEntryId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {availableEntries.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.memberName ? `${item.memberName} — ` : ''}
                  {item.label} ({formatBRL(Math.max(0, item.expectedAmount - item.paidAmount) || item.expectedAmount)} · venc. {formatDateBR(item.dueDate)})
                </option>
              ))}
            </select>
          </div>
        )}

        <OfficialPixBanner
          pix={caixinha.officialPix}
          canEdit={false}
          defaultAmount={amount}
          txDescription={activeEntry?.label}
          txid={activeEntry?.id.slice(0, 20)}
          onCopied={onNotify}
        />

        {error && (
          <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Valor pago (R$)
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Data pagamento
            </label>
            <input
              type="date"
              required
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Forma
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="pix">PIX</option>
              <option value="deposit">Depósito</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Imagem do comprovante (JPG/PNG) *
          </label>
          <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 hover:border-teal-600 cursor-pointer transition-colors">
            <Upload className="w-5 h-5 text-slate-500" />
            <span className="text-xs text-slate-600 dark:text-slate-400">
              {fileName ? `Selecionado: ${fileName}` : 'Clique para selecionar ou tirar foto do comprovante'}
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
          {imageDataUrl && imageDataUrl.startsWith('data:image/') && (
            <img
              src={imageDataUrl}
              alt="Prévia do comprovante"
              className="mt-3 max-h-48 w-full object-contain rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
            />
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Observação (opcional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: Transferido da conta conjunta"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Enviando...' : 'Enviar para conferência'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function LedgerView({
  caixinha,
  isAdminView,
  members,
  ledger,
  onMarkPaid,
  onAddCustomEntry,
  onUploadReceipt,
  onNotify,
}: {
  caixinha: Caixinha;
  isAdminView: boolean;
  members: Member[];
  ledger: LedgerEntry[];
  onMarkPaid: (entry: LedgerEntry, amount: number, paidDate: string) => Promise<void>;
  onAddCustomEntry: (input: {
    member: Member;
    type: LedgerType;
    month: number;
    year: number;
    label: string;
    dueDate: string;
    expectedAmount: number;
    paidAmount: number;
  }) => Promise<void>;
  onUploadReceipt: (entry: LedgerEntry) => void;
  onNotify: (msg: string) => void;
}) {
  const [nameFilter, setNameFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [newOpen, setNewOpen] = useState(false);

  // Modais Etapa 1: PIX QR Code e Mensagens prontas
  const [pixTarget, setPixTarget] = useState<{ entry: LedgerEntry; amount: number } | null>(null);
  const [shareState, setShareState] = useState<{
    open: boolean;
    title: string;
    subtitle?: string;
    initialText?: string;
    templates?: ShareMessageTemplate[];
    initialTemplateId?: string;
  }>({ open: false, title: '' });

  // Novo lançamento avulso
  const [selectedMemberId, setSelectedMemberId] = useState(members[0]?.id || '');
  const [newType, setNewType] = useState<LedgerType>('min_interest');
  const [newMonth, setNewMonth] = useState(new Date().getMonth() + 1);
  const [newLabel, setNewLabel] = useState('');
  const [newDueDate, setNewDueDate] = useState(todayISO());
  const [newAmount, setNewAmount] = useState(0);
  const [newPaidNow, setNewPaidNow] = useState(false);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    return ledger.filter((e) => {
      if (isAdminView && nameFilter.trim() && !e.memberName.toLowerCase().includes(nameFilter.trim().toLowerCase())) {
        return false;
      }
      if (monthFilter !== 'all' && e.referenceMonth !== Number(monthFilter)) return false;
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (statusFilter !== 'all') {
        const overdue = isEntryOverdue(e);
        if (statusFilter === 'overdue' && !overdue) return false;
        if (statusFilter === 'paid' && e.status !== 'paid') return false;
        if (statusFilter === 'in_review' && e.status !== 'in_review') return false;
        if (statusFilter === 'pending' && (e.status !== 'pending' || overdue)) return false;
      }
      return true;
    });
  }, [ledger, isAdminView, nameFilter, monthFilter, typeFilter, statusFilter]);

  const hasFilters =
    nameFilter.trim() !== '' || monthFilter !== 'all' || typeFilter !== 'all' || statusFilter !== 'all';

  async function handleCreateEntry(e: React.FormEvent) {
    e.preventDefault();
    const member = members.find((m) => m.id === selectedMemberId) || members[0];
    if (!member || !newLabel.trim() || newAmount <= 0) return;
    setSaving(true);
    try {
      await onAddCustomEntry({
        member,
        type: newType,
        month: newMonth,
        year: caixinha.year,
        label: newLabel.trim(),
        dueDate: newDueDate,
        expectedAmount: newAmount,
        paidAmount: newPaidNow ? newAmount : 0,
      });
      setNewOpen(false);
      setNewLabel('');
      setNewAmount(0);
      setNewPaidNow(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {isAdminView ? 'Lançamentos e mensalidades' : 'Meus pagamentos e pendências'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Juros de atraso configurados: {caixinha.rules.lateInterestRate}% ao mês (juros sobre juros) após o vencimento.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdminView && (
            <button
              type="button"
              onClick={() => {
                const filterParts = [
                  monthFilter !== 'all' ? MONTH_NAMES[Number(monthFilter) - 1] : '',
                  typeFilter !== 'all' ? getLedgerTypeLabel(typeFilter as LedgerType) : '',
                ].filter(Boolean);
                const text = buildGroupPendingSummaryMessage({
                  caixinha,
                  entries: filtered,
                  filterLabel: filterParts.length > 0 ? filterParts.join(' · ') : 'Todos os lançamentos',
                });
                setShareState({
                  open: true,
                  title: 'Resumo de pendências para o grupo',
                  subtitle: 'Edite se desejar e compartilhe no grupo ou copie o texto.',
                  initialText: text,
                });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              Resumo p/ grupo
            </button>
          )}
          {isAdminView && members.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedMemberId(members[0]?.id || '');
                setNewOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Novo lançamento
            </button>
          )}
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        {isAdminView && (
          <div className="flex-1 min-w-[160px]">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Nome</label>
            <input
              type="text"
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
              placeholder="Filtrar participante..."
              className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
        )}
        <div className="min-w-[130px]">
          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Mês</label>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          >
            <option value="all">Todos</option>
            {MONTH_NAMES.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-[140px]">
          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Tipo</label>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          >
            <option value="all">Todos</option>
            <option value="installment">Mensalidade</option>
            <option value="min_interest">Meta de juros</option>
            <option value="raffle">Rifa</option>
            <option value="loan_interest">Juros empréstimo</option>
            <option value="schedule_penalty">Multa agendamento</option>
          </select>
        </div>
        <div className="min-w-[135px]">
          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Situação</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          >
            <option value="all">Todas</option>
            <option value="paid">Pago</option>
            <option value="pending">Pendente</option>
            <option value="overdue">Atrasado</option>
            <option value="in_review">Em conferência</option>
          </select>
        </div>
        <button
          onClick={() => {
            setNameFilter('');
            setMonthFilter('all');
            setTypeFilter('all');
            setStatusFilter('all');
          }}
          disabled={!hasFilters}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Limpar filtros
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                {isAdminView && <th className="py-3 px-4 font-medium">Participante</th>}
                <th className="py-3 px-4 font-medium">Descrição</th>
                <th className="py-3 px-4 font-medium">Tipo</th>
                <th className="py-3 px-4 font-medium">Vencimento</th>
                <th className="py-3 px-4 font-medium text-right">Original</th>
                <th className="py-3 px-4 font-medium text-right">Atualizado</th>
                <th className="py-3 px-4 font-medium">Situação</th>
                <th className="py-3 px-4 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filtered.map((entry) => {
                const overdue = isEntryOverdue(entry);
                const late =
                  overdue && entry.type === 'installment'
                    ? calculateLateInterest(
                        entry.expectedAmount,
                        entry.dueDate,
                        caixinha.rules.lateInterestRate
                      )
                    : null;
                const statusLabel = overdue ? 'Atrasado' : getLedgerStatusLabel(entry.status);

                return (
                  <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    {isAdminView && (
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {entry.memberName}
                      </td>
                    )}
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                      <div>{entry.label}</div>
                      {entry.status === 'rejected' && entry.rejectionReason && (
                        <div className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                          Motivo recusa: {entry.rejectionReason}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {getLedgerTypeLabel(entry.type)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDateBR(entry.dueDate)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatBRL(entry.expectedAmount)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-right whitespace-nowrap">
                      {late && late.isLate ? (
                        <span className="text-red-700 dark:text-red-400 font-medium">
                          {formatBRL(late.totalDue)}
                        </span>
                      ) : (
                        <span className="text-slate-900 dark:text-slate-100">
                          {entry.status === 'paid'
                            ? formatBRL(entry.paidAmount)
                            : formatBRL(entry.expectedAmount)}
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-xs font-medium whitespace-nowrap ${
                        entry.status === 'paid'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : entry.status === 'in_review'
                            ? 'text-amber-700 dark:text-amber-400'
                            : overdue || entry.status === 'rejected'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {statusLabel}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {entry.status !== 'paid' && entry.status !== 'in_review' && caixinha.officialPix.key && (
                          <button
                            type="button"
                            title="Gerar PIX Copia e Cola / QR Code com valor exato"
                            onClick={() =>
                              setPixTarget({
                                entry,
                                amount: late?.isLate
                                  ? Number(late.totalDue.toFixed(2))
                                  : Math.max(0, entry.expectedAmount - entry.paidAmount) || entry.expectedAmount,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <QrCode className="w-3 h-3" />
                            PIX
                          </button>
                        )}
                        {entry.status !== 'paid' && entry.status !== 'in_review' && (
                          <button
                            type="button"
                            onClick={() => onUploadReceipt(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
                          >
                            <Upload className="w-3 h-3" />
                            Comprovante
                          </button>
                        )}
                        {isAdminView && (
                          <button
                            type="button"
                            title={
                              entry.status === 'paid'
                                ? 'Compartilhar confirmação de pagamento'
                                : 'Compartilhar lembrete ou cobrança'
                            }
                            onClick={() => {
                              if (entry.status === 'paid') {
                                setShareState({
                                  open: true,
                                  title: `Confirmação — ${entry.memberName}`,
                                  subtitle: entry.label,
                                  initialText: buildPaymentConfirmationMessage({ caixinha, entry }),
                                });
                              } else {
                                const templates: ShareMessageTemplate[] = [
                                  {
                                    id: 'reminder',
                                    label: 'Lembrete',
                                    text: buildReminderMessage({ caixinha, entry }),
                                  },
                                  {
                                    id: 'overdue',
                                    label: 'Cobrança em atraso',
                                    text: buildOverdueMessage({ caixinha, entry }),
                                  },
                                ];
                                setShareState({
                                  open: true,
                                  title: `Mensagem — ${entry.memberName}`,
                                  subtitle: entry.label,
                                  templates,
                                  initialTemplateId: overdue ? 'overdue' : 'reminder',
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Share2 className="w-3 h-3" />
                            {entry.status === 'paid' ? 'Recibo' : 'Cobrar'}
                          </button>
                        )}
                        {isAdminView && entry.status !== 'paid' && (
                          <button
                            type="button"
                            onClick={() =>
                              onMarkPaid(
                                entry,
                                late?.isLate ? Number(late.totalDue.toFixed(2)) : entry.expectedAmount,
                                todayISO()
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Dar baixa
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400">
                    Nenhum lançamento encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal novo lançamento avulso */}
      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="Novo lançamento avulso"
        subtitle="Use para registrar contribuições extras de juros, ajustes ou cobranças específicas."
      >
        <form onSubmit={handleCreateEntry} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Participante
            </label>
            <select
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.quotas} {m.quotas === 1 ? 'cota' : 'cotas'})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tipo
              </label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as LedgerType)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="min_interest">Meta de juros (pagamento direto)</option>
                <option value="installment">Mensalidade</option>
                <option value="raffle">Rifa</option>
                <option value="loan_interest">Juros de empréstimo</option>
                <option value="schedule_penalty">Multa de agendamento</option>
                <option value="adjustment">Ajuste</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Mês referência
              </label>
              <select
                value={newMonth}
                onChange={(e) => setNewMonth(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Descrição *
            </label>
            <input
              type="text"
              required
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Ex.: Contribuição extra de juros"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Valor (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={newAmount || ''}
                onChange={(e) => setNewAmount(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Vencimento
              </label>
              <input
                type="date"
                required
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={newPaidNow}
              onChange={(e) => setNewPaidNow(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            Marcar como já pago
          </label>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setNewOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Salvando...' : 'Salvar lançamento'}
            </button>
          </div>
        </form>
      </Modal>

      <PixQrModal
        open={Boolean(pixTarget)}
        pix={caixinha.officialPix}
        defaultAmount={pixTarget?.amount}
        description={pixTarget?.entry.label}
        txid={pixTarget?.entry.id.slice(0, 20)}
        onClose={() => setPixTarget(null)}
        onNotify={onNotify}
      />

      <ShareMessageModal
        open={shareState.open}
        title={shareState.title}
        subtitle={shareState.subtitle}
        initialText={shareState.initialText}
        templates={shareState.templates}
        initialTemplateId={shareState.initialTemplateId}
        onClose={() => setShareState((prev) => ({ ...prev, open: false }))}
        onNotify={onNotify}
      />
    </div>
  );
}

export function ReceiptsView({
  isAdminView,
  canApprove,
  receipts,
  onReview,
}: {
  isAdminView: boolean;
  canApprove: boolean;
  receipts: Receipt[];
  onReview: (receipt: Receipt, decision: 'approved' | 'rejected', reason?: string) => Promise<void>;
}) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [preview, setPreview] = useState<Receipt | null>(null);
  const [rejecting, setRejecting] = useState<Receipt | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(
    () => receipts.filter((r) => (filter === 'all' ? true : r.status === filter)),
    [receipts, filter]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {isAdminView ? 'Fila de comprovantes' : 'Meus comprovantes enviados'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAdminView
              ? 'Confira os comprovantes enviados pelos participantes e dê baixa em 1 clique.'
              : 'Acompanhe o status da conferência dos comprovantes anexados na sua conta.'}
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(
            [
              ['all', 'Todos'],
              ['pending', 'Em conferência'],
              ['approved', 'Aprovados'],
              ['rejected', 'Recusados'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              onClick={() => setFilter(val)}
              className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                filter === val
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500 dark:text-slate-400">
          Nenhum comprovante encontrado nesta aba.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((rec) => (
            <div
              key={rec.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
            >
              <button
                onClick={() => setPreview(rec)}
                className="relative h-44 bg-slate-100 dark:bg-slate-950 overflow-hidden flex items-center justify-center group cursor-pointer"
              >
                {rec.imageDataUrl.startsWith('data:image/') ? (
                  <img
                    src={rec.imageDataUrl}
                    alt={`Comprovante de ${rec.memberName}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-slate-500">{rec.fileName}</span>
                )}
                <div className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/30 transition-colors flex items-center justify-center">
                  <Eye className="w-6 h-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </button>
              <div className="p-4 flex-1 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {rec.memberName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {rec.ledgerLabel}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium whitespace-nowrap ${
                      rec.status === 'approved'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : rec.status === 'rejected'
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {rec.status === 'approved'
                      ? 'Aprovado'
                      : rec.status === 'rejected'
                        ? 'Recusado'
                        : 'Em conferência'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-1">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatBRL(rec.amount)}
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatDateBR(rec.paymentDate)} · {rec.paymentMethod === 'pix' ? 'PIX' : 'Depósito'}
                  </span>
                </div>

                {rec.rejectionReason && (
                  <p className="text-xs text-red-600 dark:text-red-400">{rec.rejectionReason}</p>
                )}

                {isAdminView && canApprove && rec.status === 'pending' && (
                  <div className="mt-auto pt-3 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onReview(rec, 'approved');
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Aprovar
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => {
                        setRejecting(rec);
                        setReason('');
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Recusar
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview ampliado */}
      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.ledgerLabel || 'Comprovante'}
        subtitle={
          preview ? `${preview.memberName} · ${formatBRL(preview.amount)} · ${formatDateBR(preview.paymentDate)}` : ''
        }
        maxWidth="max-w-2xl"
      >
        {preview && (
          <div className="space-y-3">
            <img
              src={preview.imageDataUrl}
              alt="Comprovante ampliado"
              className="w-full max-h-[65vh] object-contain rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
            />
            {preview.notes && (
              <p className="text-xs text-slate-600 dark:text-slate-400">Observação: {preview.notes}</p>
            )}
          </div>
        )}
      </Modal>

      {/* Modal recusar */}
      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="Recusar comprovante"
        subtitle="Informe o motivo para que o participante possa reenviar."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ex.: Valor divergente ou imagem ilegível."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setRejecting(null)}
              className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              disabled={busy}
              onClick={async () => {
                if (!rejecting) return;
                setBusy(true);
                try {
                  await onReview(rejecting, 'rejected', reason || 'Comprovante não confirmado.');
                  setRejecting(null);
                } finally {
                  setBusy(false);
                }
              }}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white cursor-pointer"
            >
              Confirmar recusa
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
