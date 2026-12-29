import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Plus,
  QrCode,
  RotateCcw,
  Share2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  Caixinha,
  LedgerEntry,
  LedgerType,
  Loan,
  Member,
  PaymentMethod,
  Receipt,
} from '../types';
import {
  calculateLateInterest,
  canUserForgiveLedgerType,
  compressReceiptImage,
  computeMinInterestOffsetMap,
  dataUrlToBlobUrl,
  formatBRL,
  formatDateBR,
  getLedgerStatusLabel,
  getLedgerTypeLabel,
  getReceiptDataUrlSizeKB,
  isEntryOverdue,
  isReceiptImageDataUrl,
  isReceiptPdfDataUrl,
  MONTH_NAMES,
  sanitizeDownloadFileName,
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

export function ReceiptPreviewFrame({
  dataUrl,
  fileName,
  alt,
  tall = false,
}: {
  dataUrl: string;
  fileName: string;
  alt: string;
  tall?: boolean;
}) {
  const isPdf = isReceiptPdfDataUrl(dataUrl);
  const isImage = isReceiptImageDataUrl(dataUrl);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isPdf) {
      setBlobUrl(null);
      return;
    }
    const url = dataUrlToBlobUrl(dataUrl);
    setBlobUrl(url);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [dataUrl, isPdf]);

  if (isImage) {
    return (
      <img
        src={dataUrl}
        alt={alt}
        className={`w-full ${tall ? 'max-h-[65vh]' : 'max-h-48'} object-contain rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950`}
      />
    );
  }

  if (isPdf) {
    const safeName = sanitizeDownloadFileName(fileName, 'comprovante.pdf');
    const sizeKB = getReceiptDataUrlSizeKB(dataUrl);
    return (
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                {safeName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Documento PDF · {sizeKB} KB
              </div>
            </div>
          </div>
          {blobUrl && (
            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ExternalLink className="w-3 h-3" />
                Abrir
              </a>
              <a
                href={blobUrl}
                download={safeName}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-teal-700 hover:bg-teal-800 text-white"
              >
                <Download className="w-3 h-3" />
                Baixar
              </a>
            </div>
          )}
        </div>
        {blobUrl && (
          <iframe
            src={blobUrl}
            title={alt}
            className={`w-full ${tall ? 'h-[58vh]' : 'h-56'} bg-white`}
          />
        )}
        <p className="px-3 py-1.5 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">
          Se a prévia não aparecer no celular, toque em <strong>Abrir</strong> ou <strong>Baixar</strong>.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 text-center">
      Prévia indisponível para este formato de arquivo.
    </div>
  );
}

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
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [selectedEntryId, setSelectedEntryId] = useState('');
  const [amount, setAmount] = useState(0);
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [fileError, setFileError] = useState('');
  const [loading, setLoading] = useState(false);

  const wasOpenRef = useRef(false);
  const lastEntryIdRef = useRef<string | null>(null);
  const lastInitialFileRef = useRef<File | null>(null);
  const fileErrorRef = useRef<HTMLDivElement | null>(null);
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const activeEntry = useMemo(() => {
    if (entry) return entry;
    if (availableEntries && availableEntries.length > 0) {
      return availableEntries.find((e) => e.id === selectedEntryId) || availableEntries[0];
    }
    return null;
  }, [entry, availableEntries, selectedEntryId]);

  useEffect(() => {
    if (fileError) {
      fileErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [fileError]);

  // Reset form ONLY when modal transitions from closed -> open or switches target entry
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      lastEntryIdRef.current = null;
      lastInitialFileRef.current = null;
      return;
    }

    const currentEntryId = entry?.id || null;
    const justOpened = !wasOpenRef.current;
    const switchedEntry = lastEntryIdRef.current !== currentEntryId;

    if (justOpened || switchedEntry) {
      wasOpenRef.current = true;
      lastEntryIdRef.current = currentEntryId;
      if (entry) {
        setSelectedEntryId(entry.id);
      } else if (availableEntries && availableEntries.length > 0) {
        setSelectedEntryId(availableEntries[0].id);
      } else {
        setSelectedEntryId('');
      }
      setPaymentDate(todayISO());
      setNotes('');
      setError('');
      setFileError('');
      if (!initialFile) {
        setImageDataUrl('');
        setFileName('');
      }
    } else if (!entry && availableEntries && availableEntries.length > 0) {
      // Keep current selection if still available without wiping form or error state
      setSelectedEntryId((prev) =>
        availableEntries.some((e) => e.id === prev) ? prev : availableEntries[0].id
      );
    }
  }, [open, entry, availableEntries, initialFile]);

  // Auto-process file received from Android Web Share Target (once per file instance)
  useEffect(() => {
    if (!open || !initialFile) return;
    if (lastInitialFileRef.current === initialFile) return;
    lastInitialFileRef.current = initialFile;

    let cancelled = false;
    setError('');
    setFileError('');
    setFileName(initialFile.name.slice(0, 100));
    compressReceiptImage(initialFile)
      .then((compressed) => {
        if (!cancelled) {
          setImageDataUrl(compressed);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Não foi possível ler o arquivo compartilhado. Envie uma imagem (JPG/PNG) ou um PDF.';
          setImageDataUrl('');
          setFileName('');
          setFileError(msg);
          onNotifyRef.current(msg, 'error');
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
  }, [activeEntry?.id, open]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    setError('');
    setFileError('');
    try {
      const compressed = await compressReceiptImage(file);
      setImageDataUrl(compressed);
      setFileName(file.name.slice(0, 100));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao processar arquivo.';
      setImageDataUrl('');
      setFileName('');
      setFileError(msg);
      onNotify(msg, 'error');
    } finally {
      inputEl.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeEntry) {
      setError('Selecione a qual lançamento este comprovante pertence.');
      return;
    }
    if (!imageDataUrl) {
      setError('Anexe a foto, imagem ou PDF do comprovante de pagamento.');
      return;
    }
    if (amount <= 0) {
      setError('Informe um valor válido.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const fallbackName = isReceiptPdfDataUrl(imageDataUrl)
        ? 'comprovante.pdf'
        : 'comprovante.jpg';
      await onSubmit(activeEntry, {
        amount,
        paymentDate,
        paymentMethod,
        imageDataUrl,
        fileName: fileName || fallbackName,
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
            Comprovante (JPG, PNG ou PDF) *
          </label>
          <label
            className={`flex flex-col items-center justify-center gap-1.5 p-5 rounded-xl border border-dashed cursor-pointer transition-colors ${
              fileError
                ? 'border-red-300 dark:border-red-800 bg-red-50/50 dark:bg-red-950/30 hover:border-red-500'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 hover:border-teal-600'
            }`}
          >
            <Upload className={`w-5 h-5 ${fileError ? 'text-red-500' : 'text-slate-500'}`} />
            <span className="text-xs text-slate-600 dark:text-slate-400 text-center">
              {fileName
                ? `Selecionado: ${fileName}`
                : 'Clique para enviar imagem, tirar foto ou anexar PDF'}
            </span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
              Imagens são comprimidas automaticamente · PDFs até 300 KB
            </span>
            <input
              type="file"
              accept="image/*,application/pdf,.pdf"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
          {fileError && (
            <div
              ref={fileErrorRef}
              role="alert"
              className="mt-2.5 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{fileError}</span>
            </div>
          )}
          {imageDataUrl && (
            <div className="mt-3">
              <ReceiptPreviewFrame
                dataUrl={imageDataUrl}
                fileName={fileName || 'comprovante.pdf'}
                alt="Prévia do comprovante"
              />
            </div>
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
  isMaster,
  members,
  ledger,
  loans,
  onMarkPaid,
  onWaiveEntry,
  onRevertWaive,
  onAddCustomEntry,
  onUploadReceipt,
  onNotify,
}: {
  caixinha: Caixinha;
  isAdminView: boolean;
  isMaster: boolean;
  members: Member[];
  ledger: LedgerEntry[];
  loans: Loan[];
  onMarkPaid: (entry: LedgerEntry, amount: number, paidDate: string) => Promise<void>;
  onWaiveEntry: (entry: LedgerEntry, reason: string) => Promise<void>;
  onRevertWaive: (entry: LedgerEntry) => Promise<void>;
  onAddCustomEntry: (input: {
    member: Member;
    type: LedgerType;
    month: number;
    year: number;
    label: string;
    dueDate: string;
    expectedAmount: number;
    paidAmount: number;
    loanId?: string;
  }) => Promise<void>;
  onUploadReceipt: (entry: LedgerEntry) => void;
  onNotify: (msg: string) => void;
}) {
  const [nameFilter, setNameFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [newOpen, setNewOpen] = useState(false);

  // Modais: PIX QR Code, Mensagens prontas e Perdão de débito
  const [pixTarget, setPixTarget] = useState<{ entry: LedgerEntry; amount: number } | null>(null);
  const [waiveTarget, setWaiveTarget] = useState<LedgerEntry | null>(null);
  const [waiveReason, setWaiveReason] = useState('');
  const [waiveError, setWaiveError] = useState('');
  const [waiving, setWaiving] = useState(false);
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
  const [newLoanId, setNewLoanId] = useState('');
  const [newFormError, setNewFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedMemberActiveLoans = useMemo(() => {
    const memberId = selectedMemberId || members[0]?.id || '';
    if (!memberId) return [];
    return loans.filter((l) => l.memberId === memberId && l.status === 'active');
  }, [loans, selectedMemberId, members]);

  const selectedLoanForEntry = useMemo(() => {
    if (selectedMemberActiveLoans.length === 0) return null;
    return (
      selectedMemberActiveLoans.find((l) => l.id === newLoanId) ||
      selectedMemberActiveLoans[0]
    );
  }, [selectedMemberActiveLoans, newLoanId]);

  const isPrincipalOverLimit = Boolean(
    newType === 'loan_principal' &&
      selectedLoanForEntry &&
      newAmount > selectedLoanForEntry.remainingPrincipal + 0.01
  );

  const isPrincipalFullPayoff = Boolean(
    newType === 'loan_principal' &&
      selectedLoanForEntry &&
      newAmount > 0 &&
      Math.abs(newAmount - selectedLoanForEntry.remainingPrincipal) <= 0.01
  );

  const minInterestMap = useMemo(
    () => computeMinInterestOffsetMap(members, ledger, loans, caixinha.rules),
    [members, ledger, loans, caixinha.rules]
  );

  const filtered = useMemo(() => {
    return ledger.filter((e) => {
      if (isAdminView && nameFilter.trim() && !e.memberName.toLowerCase().includes(nameFilter.trim().toLowerCase())) {
        return false;
      }
      if (monthFilter !== 'all' && e.referenceMonth !== Number(monthFilter)) return false;
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (statusFilter !== 'all') {
        const mi = minInterestMap.get(e.id);
        const overdue = isEntryOverdue(e, undefined, mi);
        if (statusFilter === 'overdue' && !overdue) return false;
        if (statusFilter === 'paid' && e.status !== 'paid') return false;
        if (statusFilter === 'in_review' && e.status !== 'in_review') return false;
        if (statusFilter === 'waived' && e.status !== 'waived') return false;
        if (statusFilter === 'suspended' && mi?.state !== 'suspended_by_loan' && mi?.state !== 'met_by_loans') return false;
        if (statusFilter === 'pending' && (e.status !== 'pending' || overdue || mi?.locked)) return false;
      }
      return true;
    });
  }, [ledger, isAdminView, nameFilter, monthFilter, typeFilter, statusFilter, minInterestMap]);

  const hasFilters =
    nameFilter.trim() !== '' || monthFilter !== 'all' || typeFilter !== 'all' || statusFilter !== 'all';

  async function handleCreateEntry(e: React.FormEvent) {
    e.preventDefault();
    setNewFormError('');
    const member = members.find((m) => m.id === selectedMemberId) || members[0];
    if (!member || !newLabel.trim() || newAmount <= 0) return;

    if (newType === 'loan_principal') {
      if (!selectedLoanForEntry) {
        setNewFormError('Este participante não possui empréstimo ativo para amortizar ou quitar.');
        return;
      }
      if (newAmount > selectedLoanForEntry.remainingPrincipal + 0.01) {
        setNewFormError(
          `O valor (${formatBRL(newAmount)}) ultrapassa o saldo devedor atual (${formatBRL(selectedLoanForEntry.remainingPrincipal)}). Use no máximo o saldo para quitação.`
        );
        return;
      }
    }

    const isLoanType = newType === 'loan_principal' || newType === 'loan_interest';
    const resolvedLoanId = isLoanType ? selectedLoanForEntry?.id || '' : '';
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
        loanId: resolvedLoanId || undefined,
      });
      setNewOpen(false);
      setNewLabel('');
      setNewAmount(0);
      setNewPaidNow(false);
      setNewLoanId('');
      setNewFormError('');
    } catch (err) {
      setNewFormError(err instanceof Error ? err.message : 'Não foi possível salvar o lançamento.');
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
                  minInterestMap,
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
            <option value="loan_principal">Amortização</option>
            <option value="schedule_penalty">Multa agendamento</option>
            <option value="adjustment">Ajuste</option>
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
            <option value="waived">Perdoado</option>
            <option value="suspended">Suspensa / coberta</option>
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
                const mi = minInterestMap.get(entry.id);
                const overdue = isEntryOverdue(entry, undefined, mi);
                const late =
                  overdue && entry.type === 'installment'
                    ? calculateLateInterest(
                        entry.expectedAmount,
                        entry.dueDate,
                        caixinha.rules.lateInterestRate
                      )
                    : null;
                const statusLabel =
                  mi?.state === 'met_by_loans'
                    ? 'Coberta por juros'
                    : mi?.state === 'suspended_by_loan'
                      ? 'Suspensa (empréstimo)'
                      : overdue
                        ? 'Atrasado'
                        : getLedgerStatusLabel(entry.status);
                const remainingDue =
                  mi?.state === 'partial_offset'
                    ? mi.effectiveRemaining
                    : Math.max(0, entry.expectedAmount - entry.paidAmount) || entry.expectedAmount;
                const actionAmount = late?.isLate ? Number(late.totalDue.toFixed(2)) : remainingDue;
                const isLockedByLoan = Boolean(mi?.locked);

                return (
                  <tr
                    key={entry.id}
                    className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                      isLockedByLoan ? 'opacity-80' : ''
                    }`}
                  >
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
                      {entry.status === 'waived' && (
                        <div className="text-[11px] text-violet-700 dark:text-violet-300 mt-0.5 max-w-md">
                          Perdoado ({formatBRL(entry.waivedAmount ?? Math.max(0, entry.expectedAmount - entry.paidAmount))})
                          {entry.waivedByName ? ` por ${entry.waivedByName}` : ''}
                          {entry.waivedAt ? ` em ${formatDateBR(entry.waivedAt)}` : ''}
                          {entry.waivedReason ? ` — Motivo: ${entry.waivedReason}` : ''}
                        </div>
                      )}
                      {mi?.state === 'met_by_loans' && (
                        <div className="text-[11px] text-teal-700 dark:text-teal-300 mt-0.5 max-w-md">
                          Meta abatida pelos juros de empréstimo ({formatBRL(mi.memberLoanInterestPaid)} pagos de {formatBRL(mi.memberMinInterestTarget)}).
                        </div>
                      )}
                      {mi?.state === 'suspended_by_loan' && (
                        <div className="text-[11px] text-sky-700 dark:text-sky-300 mt-0.5 max-w-md">
                          Suspensa enquanto houver empréstimo ativo (até {formatDateBR(mi.settlementDate)}).
                          {' '}Juros pagos: {formatBRL(mi.memberLoanInterestPaid)} · Falta p/ meta: {formatBRL(mi.memberRemainingNeeded)}.
                        </div>
                      )}
                      {mi?.state === 'partial_offset' && (
                        <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5 max-w-md">
                          Abatido {formatBRL(mi.coveredByLoans)} por juros de empréstimo · Falta pagar nesta parcela: {formatBRL(mi.effectiveRemaining)}.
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
                      ) : isLockedByLoan ? (
                        <span className="text-slate-400 dark:text-slate-500">
                          {formatBRL(0)}
                        </span>
                      ) : mi?.state === 'partial_offset' ? (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          {formatBRL(mi.effectiveRemaining)}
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
                          : mi?.state === 'met_by_loans'
                            ? 'text-teal-700 dark:text-teal-400'
                            : mi?.state === 'suspended_by_loan'
                              ? 'text-sky-700 dark:text-sky-400'
                              : entry.status === 'waived'
                                ? 'text-violet-700 dark:text-violet-400'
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
                        {!isLockedByLoan && entry.status !== 'paid' && entry.status !== 'in_review' && entry.status !== 'waived' && caixinha.officialPix.key && (
                          <button
                            type="button"
                            title="Gerar PIX Copia e Cola / QR Code com valor exato"
                            onClick={() =>
                              setPixTarget({
                                entry,
                                amount: actionAmount,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <QrCode className="w-3 h-3" />
                            PIX
                          </button>
                        )}
                        {!isLockedByLoan && entry.status !== 'paid' && entry.status !== 'in_review' && entry.status !== 'waived' && (
                          <button
                            type="button"
                            onClick={() => onUploadReceipt(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
                          >
                            <Upload className="w-3 h-3" />
                            Comprovante
                          </button>
                        )}
                        {isAdminView && !isLockedByLoan && entry.status !== 'waived' && (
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
                        {isAdminView && !isLockedByLoan && entry.status !== 'paid' && entry.status !== 'waived' && (
                          <button
                            type="button"
                            onClick={() =>
                              onMarkPaid(
                                entry,
                                mi?.state === 'partial_offset'
                                  ? Number((entry.paidAmount + mi.effectiveRemaining).toFixed(2))
                                  : actionAmount,
                                todayISO()
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Dar baixa
                          </button>
                        )}
                        {isAdminView &&
                          !isLockedByLoan &&
                          entry.status !== 'paid' &&
                          entry.status !== 'waived' &&
                          (isMaster || caixinha.status === 'active') &&
                          canUserForgiveLedgerType(isMaster, caixinha.adminPermissions, entry.type) && (
                            <button
                              type="button"
                              title="Perdoar débito mediante justificativa"
                              onClick={() => {
                                setWaiveTarget(entry);
                                setWaiveReason('');
                                setWaiveError('');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-violet-300 dark:border-violet-800 text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/50 cursor-pointer"
                            >
                              <Ban className="w-3 h-3" />
                              Perdoar
                            </button>
                          )}
                        {isMaster && entry.status === 'waived' && (
                          <button
                            type="button"
                            title="Reverter perdão (exclusivo do Master)"
                            onClick={() => onRevertWaive(entry)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Undo2 className="w-3 h-3" />
                            Reverter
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
                onChange={(e) => {
                  const next = e.target.value as LedgerType;
                  setNewType(next);
                  if (next === 'loan_principal' && !newLabel.trim()) {
                    setNewLabel(`Amortização empréstimo ${MONTH_NAMES[newMonth - 1]}/${caixinha.year}`);
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="min_interest">Meta de juros (pagamento direto)</option>
                <option value="installment">Mensalidade</option>
                <option value="raffle">Rifa</option>
                <option value="loan_interest">Juros de empréstimo</option>
                <option value="loan_principal">Amortização de empréstimo</option>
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
          {(newType === 'loan_principal' || newType === 'loan_interest') && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Empréstimo vinculado
              </label>
              {selectedMemberActiveLoans.length > 0 ? (
                <>
                  <select
                    value={
                      selectedMemberActiveLoans.some((l) => l.id === newLoanId)
                        ? newLoanId
                        : selectedMemberActiveLoans[0].id
                    }
                    onChange={(e) => setNewLoanId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {selectedMemberActiveLoans.map((l) => (
                      <option key={l.id} value={l.id}>
                        {formatBRL(l.principalAmount)} em {formatDateBR(l.loanDate)} · Saldo aberto:{' '}
                        {formatBRL(l.remainingPrincipal)}
                        {l.borrowerType === 'third_party' && l.thirdPartyName
                          ? ` (${l.thirdPartyName})`
                          : ''}
                      </option>
                    ))}
                  </select>
                  {newType === 'loan_principal' && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Ao dar baixa ou aprovar o comprovante, o saldo do empréstimo é abatido e os juros futuros são recalculados automaticamente.
                    </p>
                  )}
                </>
              ) : (
                <p className="text-[11px] text-amber-700 dark:text-amber-400 p-2.5 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30">
                  Este participante não possui empréstimo ativo no momento.
                </p>
              )}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Descrição *
            </label>
            <input
              type="text"
              required
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder={
                newType === 'loan_principal'
                  ? 'Ex.: Amortização parcial do empréstimo'
                  : 'Ex.: Contribuição extra de juros'
              }
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          {newFormError && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {newFormError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Valor (R$) *
                </label>
                {newType === 'loan_principal' && selectedLoanForEntry && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewAmount(Number(selectedLoanForEntry.remainingPrincipal.toFixed(2)));
                      setNewFormError('');
                    }}
                    className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Quitar total
                  </button>
                )}
              </div>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={
                  newType === 'loan_principal' && selectedLoanForEntry
                    ? Number(selectedLoanForEntry.remainingPrincipal.toFixed(2))
                    : undefined
                }
                required
                value={newAmount || ''}
                onChange={(e) => {
                  setNewAmount(Number(e.target.value) || 0);
                  setNewFormError('');
                }}
                className={`w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border bg-white dark:bg-slate-950 ${
                  isPrincipalOverLimit
                    ? 'border-red-400 dark:border-red-700'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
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
          {newType === 'loan_principal' && selectedLoanForEntry && newAmount > 0 && (
            <p
              className={`text-[11px] ${
                isPrincipalOverLimit
                  ? 'text-red-600 dark:text-red-400 font-medium'
                  : isPrincipalFullPayoff
                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                    : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {isPrincipalOverLimit
                ? `Limite máximo: ${formatBRL(selectedLoanForEntry.remainingPrincipal)} (saldo devedor atual).`
                : isPrincipalFullPayoff
                  ? 'Quitação total: ao confirmar pagamento/aprovação, o empréstimo será marcado como Quitado e juros futuros serão removidos.'
                  : `Amortização parcial: saldo restante ficará em ${formatBRL(
                      Math.max(0, selectedLoanForEntry.remainingPrincipal - newAmount)
                    )} e os juros futuros serão recalculados.`}
            </p>
          )}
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
              disabled={
                saving ||
                isPrincipalOverLimit ||
                (newType === 'loan_principal' && !selectedLoanForEntry)
              }
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Salvando...' : 'Salvar lançamento'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(waiveTarget)}
        onClose={() => !waiving && setWaiveTarget(null)}
        title="Perdoar débito"
        subtitle={
          waiveTarget
            ? `${waiveTarget.memberName} — ${waiveTarget.label} (${getLedgerTypeLabel(waiveTarget.type)})`
            : ''
        }
      >
        {waiveTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const clean = waiveReason.trim();
              if (clean.length < 3) {
                setWaiveError('Informe uma justificativa com pelo menos 3 caracteres.');
                return;
              }
              setWaiveError('');
              setWaiving(true);
              try {
                await onWaiveEntry(waiveTarget, clean);
                setWaiveTarget(null);
                setWaiveReason('');
              } catch (err) {
                setWaiveError(err instanceof Error ? err.message : 'Não foi possível perdoar o débito.');
              } finally {
                setWaiving(false);
              }
            }}
            className="space-y-4"
          >
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Valor a perdoar:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {formatBRL(Math.max(0, waiveTarget.expectedAmount - waiveTarget.paidAmount))}
                </span>
              </div>
              <p className="text-slate-500 dark:text-slate-400">
                O lançamento ficará como <strong>Perdoado</strong> (não soma como dinheiro pago no
                caixa) com seu nome, data e justificativa registrados para auditoria.
              </p>
            </div>

            {(waiveTarget.type === 'installment' || waiveTarget.type === 'loan_principal') && (
              <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  Atenção: perdoar{' '}
                  <strong>
                    {waiveTarget.type === 'installment'
                      ? 'mensalidade'
                      : 'amortização / principal'}
                  </strong>{' '}
                  impacta diretamente o caixa real do grupo.
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Justificativa obrigatória *
              </label>
              <textarea
                required
                minLength={3}
                maxLength={300}
                rows={3}
                value={waiveReason}
                onChange={(e) => {
                  setWaiveReason(e.target.value);
                  if (waiveError) setWaiveError('');
                }}
                placeholder="Ex.: Perdão aprovado em assembleia em razão de..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-violet-600"
              />
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                <span>{waiveError && <span className="text-red-600 dark:text-red-400">{waiveError}</span>}</span>
                <span>{waiveReason.trim().length}/300</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={waiving}
                onClick={() => setWaiveTarget(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={waiving || waiveReason.trim().length < 3}
                className="px-5 py-2 text-sm font-semibold rounded-lg bg-violet-700 hover:bg-violet-800 text-white disabled:opacity-50 cursor-pointer"
              >
                {waiving ? 'Registrando...' : 'Confirmar perdão'}
              </button>
            </div>
          </form>
        )}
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
                {isReceiptImageDataUrl(rec.imageDataUrl) ? (
                  <img
                    src={rec.imageDataUrl}
                    alt={`Comprovante de ${rec.memberName}`}
                    className="w-full h-full object-contain"
                  />
                ) : isReceiptPdfDataUrl(rec.imageDataUrl) ? (
                  <div className="flex flex-col items-center justify-center gap-1.5 px-4 text-center">
                    <FileText className="w-10 h-10 text-red-600 dark:text-red-400" />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Comprovante em PDF
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                      {rec.fileName} · {getReceiptDataUrlSizeKB(rec.imageDataUrl)} KB
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500 px-4 truncate">{rec.fileName}</span>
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
            <ReceiptPreviewFrame
              dataUrl={preview.imageDataUrl}
              fileName={preview.fileName}
              alt="Comprovante ampliado"
              tall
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
