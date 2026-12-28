import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  Caixinha,
  MemberRole,
  Membership,
  PixKeyType,
  UserProfile,
} from '../types';
import { copyToClipboard, formatCaixinhaLabel, normalizeEmail, PIX_TYPE_LABELS } from '../lib/finance';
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

type UserFilter = 'all' | 'active_member' | 'admin' | 'unlinked' | 'disabled';

interface UserCaixinhaHistoryItem {
  caixinhaId: string;
  caixinhaName: string;
  caixinhaYear: number;
  caixinhaStatus: Caixinha['status'];
  role: 'admin' | 'member';
  memberStatus: 'active' | 'withdrawn' | 'removed' | 'admin_only';
}

const CAIXINHA_STATUS_LABELS: Record<Caixinha['status'], string> = {
  active: 'Ativa',
  closed: 'Encerrada',
  archived: 'Arquivada',
};

const MEMBER_STATUS_LABELS: Record<UserCaixinhaHistoryItem['memberStatus'], string> = {
  active: 'Ativo',
  withdrawn: 'Desistente',
  removed: 'Desligado',
  admin_only: 'Somente admin',
};

const PIX_OPTIONS: Array<[PixKeyType, string]> = [
  ['', 'Não informado'],
  ['cpf', 'CPF / CNPJ'],
  ['email', 'E-mail'],
  ['phone', 'Celular'],
  ['random', 'Chave aleatória'],
];

