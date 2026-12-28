import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  CalendarPlus,
  Check,
  Copy,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Caixinha,
  JoinRequest,
  LedgerEntry,
  Loan,
  Member,
  MemberRole,
  MemberStatus,
  PixKeyType,
  Raffle,
} from '../types';
import {
  calculateClosingSummary,
  copyToClipboard,
  formatBRL,
  PIX_TYPE_LABELS,
} from '../lib/finance';
import { ConfirmModal, Modal } from './Modal';
import { JoinRequestsPanel } from './JoinRequestsPanel';
import { ImportMembersModal } from './ImportMembersModal';
import { InviteLinkModal } from './InviteLinkModal';
import {
  formatPersonName,
  formatPhoneBR,
  formatPixKey,
  getPixPlaceholder,
  normalizeEmailInput,
  normalizePersonName,
  validateEmailField,
  validatePhoneField,
  validatePixKey,
} from '../lib/formatters';

export function MembersView({
  caixinha,
  allCaixinhas,
  importableCaixinhas = [],
  isMaster,
  canManageMembers,
  members,
  joinRequests,
  ledger,
  loans,
  raffles,
  onAddMember,
  onImportMembers,
  onUpdateMember,
  onGenerateSchedule,
  onDeleteMember,
  onEditJoinRequest,
  onApproveJoinRequest,
  onRejectJoinRequest,
  onReassignJoinRequest,
  onDeleteJoinRequest,
  onNotify,
}: {
  caixinha: Caixinha;
  allCaixinhas?: Caixinha[];
  importableCaixinhas?: Caixinha[];
  isMaster: boolean;
  canManageMembers: boolean;
  members: Member[];
  joinRequests: JoinRequest[];
  ledger: LedgerEntry[];
  loans: Loan[];
  raffles: Raffle[];
  onAddMember: (input: {
    name: string;
    email: string;
    phone?: string;
    role: MemberRole;
    quotas: number;
    pix1Type: PixKeyType;
    pix1Key: string;
    pix1Bank: string;
    pix2Type: PixKeyType;
    pix2Key: string;
    pix2Bank: string;
    notes?: string;
    generateSchedule: boolean;
  }) => Promise<void>;
  onImportMembers?: (
    items: Array<{ source: Member; quotas: number }>,
    options: { generateSchedule: boolean },
    sourceLabel: string
  ) => Promise<void>;
  onUpdateMember: (
    member: Member,
    updates: Partial<{
      name: string;
      email: string;
      phone: string;
      role: MemberRole;
      quotas: number;
      status: MemberStatus;
      pix1Type: PixKeyType;
      pix1Key: string;
      pix1Bank: string;
      pix2Type: PixKeyType;
      pix2Key: string;
      pix2Bank: string;
      notes: string;
    }>
  ) => Promise<void>;
  onGenerateSchedule: (member: Member) => Promise<void>;
  onDeleteMember: (member: Member) => Promise<void>;
  onEditJoinRequest: (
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
  onApproveJoinRequest: (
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
  onRejectJoinRequest: (requestId: string, reason: string) => Promise<void>;
  onReassignJoinRequest?: (
    requestId: string,
    target: { id: string; name: string; year: number }
  ) => Promise<void>;
  onDeleteJoinRequest?: (requestId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MemberStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState<Member | null>(null);
  const [copiedId, setCopiedId] = useState('');
  const [saving, setSaving] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<MemberRole>('member');
  const [quotas, setQuotas] = useState(1);
  const [status, setStatus] = useState<MemberStatus>('active');
  const [pix1Type, setPix1Type] = useState<PixKeyType>('cpf');
  const [pix1Key, setPix1Key] = useState('');
  const [pix1Bank, setPix1Bank] = useState('');
  const [pix2Type, setPix2Type] = useState<PixKeyType>('');
  const [pix2Key, setPix2Key] = useState('');
  const [pix2Bank, setPix2Bank] = useState('');
  const [notes, setNotes] = useState('');
  const [generateSchedule, setGenerateSchedule] = useState(true);
  const [formError, setFormError] = useState('');

  const closing = useMemo(
    () => calculateClosingSummary(members, ledger, loans, raffles, caixinha.rules),
    [members, ledger, loans, raffles, caixinha.rules]
  );

  const rowMap = useMemo(() => {
    const map = new Map<string, (typeof closing.rows)[number]>();
    closing.rows.forEach((r) => map.set(r.memberId, r));
    return map;
  }, [closing]);

  const filtered = useMemo(() => {
    return members.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          (m.pix1Key || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [members, search, statusFilter]);

  function openNew() {
    setEditing(null);
    setName('');
    setEmail('');
    setPhone('');
    setRole('member');
    setQuotas(1);
    setStatus('active');
    setPix1Type('cpf');
    setPix1Key('');
    setPix1Bank('');
    setPix2Type('');
    setPix2Key('');
    setPix2Bank('');
    setNotes('');
    setGenerateSchedule(true);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(m: Member) {
    setEditing(m);
    const p1Type = m.pix1Type || 'cpf';
    const p2Type = m.pix2Type || '';
    setName(formatPersonName(m.name));
    setEmail(normalizeEmailInput(m.email));
    setPhone(formatPhoneBR(m.phone || ''));
    setRole(m.role);
    setQuotas(m.quotas);
    setStatus(m.status);
    setPix1Type(p1Type);
    setPix1Key(formatPixKey(m.pix1Key || '', p1Type));
    setPix1Bank(m.pix1Bank || '');
    setPix2Type(p2Type);
    setPix2Key(p2Type ? formatPixKey(m.pix2Key || '', p2Type) : m.pix2Key || '');
    setPix2Bank(m.pix2Bank || '');
    setNotes(m.notes || '');
    setGenerateSchedule(false);
    setFormError('');
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');

    const cleanName = normalizePersonName(name);
    if (cleanName.length < 2) {
      setFormError('Informe o nome completo.');
      return;
    }
    const cleanEmail = normalizeEmailInput(email);
    const emailErr = validateEmailField(cleanEmail, false);
    if (emailErr) {
      setFormError(emailErr);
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
      if (editing) {
        await onUpdateMember(editing, {
          name: cleanName,
          email: cleanEmail,
          phone: phone.trim(),
          role: isMaster ? role : editing.role,
          quotas,
          status,
          pix1Type,
          pix1Key: pix1Key.trim(),
          pix1Bank: pix1Bank.trim(),
          pix2Type,
          pix2Key: pix2Key.trim(),
          pix2Bank: pix2Bank.trim(),
          notes: notes.trim(),
        });
      } else {
        await onAddMember({
          name: cleanName,
          email: cleanEmail,
          phone: phone.trim(),
          role: isMaster ? role : 'member',
          quotas,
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
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyPix(key: string, tag: string) {
    const ok = await copyToClipboard(key);
    if (ok) {
      setCopiedId(tag);
      onNotify('Chave PIX copiada.');
      setTimeout(() => setCopiedId(''), 1800);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Participantes e Administradores
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Aprove pré-cadastros ou cadastre cotas, e-mail de acesso e as chaves PIX 1 (principal) e 2 (secundária) de cada pessoa.
          </p>
        </div>
        {canManageMembers && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 hover:bg-teal-50 dark:hover:bg-teal-950/70 text-teal-800 dark:text-teal-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Link2 className="w-4 h-4" />
              Convidar
            </button>
            {onImportMembers && importableCaixinhas.length > 0 && (
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowDownToLine className="w-4 h-4" />
                Importar de outra caixinha
              </button>
            )}
            <button
              onClick={openNew}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Adicionar pessoa
            </button>
          </div>
        )}
      </div>

      {/* Pré-cadastros desta caixinha */}
      <JoinRequestsPanel
        title="Pré-cadastros desta caixinha"
        subtitle="Revise, edite ou aprove quem solicitou entrada sem precisar redigitar os dados."
        requests={joinRequests}
        activeCaixinha={caixinha}
        allCaixinhas={allCaixinhas}
        isMaster={isMaster}
        canManageMembers={canManageMembers}
        onEditRequest={onEditJoinRequest}
        onApproveRequest={onApproveJoinRequest}
        onRejectRequest={onRejectJoinRequest}
        onReassignCaixinha={onReassignJoinRequest}
        onDeleteRequest={onDeleteJoinRequest}
      />

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome, e-mail ou PIX..."
          className="flex-1 min-w-[200px] px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
        />
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(
            [
              ['all', 'Todos'],
              ['active', 'Ativos'],
              ['withdrawn', 'Desistentes'],
              ['removed', 'Desligados'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              onClick={() => setStatusFilter(val)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === val
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                <th className="py-3 px-4 font-medium">Nome e acesso</th>
                <th className="py-3 px-4 font-medium text-right">Cotas</th>
                <th className="py-3 px-4 font-medium">Chaves PIX</th>
                <th className="py-3 px-4 font-medium text-right">Meta juros</th>
                <th className="py-3 px-4 font-medium">Situação</th>
                <th className="py-3 px-4 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filtered.map((m) => {
                const row = rowMap.get(m.id);
                const memberHasEntries = ledger.some((e) => e.memberId === m.id);
                return (
                  <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {m.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span>{m.role === 'admin' ? 'Administrador' : 'Participante'}</span>
                        {m.email && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{m.email}</span>
                          </>
                        )}
                        {m.hasWonRaffle && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-teal-700 dark:text-teal-400">
                              Já sorteado
                            </span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-900 dark:text-slate-100">
                      {m.quotas}
                    </td>
                    <td className="py-3 px-4">
                      <div className="space-y-1">
                        {m.pix1Key ? (
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="text-slate-500 dark:text-slate-400">1:</span>
                            <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200 max-w-[180px] truncate">
                              {m.pix1Key}
                            </span>
                            <button
                              onClick={() => handleCopyPix(m.pix1Key!, `${m.id}_1`)}
                              title={`Copiar PIX 1 (${PIX_TYPE_LABELS[m.pix1Type || '']})`}
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-teal-700 cursor-pointer"
                            >
                              {copiedId === `${m.id}_1` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Sem PIX cadastrado</span>
                        )}
                        {m.pix2Key && (
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="text-slate-500 dark:text-slate-400">2:</span>
                            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 max-w-[180px] truncate">
                              {m.pix2Key}
                            </span>
                            <button
                              onClick={() => handleCopyPix(m.pix2Key!, `${m.id}_2`)}
                              title={`Copiar PIX 2 (${PIX_TYPE_LABELS[m.pix2Type || '']})`}
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-teal-700 cursor-pointer"
                            >
                              {copiedId === `${m.id}_2` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row && row.minInterestTarget > 0
                        ? `${formatBRL(row.minInterestPaid)} / ${formatBRL(row.minInterestTarget)}`
                        : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <div
                        className={`font-medium ${
                          m.status === 'active'
                            ? row?.dropoutAlert
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {m.status === 'active'
                          ? row?.dropoutAlert
                            ? `Atraso (${row.overdueInstallmentCount}m)`
                            : 'Ativo'
                          : m.status === 'withdrawn'
                            ? 'Desistente'
                            : 'Desligado'}
                      </div>
                      {row?.dropoutAlert && (
                        <div className="flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                          <AlertTriangle className="w-3 h-3" />
                          Sinal desligamento
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canManageMembers && m.quotas > 0 && !memberHasEntries && (
                          <button
                            onClick={() => onGenerateSchedule(m)}
                            title="Gerar parcelas, meta e rifas"
                            className="p-1.5 rounded-lg text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
                          >
                            <CalendarPlus className="w-4 h-4" />
                          </button>
                        )}
                        {canManageMembers && (
                          <button
                            onClick={() => openEdit(m)}
                            title="Editar cadastro"
                            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {isMaster && (
                          <button
                            onClick={() => setDeleting(m)}
                            title="Remover pessoa"
                            className="p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400">
                    Nenhuma pessoa cadastrada com este filtro. Clique em “Adicionar pessoa” para começar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Adicionar/Editar */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar: ${editing.name}` : 'Adicionar participante ou administrador'}
        subtitle="O e-mail vincula automaticamente a conta da pessoa ao entrar no app (Google ou e-mail e senha)."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} noValidate className="space-y-4">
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
                E-mail de acesso (login)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(normalizeEmailInput(e.target.value))}
                placeholder="nome@exemplo.com"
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
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Cotas
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={quotas}
                  onChange={(e) => setQuotas(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Perfil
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
            </div>
          </div>

          {editing && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Situação na caixinha
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as MemberStatus)}
                className="w-full sm:w-56 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="active">Ativo</option>
                <option value="withdrawn">Desistente ({caixinha.rules.dropoutRefundRate}% retorno)</option>
                <option value="removed">Desligado por atraso</option>
              </select>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Chave PIX 1 — Principal (prioritária)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={pix1Type}
                onChange={(e) => {
                  const next = e.target.value as PixKeyType;
                  setPix1Type(next);
                  setPix1Key((prev) => formatPixKey(prev, next));
                }}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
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
                className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                placeholder="Banco (opcional)"
                value={pix1Bank}
                onChange={(e) => setPix1Bank(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 pt-1">
              Chave PIX 2 — Secundária (alternativa)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={pix2Type}
                onChange={(e) => {
                  const next = e.target.value as PixKeyType;
                  setPix2Type(next);
                  setPix2Key((prev) => (next ? formatPixKey(prev, next) : ''));
                }}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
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
                className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
              <input
                type="text"
                disabled={!pix2Type}
                placeholder="Banco (opcional)"
                value={pix2Bank}
                onChange={(e) => setPix2Bank(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
            </div>
          </div>

          {!editing && quotas > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={generateSchedule}
                onChange={(e) => setGenerateSchedule(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              Gerar automaticamente {caixinha.rules.installmentCount} mensalidades,{' '}
              {caixinha.rules.minInterestInstallmentCount} parcelas da meta de juros e rifas programadas
            </label>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Cadastrar'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleting)}
        title="Remover participante"
        message={`Deseja remover "${deleting?.name}" desta caixinha? Para preservar o histórico financeiro de quem desistiu ou atrasou, prefira editar a situação para "Desistente" ou "Desligado".`}
        confirmLabel="Remover mesmo assim"
        danger
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) {
            await onDeleteMember(deleting);
            setDeleting(null);
          }
        }}
      />

      {onImportMembers && (
        <ImportMembersModal
          open={importOpen}
          targetCaixinha={caixinha}
          sourceCaixinhas={importableCaixinhas}
          existingMembers={members}
          onClose={() => setImportOpen(false)}
          onImport={onImportMembers}
        />
      )}

      <InviteLinkModal
        open={inviteOpen}
        caixinha={caixinha}
        onClose={() => setInviteOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
}
