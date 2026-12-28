import { FormEvent, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  Caixinha,
  JoinRequest,
  MemberRole,
  PixKeyType,
} from '../types';
import { formatCaixinhaLabel, PIX_TYPE_LABELS } from '../lib/finance';
import {
  formatPersonName,
  formatPhoneBR,
  formatPixKey,
  getPixPlaceholder,
  normalizePersonName,
  validatePhoneField,
  validatePixKey,
} from '../lib/formatters';
import { ConfirmModal, Modal } from './Modal';

export function JoinRequestsPanel({
  title = 'Pré-cadastros aguardando aprovação',
  subtitle,
  requests,
  activeCaixinha,
  allCaixinhas,
  isMaster,
  canManageMembers,
  showCaixinhaBadge = false,
  onEditRequest,
  onApproveRequest,
  onRejectRequest,
  onReassignCaixinha,
  onDeleteRequest,
}: {
  title?: string;
  subtitle?: string;
  requests: JoinRequest[];
  activeCaixinha?: Caixinha | null;
  allCaixinhas?: Caixinha[];
  isMaster: boolean;
  canManageMembers: boolean;
  showCaixinhaBadge?: boolean;
  onEditRequest: (
    requestId: string,
    updates: {
      name: string;
      phone: string;
      requestedQuotas: number;
      pix1Type: PixKeyType;
      pix1Key: string;
      pix1Bank: string;
      pix2Type: PixKeyType;
      pix2Key: string;
      pix2Bank: string;
      notes: string;
    }
  ) => Promise<void>;
  onApproveRequest: (
    targetCaixinha: Caixinha,
    request: JoinRequest,
    overrides: {
      name: string;
      phone: string;
      role: MemberRole;
      quotas: number;
      pix1Type: PixKeyType;
      pix1Key: string;
      pix1Bank: string;
      pix2Type: PixKeyType;
      pix2Key: string;
      pix2Bank: string;
      notes: string;
      generateSchedule: boolean;
    }
  ) => Promise<void>;
  onRejectRequest: (requestId: string, reason: string) => Promise<void>;
  onReassignCaixinha?: (
    requestId: string,
    target: { id: string; name: string; year: number }
  ) => Promise<void>;
  onDeleteRequest?: (requestId: string) => Promise<void>;
}) {
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');

  // Edit / Approve modal state
  const [modalMode, setModalMode] = useState<'edit' | 'approve' | null>(null);
  const [selected, setSelected] = useState<JoinRequest | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<MemberRole>('member');
  const [quotas, setQuotas] = useState(1);
  const [pix1Type, setPix1Type] = useState<PixKeyType>('cpf');
  const [pix1Key, setPix1Key] = useState('');
  const [pix1Bank, setPix1Bank] = useState('');
  const [pix2Type, setPix2Type] = useState<PixKeyType>('');
  const [pix2Key, setPix2Key] = useState('');
  const [pix2Bank, setPix2Bank] = useState('');
  const [notes, setNotes] = useState('');
  const [generateSchedule, setGenerateSchedule] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Reject modal state
  const [rejecting, setRejecting] = useState<JoinRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Reassign modal (Master only)
  const [reassigning, setReassigning] = useState<JoinRequest | null>(null);
  const [targetCxId, setTargetCxId] = useState('');

  // Delete confirm (Master only)
  const [deleting, setDeleting] = useState<JoinRequest | null>(null);

  const visible =
    filter === 'pending' ? requests.filter((r) => r.status === 'pending') : requests;

  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  function openForm(r: JoinRequest, mode: 'edit' | 'approve') {
    const p1Type = r.pix1Type || 'cpf';
    const p2Type = r.pix2Type || '';
    setSelected(r);
    setModalMode(mode);
    setName(formatPersonName(r.name));
    setPhone(formatPhoneBR(r.phone || ''));
    setRole('member');
    setQuotas(r.requestedQuotas || 1);
    setPix1Type(p1Type);
    setPix1Key(formatPixKey(r.pix1Key || '', p1Type));
    setPix1Bank(r.pix1Bank || '');
    setPix2Type(p2Type);
    setPix2Key(p2Type ? formatPixKey(r.pix2Key || '', p2Type) : r.pix2Key || '');
    setPix2Bank(r.pix2Bank || '');
    setNotes(r.notes || '');
    setGenerateSchedule(true);
    setFormError('');
  }

  function resolveTargetCaixinha(r: JoinRequest): Caixinha | null {
    if (allCaixinhas && r.caixinhaId !== 'unassigned') {
      const found = allCaixinhas.find((c) => c.id === r.caixinhaId);
      if (found) return found;
    }
    if (activeCaixinha && (r.caixinhaId === activeCaixinha.id || !showCaixinhaBadge)) {
      return activeCaixinha;
    }
    return null;
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selected || !modalMode) return;
    setFormError('');

    const cleanName = normalizePersonName(name);
    if (cleanName.length < 2) {
      setFormError('Informe o nome completo.');
      return;
    }
    const phoneErr = validatePhoneField(phone);
    if (phoneErr) {
      setFormError(phoneErr);
      return;
    }
    const pix1Err = validatePixKey(pix1Key, pix1Type, 'PIX 1');
    if (pix1Err) {
      setFormError(pix1Err);
      return;
    }
    if (pix2Key.trim() && !pix2Type) {
      setFormError('PIX 2: selecione o tipo da chave secundária.');
      return;
    }
    const pix2Err = validatePixKey(pix2Key, pix2Type, 'PIX 2');
    if (pix2Err) {
      setFormError(pix2Err);
      return;
    }

    setSaving(true);
    try {
      if (modalMode === 'edit') {
        await onEditRequest(selected.id, {
          name: cleanName,
          phone: phone.trim(),
          requestedQuotas: Math.max(1, Math.min(50, quotas)),
          pix1Type,
          pix1Key: pix1Key.trim(),
          pix1Bank: pix1Bank.trim(),
          pix2Type,
          pix2Key: pix2Key.trim(),
          pix2Bank: pix2Bank.trim(),
          notes: notes.trim(),
        });
      } else {
        const target = resolveTargetCaixinha(selected);
        if (!target) return;
        await onApproveRequest(target, selected, {
          name: cleanName,
          phone: phone.trim(),
          role: isMaster ? role : 'member',
          quotas: Math.max(1, Math.min(50, quotas)),
          pix1Type,
          pix1Key: pix1Key.trim(),
          pix1Bank: pix1Bank.trim(),
          pix2Type,
          pix2Key: pix2Key.trim(),
          pix2Bank: pix2Bank.trim(),
          notes: notes.trim(),
          generateSchedule,
        });
      }
      setModalMode(null);
      setSelected(null);
    } finally {
      setSaving(false);
    }
  }

  async function handleRejectSubmit(e: FormEvent) {
    e.preventDefault();
    if (!rejecting) return;
    setSaving(true);
    try {
      await onRejectRequest(rejecting.id, rejectReason.trim());
      setRejecting(null);
      setRejectReason('');
    } finally {
      setSaving(false);
    }
  }

  async function handleReassignSubmit(e: FormEvent) {
    e.preventDefault();
    if (!reassigning || !onReassignCaixinha || !allCaixinhas) return;
    const target = allCaixinhas.find((c) => c.id === targetCxId);
    if (!target) return;
    setSaving(true);
    try {
      await onReassignCaixinha(reassigning.id, {
        id: target.id,
        name: target.name,
        year: target.year,
      });
      setReassigning(null);
    } finally {
      setSaving(false);
    }
  }

  if (requests.length === 0) return null;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <span>{title}</span>
            {pendingCount > 0 && (
              <span className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                ({pendingCount})
              </span>
            )}
          </h3>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setFilter('pending')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
              filter === 'pending'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Pendentes ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
              filter === 'all'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Todos ({requests.length})
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="py-6 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
          Nenhum pré-cadastro pendente no momento.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {visible.map((r) => {
            const targetCx = resolveTargetCaixinha(r);
            return (
              <div
                key={r.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {r.name}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {r.requestedQuotas} {r.requestedQuotas === 1 ? 'cota' : 'cotas'}
                    </span>
                    {r.status === 'pending' && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                        <Clock className="w-3 h-3" /> Pendente
                      </span>
                    )}
                    {r.status === 'approved' && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3 h-3" /> Aprovado
                      </span>
                    )}
                    {r.status === 'rejected' && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400">
                        <XCircle className="w-3 h-3" /> Recusado
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>{r.email}</span>
                    {r.phone && <span>· {r.phone}</span>}
                    {showCaixinhaBadge && (
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        · Caixinha:{' '}
                        {r.caixinhaId === 'unassigned'
                          ? 'Não definida'
                          : formatCaixinhaLabel(r.caixinhaName, r.caixinhaYear, r.caixinhaId)}
                      </span>
                    )}
                  </div>

                  {(r.pix1Key || r.pix2Key) && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                      {r.pix1Key && (
                        <span>
                          PIX 1 ({PIX_TYPE_LABELS[r.pix1Type || ''] || 'Chave'}):{' '}
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {r.pix1Key}
                          </span>
                        </span>
                      )}
                      {r.pix2Key && (
                        <span>
                          PIX 2 ({PIX_TYPE_LABELS[r.pix2Type || ''] || 'Chave'}):{' '}
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {r.pix2Key}
                          </span>
                        </span>
                      )}
                    </div>
                  )}

                  {r.notes && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                      “{r.notes}”
                    </p>
                  )}
                  {r.status === 'rejected' && r.rejectionReason && (
                    <p className="text-[11px] text-red-600 dark:text-red-400">
                      Motivo da recusa: {r.rejectionReason}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {canManageMembers && r.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => openForm(r, 'edit')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Editar
                      </button>

                      {isMaster && onReassignCaixinha && allCaixinhas && allCaixinhas.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setReassigning(r);
                            setTargetCxId(
                              r.caixinhaId !== 'unassigned'
                                ? r.caixinhaId
                                : allCaixinhas[0]?.id || ''
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          Trocar caixinha
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={!targetCx}
                        onClick={() => openForm(r, 'approve')}
                        title={
                          !targetCx
                            ? 'Defina primeiro a caixinha (apenas Master) para poder aprovar.'
                            : 'Aprovar e vincular à caixinha'
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Aprovar
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRejecting(r);
                          setRejectReason('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Recusar
                      </button>
                    </>
                  )}
                  {isMaster && onDeleteRequest && (
                    <button
                      type="button"
                      onClick={() => setDeleting(r)}
                      title="Excluir pré-cadastro"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Editar / Aprovar */}
      <Modal
        open={Boolean(selected && modalMode)}
        onClose={() => {
          setModalMode(null);
          setSelected(null);
        }}
        title={
          modalMode === 'approve'
            ? `Aprovar e vincular: ${selected?.name || ''}`
            : `Editar pré-cadastro: ${selected?.name || ''}`
        }
        subtitle={
          selected
            ? `E-mail: ${selected.email} · Caixinha: ${
                selected.caixinhaId === 'unassigned' ? 'Não definida' : selected.caixinhaName
              }`
            : undefined
        }
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nome completo *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(formatPersonName(e.target.value))}
                placeholder="Nome e sobrenome"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Telefone / WhatsApp
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
                placeholder="(91) 90000-0000"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Cotas
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={quotas}
                onChange={(e) => setQuotas(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            {modalMode === 'approve' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Perfil na caixinha
                </label>
                <select
                  value={role}
                  disabled={!isMaster}
                  onChange={(e) => setRole(e.target.value as MemberRole)}
                  className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                >
                  <option value="member">Participante</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Chave PIX 1 (principal)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={pix1Type}
                onChange={(e) => {
                  const next = e.target.value as PixKeyType;
                  setPix1Type(next);
                  setPix1Key((prev) => formatPixKey(prev, next));
                }}
                className="px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="cpf">CPF / CNPJ</option>
                <option value="phone">Celular</option>
                <option value="email">E-mail</option>
                <option value="random">Chave aleatória</option>
              </select>
              <input
                type="text"
                placeholder={getPixPlaceholder(pix1Type)}
                value={pix1Key}
                onChange={(e) => setPix1Key(formatPixKey(e.target.value, pix1Type))}
                className="px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                placeholder="Banco"
                value={pix1Bank}
                onChange={(e) => setPix1Bank(e.target.value)}
                className="px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 pt-1">
              Chave PIX 2 (secundária)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={pix2Type}
                onChange={(e) => {
                  const next = e.target.value as PixKeyType;
                  setPix2Type(next);
                  setPix2Key((prev) => (next ? formatPixKey(prev, next) : ''));
                }}
                className="px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Não informar</option>
                <option value="cpf">CPF / CNPJ</option>
                <option value="phone">Celular</option>
                <option value="email">E-mail</option>
                <option value="random">Chave aleatória</option>
              </select>
              <input
                type="text"
                disabled={!pix2Type}
                placeholder={pix2Type ? getPixPlaceholder(pix2Type) : 'Selecione o tipo'}
                value={pix2Key}
                onChange={(e) => setPix2Key(formatPixKey(e.target.value, pix2Type))}
                className="px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
              <input
                type="text"
                disabled={!pix2Type}
                placeholder="Banco"
                value={pix2Bank}
                onChange={(e) => setPix2Bank(e.target.value)}
                className="px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Observações
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          {modalMode === 'approve' && (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={generateSchedule}
                onChange={(e) => setGenerateSchedule(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              Gerar automaticamente parcelas, meta mínima de juros e rifas programadas
            </label>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setModalMode(null);
                setSelected(null);
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
            >
              {saving
                ? 'Processando...'
                : modalMode === 'approve'
                  ? 'Aprovar e adicionar na caixinha'
                  : 'Salvar alterações'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Recusar */}
      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title={`Recusar pré-cadastro: ${rejecting?.name || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Motivo da recusa (opcional)
            </label>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ex.: turma já fechada, confirme a caixinha com o responsável..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejecting(null)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Recusando...' : 'Confirmar recusa'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Trocar Caixinha (somente Master) */}
      <Modal
        open={Boolean(reassigning)}
        onClose={() => setReassigning(null)}
        title="Corrigir caixinha do pré-cadastro"
        subtitle={`Participante: ${reassigning?.name || ''} (${reassigning?.email || ''})`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleReassignSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Selecione a caixinha correta
            </label>
            <select
              value={targetCxId}
              onChange={(e) => setTargetCxId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {(allCaixinhas || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {formatCaixinhaLabel(c.name, c.year, c.id)} {c.status === 'active' ? '' : '— encerrada'}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReassigning(null)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !targetCxId}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Movendo...' : 'Mover pré-cadastro'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleting)}
        title="Excluir pré-cadastro"
        message={`Deseja excluir o pré-cadastro de "${deleting?.name}"?`}
        confirmLabel="Excluir"
        danger
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting && onDeleteRequest) {
            await onDeleteRequest(deleting.id);
            setDeleting(null);
          }
        }}
      />
    </section>
  );
}
