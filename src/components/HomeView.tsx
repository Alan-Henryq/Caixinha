import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Info,
  KeyRound,
  Plus,
  ShieldCheck,
  UserPlus,
  Wallet,
} from 'lucide-react';
import {
  AppSection,
  Caixinha,
  JoinRequest,
  UserProfile,
} from '../types';
import { formatBRL, getCaixinhaCode, normalizeEmail } from '../lib/finance';

type HomeFilter = 'all' | 'active' | 'closed';

const STATUS_META: Record<Caixinha['status'], { label: string; dot: string; text: string }> = {
  active: {
    label: 'Ativa',
    dot: 'bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-400',
  },
  closed: {
    label: 'Encerrada',
    dot: 'bg-slate-400',
    text: 'text-slate-500 dark:text-slate-400',
  },
  archived: {
    label: 'Arquivada',
    dot: 'bg-slate-400',
    text: 'text-slate-500 dark:text-slate-400',
  },
};

export function HomeView({
  profile,
  isMaster,
  userEmail,
  userUid,
  caixinhas,
  activeCaixinhaId,
  allJoinRequests,
  myJoinRequests,
  onSelectCaixinha,
  onCreateCaixinha,
  onNavigate,
}: {
  profile: UserProfile;
  isMaster: boolean;
  userEmail: string;
  userUid: string;
  caixinhas: Caixinha[];
  activeCaixinhaId: string;
  allJoinRequests: JoinRequest[];
  myJoinRequests: JoinRequest[];
  onSelectCaixinha: (caixinhaId: string) => void;
  onCreateCaixinha: () => void;
  onNavigate: (section: AppSection) => void;
}) {
  const [filter, setFilter] = useState<HomeFilter>('all');

  const normEmail = normalizeEmail(userEmail);

  const isAdminInCaixinha = (c: Caixinha) =>
    isMaster ||
    c.adminEmails.map(normalizeEmail).includes(normEmail) ||
    c.adminUids.includes(userUid);

  const globalRoleLabel = useMemo(() => {
    if (isMaster) return 'Master';
    if (caixinhas.some((c) => isAdminInCaixinha(c))) return 'Administrador';
    return 'Participante';
  }, [isMaster, caixinhas, normEmail, userUid]);

  const activeCount = useMemo(
    () => caixinhas.filter((c) => c.status === 'active').length,
    [caixinhas]
  );

  const closedCount = useMemo(
    () => caixinhas.filter((c) => c.status !== 'active').length,
    [caixinhas]
  );

  const filteredCaixinhas = useMemo(() => {
    if (filter === 'active') return caixinhas.filter((c) => c.status === 'active');
    if (filter === 'closed') return caixinhas.filter((c) => c.status !== 'active');
    return caixinhas;
  }, [caixinhas, filter]);

  const pendingByCaixinha = useMemo(() => {
    const map = new Map<string, number>();
    if (!isMaster) return map;
    allJoinRequests
      .filter((r) => r.status === 'pending' && r.caixinhaId && r.caixinhaId !== 'unassigned')
      .forEach((r) => map.set(r.caixinhaId, (map.get(r.caixinhaId) || 0) + 1));
    return map;
  }, [isMaster, allJoinRequests]);

  const totalPendingRequests = useMemo(
    () => (isMaster ? allJoinRequests.filter((r) => r.status === 'pending').length : 0),
    [isMaster, allJoinRequests]
  );

  const myPendingRequests = useMemo(
    () => myJoinRequests.filter((r) => r.status === 'pending').length,
    [myJoinRequests]
  );

  const firstName = (profile.displayName || profile.email || 'usuário')
    .trim()
    .split(/\s+/)[0];
  const initial = (firstName[0] || 'U').toUpperCase();
  const missingPixOrPhone = !profile.pix1Key || !profile.phone;

  return (
    <div className="space-y-6">
      {/* Cartão de boas-vindas e dados do usuário */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-teal-700 text-white font-bold text-lg flex items-center justify-center shrink-0">
              {initial}
            </div>
            <div className="min-w-0">
              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
                Bem-vindo(a), {firstName}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {caixinhas.length > 0
                  ? 'Escolha uma caixinha abaixo para abrir o painel e acompanhar tudo.'
                  : isMaster
                    ? 'Crie sua primeira caixinha para começar a gerenciar os ciclos.'
                    : 'Você ainda não está vinculado a uma caixinha. Faça seu pré-cadastro para solicitar entrada.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('my_profile')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Meu PIX e perfil
            </button>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" />
              Sobre
            </button>
          </div>
        </div>

        {/* Resumo dos dados do usuário */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800">
          <div className="px-5 py-3.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Nome</div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
              {profile.displayName || 'Não informado'}
            </div>
          </div>
          <div className="px-5 py-3.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">E-mail</div>
            <div className="text-sm text-slate-800 dark:text-slate-200 truncate mt-0.5">
              {profile.email}
            </div>
          </div>
          <div className="px-5 py-3.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Perfil</div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {globalRoleLabel}
            </div>
          </div>
          <div className="px-5 py-3.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Situação
            </div>
            <div className="flex items-center gap-2 text-sm font-medium mt-0.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="text-emerald-700 dark:text-emerald-400">Ativo</span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-normal truncate">
                · {activeCount} {activeCount === 1 ? 'ativa' : 'ativas'}
              </span>
            </div>
          </div>
        </div>

        {missingPixOrPhone && (
          <div className="px-5 py-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span>
              Complete seu telefone e sua chave PIX principal para facilitar recebimentos e futuros cadastros.
            </span>
            <button
              type="button"
              onClick={() => onNavigate('my_profile')}
              className="font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              Completar dados
            </button>
          </div>
        )}
      </section>

      {/* Aviso rápido de pré-cadastros pendentes para o Master */}
      {isMaster && totalPendingRequests > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('master_admins')}
          className="w-full p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 flex items-center justify-between gap-3 text-left hover:border-amber-300 dark:hover:border-amber-800 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <ShieldCheck className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                {totalPendingRequests}{' '}
                {totalPendingRequests === 1
                  ? 'pré-cadastro aguardando aprovação'
                  : 'pré-cadastros aguardando aprovação'}
              </div>
              <div className="text-xs text-amber-800/80 dark:text-amber-300/80">
                Abra Gestão de usuários para revisar, editar ou aprovar.
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
        </button>
      )}

      {/* Aviso rápido para participante com pedido pendente */}
      {!isMaster && myPendingRequests > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('pre_register')}
          className="w-full p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 flex items-center justify-between gap-3 text-left hover:border-amber-300 dark:hover:border-amber-800 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Clock className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                {myPendingRequests === 1
                  ? 'Você tem 1 pré-cadastro aguardando aprovação'
                  : `Você tem ${myPendingRequests} pré-cadastros aguardando aprovação`}
              </div>
              <div className="text-xs text-amber-800/80 dark:text-amber-300/80">
                Toque para acompanhar ou editar seus dados enviados.
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
        </button>
      )}

      {/* Grade de caixinhas */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {isMaster ? 'Todas as caixinhas' : 'Suas caixinhas'}
              <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                ({caixinhas.length})
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clique em um card para entrar no painel da caixinha.
            </p>
          </div>

          {activeCount > 0 && closedCount > 0 && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  ['all', `Todas (${caixinhas.length})`],
                  ['active', `Ativas (${activeCount})`],
                  ['closed', `Encerradas (${closedCount})`],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFilter(val)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    filter === val
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCaixinhas.map((c) => {
            const st = STATUS_META[c.status];
            const roleInC = isMaster
              ? 'Master'
              : isAdminInCaixinha(c)
                ? 'Administrador'
                : 'Participante';
            const isSelected = c.id === activeCaixinhaId;
            const pendingCount = pendingByCaixinha.get(c.id) || 0;
            const code = getCaixinhaCode(c.id);

            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectCaixinha(c.id)}
                className={`group text-left p-5 rounded-xl border bg-white dark:bg-slate-900 transition-all flex flex-col justify-between gap-4 cursor-pointer hover:border-teal-600 dark:hover:border-teal-500 hover:shadow-sm ${
                  isSelected
                    ? 'border-teal-500/70 dark:border-teal-600/70'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
                      {code}
                    </span>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${st.text}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                      {st.label}
                    </span>
                  </div>

                  <div>
                    <div className="text-base font-semibold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                      {c.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Ciclo {c.year} · {roleInC}
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {c.rules.installmentCount} parcelas de{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatBRL(c.rules.installmentAmount)}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-teal-700 dark:text-teal-400 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Abrir painel
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                  {pendingCount > 0 ? (
                    <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                      {pendingCount} {pendingCount === 1 ? 'pendente' : 'pendentes'}
                    </span>
                  ) : isSelected && caixinhas.length > 1 ? (
                    <span className="text-[11px] text-slate-400">Última aberta</span>
                  ) : null}
                </div>
              </button>
            );
          })}

          {/* Card de ação rápida: Criar caixinha (Master) */}
          {isMaster && (
            <button
              type="button"
              onClick={onCreateCaixinha}
              className="min-h-[168px] p-5 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 bg-transparent hover:bg-teal-50/40 dark:hover:bg-teal-950/20 transition-colors flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-400 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                <Plus className="w-5 h-5" />
              </div>
              <span className="text-sm font-semibold">Criar nova caixinha</span>
              <span className="text-xs text-slate-400">Configurar ciclo, regras e PIX</span>
            </button>
          )}

          {/* Card de ação rápida: Pré-cadastro (Participante/Admin) */}
          {!isMaster && (
            <button
              type="button"
              onClick={() => onNavigate('pre_register')}
              className="min-h-[168px] p-5 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 bg-transparent hover:bg-teal-50/40 dark:hover:bg-teal-950/20 transition-colors flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-400 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                {caixinhas.length === 0 ? (
                  <Wallet className="w-5 h-5" />
                ) : (
                  <UserPlus className="w-5 h-5" />
                )}
              </div>
              <span className="text-sm font-semibold">
                {caixinhas.length === 0 ? 'Fazer pré-cadastro' : 'Entrar em outra caixinha'}
              </span>
              <span className="text-xs text-slate-400 text-center">
                Escolha uma caixinha ativa e envie seus dados
              </span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