export function UserManagementPanel({
  activeCaixinha,
  allCaixinhas,
  allUsers,
  allMemberships,
  masterEmail,
  onUpdateUserProfile,
  onToggleUserDisabled,
  onDeleteUserProfile,
  onPromoteAdmin,
  onNotify,
}: {
  activeCaixinha: Caixinha;
  allCaixinhas: Caixinha[];
  allUsers: UserProfile[];
  allMemberships: Membership[];
  masterEmail: string;
  onUpdateUserProfile: (
    user: UserProfile,
    updates: {
      displayName: string;
      phone: string;
      pix1Type: PixKeyType;
      pix1Key: string;
      pix1Bank: string;
      pix2Type: PixKeyType;
      pix2Key: string;
      pix2Bank: string;
    },
    linkToCaixinha?: {
      caixinha: Caixinha;
      quotas: number;
      role: MemberRole;
      generateSchedule: boolean;
    }
  ) => Promise<void>;
  onToggleUserDisabled: (user: UserProfile, disabled: boolean) => Promise<void>;
  onDeleteUserProfile: (user: UserProfile) => Promise<void>;
  onPromoteAdmin: (email: string) => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [viewingUser, setViewingUser] = useState<UserProfile | null>(null);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [disablingUser, setDisablingUser] = useState<UserProfile | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  // Form state for editing base profile
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [pix1Type, setPix1Type] = useState<PixKeyType>('');
  const [pix1Key, setPix1Key] = useState('');
  const [pix1Bank, setPix1Bank] = useState('');
  const [pix2Type, setPix2Type] = useState<PixKeyType>('');
  const [pix2Key, setPix2Key] = useState('');
  const [pix2Bank, setPix2Bank] = useState('');
  const [linkCaixinhaId, setLinkCaixinhaId] = useState('');
  const [linkQuotas, setLinkQuotas] = useState(1);
  const [linkRole, setLinkRole] = useState<MemberRole>('member');
  const [linkGenerateSchedule, setLinkGenerateSchedule] = useState(true);
  const [formError, setFormError] = useState('');

  const caixinhaMap = useMemo(() => {
    const map = new Map<string, Caixinha>();
    allCaixinhas.forEach((c) => map.set(c.id, c));
    return map;
  }, [allCaixinhas]);

  const userRows = useMemo(() => {
    const msByEmail = new Map<string, Membership[]>();
    allMemberships.forEach((m) => {
      const em = normalizeEmail(m.email);
      if (!em) return;
      const list = msByEmail.get(em) || [];
      list.push(m);
      msByEmail.set(em, list);
    });

    return allUsers
      .map((user) => {
        const norm = normalizeEmail(user.email);
        const byCaixinha = new Map<string, UserCaixinhaHistoryItem>();

        (msByEmail.get(norm) || []).forEach((m) => {
          const c = caixinhaMap.get(m.caixinhaId);
          byCaixinha.set(m.caixinhaId, {
            caixinhaId: m.caixinhaId,
            caixinhaName: c?.name || m.caixinhaName,
            caixinhaYear: c?.year || m.caixinhaYear,
            caixinhaStatus: c?.status || 'archived',
            role: m.role,
            memberStatus: m.status,
          });
        });

        allCaixinhas.forEach((c) => {
          const isAdminInC =
            c.adminEmails.map(normalizeEmail).includes(norm) ||
            c.adminUids.includes(user.uid);
          if (isAdminInC) {
            const existing = byCaixinha.get(c.id);
            if (existing) {
              existing.role = 'admin';
            } else {
              byCaixinha.set(c.id, {
                caixinhaId: c.id,
                caixinhaName: c.name,
                caixinhaYear: c.year,
                caixinhaStatus: c.status,
                role: 'admin',
                memberStatus: 'admin_only',
              });
            }
          }
        });

        const history = Array.from(byCaixinha.values()).sort(
          (a, b) => b.caixinhaYear - a.caixinhaYear || a.caixinhaName.localeCompare(b.caixinhaName)
        );
        const activeCount = history.filter((h) => h.caixinhaStatus === 'active').length;
        const pastCount = history.filter((h) => h.caixinhaStatus !== 'active').length;
        const isAdminAnywhere = history.some((h) => h.role === 'admin') || norm === masterEmail;
        const hasHistory = history.length > 0;
        const isMasterUser = norm === masterEmail;

        return {
          user,
          norm,
          history,
          activeCount,
          pastCount,
          isAdminAnywhere,
          hasHistory,
          isMasterUser,
        };
      })
      .sort((a, b) => {
        if (a.isMasterUser && !b.isMasterUser) return -1;
        if (!a.isMasterUser && b.isMasterUser) return 1;
        if (Boolean(a.user.disabled) !== Boolean(b.user.disabled)) {
          return a.user.disabled ? 1 : -1;
        }
        return (a.user.displayName || a.user.email).localeCompare(b.user.displayName || b.user.email);
      });
  }, [allUsers, allMemberships, allCaixinhas, caixinhaMap, masterEmail]);

  const counts = useMemo(() => {
    return {
      all: userRows.length,
      active_member: userRows.filter((r) => !r.user.disabled && r.activeCount > 0).length,
      admin: userRows.filter((r) => !r.user.disabled && r.isAdminAnywhere).length,
      unlinked: userRows.filter((r) => !r.user.disabled && !r.hasHistory && !r.isMasterUser).length,
      disabled: userRows.filter((r) => Boolean(r.user.disabled)).length,
    };
  }, [userRows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return userRows.filter((r) => {
      if (filter === 'active_member' && (r.user.disabled || r.activeCount === 0)) return false;
      if (filter === 'admin' && (r.user.disabled || !r.isAdminAnywhere)) return false;
      if (filter === 'unlinked' && (r.user.disabled || r.hasHistory || r.isMasterUser)) return false;
      if (filter === 'disabled' && !r.user.disabled) return false;
      if (q) {
        return (
          (r.user.displayName || '').toLowerCase().includes(q) ||
          r.norm.includes(q) ||
          (r.user.phone || '').toLowerCase().includes(q) ||
          (r.user.pix1Key || '').toLowerCase().includes(q) ||
          (r.user.pix2Key || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [userRows, search, filter]);

  const viewingRow = useMemo(
    () => (viewingUser ? userRows.find((r) => r.user.uid === viewingUser.uid) || null : null),
    [viewingUser, userRows]
  );

  const editingRow = useMemo(
    () => (editingUser ? userRows.find((r) => r.user.uid === editingUser.uid) || null : null),
    [editingUser, userRows]
  );

  const activeCaixinhas = useMemo(
    () => allCaixinhas.filter((c) => c.status === 'active'),
    [allCaixinhas]
  );

  const availableActiveCaixinhas = useMemo(() => {
    if (!editingRow) return activeCaixinhas;
    const memberCaixinhaIds = new Set(
      editingRow.history
        .filter((h) => h.memberStatus !== 'admin_only')
        .map((h) => h.caixinhaId)
    );
    return activeCaixinhas.filter((c) => !memberCaixinhaIds.has(c.id));
  }, [editingRow, activeCaixinhas]);

  function openEdit(u: UserProfile) {
    const p1Type = u.pix1Type || '';
    const p2Type = u.pix2Type || '';
    setEditingUser(u);
    setDisplayName(formatPersonName(u.displayName || ''));
    setPhone(formatPhoneBR(u.phone || ''));
    setPix1Type(p1Type);
    setPix1Key(p1Type ? formatPixKey(u.pix1Key || '', p1Type) : u.pix1Key || '');
    setPix1Bank(u.pix1Bank || '');
    setPix2Type(p2Type);
    setPix2Key(p2Type ? formatPixKey(u.pix2Key || '', p2Type) : u.pix2Key || '');
    setPix2Bank(u.pix2Bank || '');
    setLinkCaixinhaId('');
    setLinkQuotas(1);
    setLinkRole('member');
    setLinkGenerateSchedule(true);
    setFormError('');
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setFormError('');

    const cleanName = normalizePersonName(displayName);
    if (cleanName.length < 2) {
      setFormError('Informe o nome completo.');
      return;
    }
    const phoneErr = validatePhoneField(phone);
    if (phoneErr) {
      setFormError(phoneErr);
      return;
    }
    if (pix1Key.trim() && !pix1Type) {
      setFormError('PIX 1: selecione o tipo da chave principal.');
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
      const targetCaixinha = linkCaixinhaId
        ? availableActiveCaixinhas.find((c) => c.id === linkCaixinhaId)
        : undefined;
      await onUpdateUserProfile(
        editingUser,
        {
          displayName: cleanName,
          phone: phone.trim(),
          pix1Type,
          pix1Key: pix1Key.trim(),
          pix1Bank: pix1Bank.trim(),
          pix2Type,
          pix2Key: pix2Key.trim(),
          pix2Bank: pix2Bank.trim(),
        },
        targetCaixinha
          ? {
              caixinha: targetCaixinha,
              quotas: Math.max(1, Math.min(50, Math.floor(linkQuotas) || 1)),
              role: linkRole,
              generateSchedule: linkGenerateSchedule,
            }
          : undefined
      );
      setEditingUser(null);
    } finally {
      setSaving(false);
    }
  }

  async function handleCopy(text: string, tag: string) {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(tag);
      onNotify('Chave PIX copiada.');
      setTimeout(() => setCopiedKey(''), 1800);
    }
  }

  function formatSummary(activeCount: number, pastCount: number): string {
    const parts: string[] = [];
    if (activeCount > 0) parts.push(`${activeCount} ${activeCount === 1 ? 'ativa' : 'ativas'}`);
    if (pastCount > 0) parts.push(`${pastCount} ${pastCount === 1 ? 'encerrada' : 'encerradas'}`);
    return parts.length > 0 ? parts.join(' · ') : 'Sem vínculo';
  }

  return (
    <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Todos os usuários do sistema ({userRows.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Visão geral de todas as contas e vínculos em caixinhas. Desativar preserva o histórico financeiro; excluir fica liberado apenas para contas sem vínculo.
            </p>
          </div>
        </div>
      </div>

      {/* Busca e filtros */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, e-mail, telefone ou PIX..."
            className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(
            [
              ['all', `Todos (${counts.all})`],
              ['active_member', `Em ativa (${counts.active_member})`],
              ['admin', `Admins (${counts.admin})`],
              ['unlinked', `Sem vínculo (${counts.unlinked})`],
              ['disabled', `Desativados (${counts.disabled})`],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilter(val)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filter === val
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tabela enxuta */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                <th className="py-2.5 px-4 font-medium">Usuário</th>
                <th className="py-2.5 px-4 font-medium">Caixinhas</th>
                <th className="py-2.5 px-4 font-medium">Situação</th>
                <th className="py-2.5 px-4 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filtered.map((row) => {
                const { user, history, activeCount, pastCount, isAdminAnywhere, hasHistory, isMasterUser } = row;
                const isDisabled = Boolean(user.disabled);
                return (
                  <tr
                    key={user.uid}
                    className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                      isDisabled ? 'opacity-70' : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {user.displayName || 'Sem nome'}
                        </span>
                        {isMasterUser && (
                          <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                            Master
                          </span>
                        )}
                        {!isMasterUser && isAdminAnywhere && (
                          <span className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
                            Admin
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {user.email}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs text-slate-700 dark:text-slate-300">
                        {formatSummary(activeCount, pastCount)}
                      </div>
                      {history.length > 0 && (
                        <div className="text-[11px] text-slate-400 truncate max-w-[220px] mt-0.5">
                          {history.map((h) => h.caixinhaName).join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-medium ${
                          isDisabled
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {isDisabled ? 'Desativado' : 'Ativo'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingUser(user)}
                          title="Ver detalhes"
                          aria-label={`Ver detalhes de ${user.displayName || user.email}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(user)}
                          title="Editar cadastro base"
                          aria-label={`Editar ${user.displayName || user.email}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {!isMasterUser && (
                          <button
                            type="button"
                            onClick={() => setDisablingUser(user)}
                            title={isDisabled ? 'Reativar acesso' : 'Desativar acesso'}
                            aria-label={
                              isDisabled
                                ? `Reativar ${user.displayName || user.email}`
                                : `Desativar ${user.displayName || user.email}`
                            }
                            className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                              isDisabled
                                ? 'text-emerald-600 dark:text-emerald-400 hover:text-emerald-700'
                                : 'text-amber-600 dark:text-amber-400 hover:text-amber-700'
                            }`}
                          >
                            {isDisabled ? (
                              <UserCheck className="w-4 h-4" />
                            ) : (
                              <UserX className="w-4 h-4" />
                            )}
                          </button>
                        )}
                        {!isMasterUser && !hasHistory ? (
                          <button
                            type="button"
                            onClick={() => setDeletingUser(user)}
                            title="Excluir perfil sem vínculo"
                            aria-label={`Excluir ${user.displayName || user.email}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : !isMasterUser ? (
                          <button
                            type="button"
                            disabled
                            title="Usuário possui histórico em caixinha. Use Desativar para preservar os cálculos."
                            aria-label="Exclusão bloqueada por histórico"
                            className="p-1.5 rounded-lg text-slate-300 dark:text-slate-700 cursor-not-allowed"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    Nenhum usuário encontrado com esse filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Detalhes (Olhinho) */}
      <Modal
        open={Boolean(viewingRow)}
        onClose={() => setViewingUser(null)}
        title={viewingRow?.user.displayName || 'Detalhes do usuário'}
        subtitle={viewingRow?.user.email}
        maxWidth="max-w-lg"
      >
        {viewingRow && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Telefone</div>
                <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                  {viewingRow.user.phone || 'Não informado'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Situação global</div>
                <div
                  className={`font-medium mt-0.5 ${
                    viewingRow.user.disabled
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {viewingRow.user.disabled ? 'Acesso desativado' : 'Ativo'}
                  {viewingRow.isMasterUser ? ' · Master' : ''}
                </div>
              </div>
            </div>

            {/* Chaves PIX */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Chaves PIX cadastradas
              </h4>
              {viewingRow.user.pix1Key || viewingRow.user.pix2Key ? (
                <div className="space-y-2">
                  {viewingRow.user.pix1Key && (
                    <div className="flex items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                      <div className="min-w-0">
                        <div className="text-slate-500 dark:text-slate-400">
                          PIX 1 · {PIX_TYPE_LABELS[viewingRow.user.pix1Type || ''] || 'Chave'}
                          {viewingRow.user.pix1Bank ? ` · ${viewingRow.user.pix1Bank}` : ''}
                        </div>
                        <div className="font-mono text-slate-900 dark:text-slate-100 truncate mt-0.5">
                          {viewingRow.user.pix1Key}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(viewingRow.user.pix1Key!, 'pix1')}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-teal-700 shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'pix1' ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  )}
                  {viewingRow.user.pix2Key && (
                    <div className="flex items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                      <div className="min-w-0">
                        <div className="text-slate-500 dark:text-slate-400">
                          PIX 2 · {PIX_TYPE_LABELS[viewingRow.user.pix2Type || ''] || 'Chave'}
                          {viewingRow.user.pix2Bank ? ` · ${viewingRow.user.pix2Bank}` : ''}
                        </div>
                        <div className="font-mono text-slate-900 dark:text-slate-100 truncate mt-0.5">
                          {viewingRow.user.pix2Key}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(viewingRow.user.pix2Key!, 'pix2')}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-teal-700 shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'pix2' ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nenhuma chave PIX informada no cadastro base.
                </p>
              )}
            </div>

            {/* Histórico de caixinhas */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Caixinhas ({viewingRow.history.length})
              </h4>
              {viewingRow.history.length > 0 ? (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {viewingRow.history.map((h) => (
                    <div
                      key={h.caixinhaId}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {formatCaixinhaLabel(h.caixinhaName, h.caixinhaYear, h.caixinhaId)}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                          {h.role === 'admin' ? 'Administrador' : 'Participante'} ·{' '}
                          {MEMBER_STATUS_LABELS[h.memberStatus]}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-medium ${
                          h.caixinhaStatus === 'active'
                            ? 'text-teal-700 dark:text-teal-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {CAIXINHA_STATUS_LABELS[h.caixinhaStatus]}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Este usuário ainda não está vinculado a nenhuma caixinha.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              {!viewingRow.isMasterUser &&
              !viewingRow.user.disabled &&
              !activeCaixinha.adminEmails.map(normalizeEmail).includes(viewingRow.norm) ? (
                <button
                  type="button"
                  onClick={async () => {
                    await onPromoteAdmin(viewingRow.norm);
                    setViewingUser(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Tornar admin de “{activeCaixinha.name}”
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setViewingUser(null)}
                className="px-4 py-1.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Editar cadastro base */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => !saving && setEditingUser(null)}
        title="Editar cadastro base"
        subtitle={editingUser?.email}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveEdit} noValidate className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Altera apenas o cadastro global usado em futuros pré-cadastros. Registros, pagamentos e cálculos das caixinhas ativas ou encerradas não são alterados.
          </p>

          {formError && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nome completo
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(formatPersonName(e.target.value))}
                placeholder="Nome e sobrenome"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                E-mail (não editável)
              </label>
              <input
                type="email"
                disabled
                value={editingUser?.email || ''}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-500"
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
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Chave PIX 1 (principal)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={pix1Type}
                onChange={(e) => {
                  const next = e.target.value as PixKeyType;
                  setPix1Type(next);
                  setPix1Key((prev) => (next ? formatPixKey(prev, next) : ''));
                }}
                className="px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {PIX_OPTIONS.map(([val, lbl]) => (
                  <option key={val} value={val}>
                    {lbl}
                  </option>
                ))}
              </select>
              <input
                type="text"
                disabled={!pix1Type}
                value={pix1Key}
                onChange={(e) => setPix1Key(formatPixKey(e.target.value, pix1Type))}
                placeholder={pix1Type ? getPixPlaceholder(pix1Type) : 'Selecione o tipo'}
                className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
              <input
                type="text"
                disabled={!pix1Type}
                value={pix1Bank}
                onChange={(e) => setPix1Bank(e.target.value)}
                placeholder="Banco"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
            </div>

            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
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
                {PIX_OPTIONS.map(([val, lbl]) => (
                  <option key={val} value={val}>
                    {lbl}
                  </option>
                ))}
              </select>
              <input
                type="text"
                disabled={!pix2Type}
                value={pix2Key}
                onChange={(e) => setPix2Key(formatPixKey(e.target.value, pix2Type))}
                placeholder={pix2Type ? getPixPlaceholder(pix2Type) : 'Selecione o tipo'}
                className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
              <input
                type="text"
                disabled={!pix2Type}
                value={pix2Bank}
                onChange={(e) => setPix2Bank(e.target.value)}
                placeholder="Banco"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Vincular a uma caixinha ativa (opcional)
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Apenas caixinhas ativas em que esta pessoa ainda não participa aparecem abaixo.
              </p>
            </div>

            {editingUser?.disabled ? (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Reative o acesso deste usuário para poder vinculá-lo a uma caixinha ativa.
              </p>
            ) : activeCaixinhas.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nenhuma caixinha ativa disponível no momento.
              </p>
            ) : availableActiveCaixinhas.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Este usuário já está vinculado a todas as caixinhas ativas.
              </p>
            ) : (
              <>
                <select
                  value={linkCaixinhaId}
                  onChange={(e) => setLinkCaixinhaId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">Não vincular agora</option>
                  {availableActiveCaixinhas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatCaixinhaLabel(c.name, c.year, c.id)}
                    </option>
                  ))}
                </select>

                {linkCaixinhaId && (
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Cotas
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={linkQuotas}
                          onChange={(e) =>
                            setLinkQuotas(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                          }
                          className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Papel na caixinha
                        </label>
                        <select
                          value={linkRole}
                          onChange={(e) => setLinkRole(e.target.value as MemberRole)}
                          className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="member">Participante</option>
                          <option value="admin">Administrador</option>
                        </select>
                      </div>
                    </div>

                    <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={linkGenerateSchedule}
                        onChange={(e) => setLinkGenerateSchedule(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                      />
                      <span>
                        Gerar cronograma inicial (mensalidades, meta de juros e rifas).
                      </span>
                    </label>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              disabled={saving}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
            >
              {saving
                ? 'Salvando...'
                : linkCaixinhaId
                  ? 'Salvar e vincular'
                  : 'Salvar alterações'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirmar desativação / reativação */}
      <ConfirmModal
        open={Boolean(disablingUser)}
        title={disablingUser?.disabled ? 'Reativar acesso do usuário' : 'Desativar acesso do usuário'}
        message={
          disablingUser?.disabled
            ? `Deseja reativar o acesso de "${disablingUser?.displayName}" (${disablingUser?.email})? A pessoa poderá voltar a entrar normalmente no sistema.`
            : `Deseja desativar o acesso de "${disablingUser?.displayName}" (${disablingUser?.email})? Ela não conseguirá acessar o app enquanto estiver desativada, mas todo o histórico e os cálculos das caixinhas continuarão 100% preservados.`
        }
        confirmLabel={disablingUser?.disabled ? 'Reativar' : 'Desativar'}
        danger={!disablingUser?.disabled}
        loading={actionLoading}
        onClose={() => !actionLoading && setDisablingUser(null)}
        onConfirm={async () => {
          if (!disablingUser) return;
          setActionLoading(true);
          try {
            await onToggleUserDisabled(disablingUser, !disablingUser.disabled);
            setDisablingUser(null);
          } finally {
            setActionLoading(false);
          }
        }}
      />

      {/* Confirmar exclusão (somente sem vínculo) */}
      <ConfirmModal
        open={Boolean(deletingUser)}
        title="Excluir perfil sem vínculo"
        message={`Deseja excluir o perfil de "${deletingUser?.displayName}" (${deletingUser?.email}) da lista do sistema? Como essa conta não participa de nenhuma caixinha, nenhum cálculo será afetado. (O login no Firebase Authentication não é apagado por aqui.)`}
        confirmLabel="Excluir perfil"
        danger
        loading={actionLoading}
        onClose={() => !actionLoading && setDeletingUser(null)}
        onConfirm={async () => {
          if (!deletingUser) return;
          setActionLoading(true);
          try {
            await onDeleteUserProfile(deletingUser);
            setDeletingUser(null);
          } finally {
            setActionLoading(false);
          }
        }}
      />
    </section>
  );
}
