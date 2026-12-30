import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Calculator,
  Link2,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  AppSection,
  Caixinha,
  CaixinhaNotice,
  LedgerEntry,
  Loan,
  LoanSchedule,
  Member,
  Raffle,
  Receipt,
} from '../types';
import {
  calculateClosingSummary,
  computeMinInterestOffsetMap,
  formatBRL,
  formatDateBR,
  formatPercent,
  getLedgerStatusLabel,
  getLedgerTypeLabel,
  isEntryOverdue,
  isScheduleExpired,
  MONTH_NAMES,
} from '../lib/finance';
import { OfficialPixBanner } from './OfficialPixBanner';
import { NoticeBoardBanner } from './NoticeBoardBanner';

export function DashboardView({
  caixinha,
  isAdminView,
  canEditPix,
  authorName,
  currentMember,
  members,
  ledger,
  loans,
  schedules = [],
  raffles,
  receipts,
  onNavigate,
  onOpenSchedules,
  onEditPix,
  onSaveNotice,
  onOpenSimulator,
  onOpenInvite,
  onUploadReceiptForEntry,
  onNotify,
}: {
  caixinha: Caixinha;
  isAdminView: boolean;
  canEditPix: boolean;
  authorName: string;
  currentMember: Member | null;
  members: Member[];
  ledger: LedgerEntry[];
  loans: Loan[];
  schedules?: LoanSchedule[];
  raffles: Raffle[];
  receipts: Receipt[];
  onNavigate: (section: AppSection) => void;
  onOpenSchedules?: () => void;
  onEditPix: () => void;
  onSaveNotice: (notice: CaixinhaNotice) => Promise<void>;
  onOpenSimulator: () => void;
  onOpenInvite?: () => void;
  onUploadReceiptForEntry: (entry: LedgerEntry) => void;
  onNotify: (msg: string) => void;
}) {
  const [nameFilter, setNameFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const yearsAvailable = useMemo(() => {
    const s = new Set<number>([caixinha.year]);
    ledger.forEach((l) => s.add(l.referenceYear));
    return Array.from(s).sort((a, b) => a - b);
  }, [caixinha.year, ledger]);

  const scopedMembers = useMemo(() => {
    if (!isAdminView) {
      return currentMember ? [currentMember] : [];
    }
    return members.filter((m) =>
      nameFilter.trim() ? m.name.toLowerCase().includes(nameFilter.trim().toLowerCase()) : true
    );
  }, [isAdminView, currentMember, members, nameFilter]);

  const minInterestMap = useMemo(
    () => computeMinInterestOffsetMap(members, ledger, loans, caixinha.rules),
    [members, ledger, loans, caixinha.rules]
  );

  const filteredLedger = useMemo(() => {
    return ledger.filter((e) => {
      if (!isAdminView && currentMember && e.memberId !== currentMember.id) return false;
      if (isAdminView && nameFilter.trim() && !e.memberName.toLowerCase().includes(nameFilter.trim().toLowerCase())) {
        return false;
      }
      if (monthFilter !== 'all' && e.referenceMonth !== Number(monthFilter)) return false;
      if (yearFilter !== 'all' && e.referenceYear !== Number(yearFilter)) return false;
      if (statusFilter !== 'all') {
        const mi = minInterestMap.get(e.id);
        const overdue = isEntryOverdue(e, undefined, mi);
        if (statusFilter === 'overdue' && !overdue) return false;
        if (statusFilter === 'pending' && (e.status !== 'pending' || overdue || mi?.locked)) return false;
        if (statusFilter === 'paid' && e.status !== 'paid') return false;
        if (statusFilter === 'in_review' && e.status !== 'in_review') return false;
        if (statusFilter === 'waived' && e.status !== 'waived') return false;
        if (statusFilter === 'suspended' && mi?.state !== 'suspended_by_loan' && mi?.state !== 'met_by_loans') return false;
      }
      return true;
    });
  }, [ledger, isAdminView, currentMember, nameFilter, monthFilter, yearFilter, statusFilter, minInterestMap]);

  const closing = useMemo(
    () => calculateClosingSummary(members, ledger, loans, raffles, caixinha.rules),
    [members, ledger, loans, raffles, caixinha.rules]
  );

  const memberClosingMap = useMemo(() => {
    const map = new Map<string, (typeof closing.rows)[number]>();
    closing.rows.forEach((r) => map.set(r.memberId, r));
    return map;
  }, [closing]);

  const myClosing = currentMember ? memberClosingMap.get(currentMember.id) : null;

  const hasFilters =
    nameFilter.trim() !== '' || monthFilter !== 'all' || yearFilter !== 'all' || statusFilter !== 'all';

  function clearFilters() {
    setNameFilter('');
    setMonthFilter('all');
    setYearFilter('all');
    setStatusFilter('all');
  }

  // Totais filtrados
  const totals = useMemo(() => {
    const expected = filteredLedger.reduce((s, e) => s + e.expectedAmount, 0);
    const paid = filteredLedger.reduce((s, e) => s + e.paidAmount, 0);
    const open = filteredLedger.reduce((s, e) => {
      if (e.status === 'waived') return s;
      const mi = minInterestMap.get(e.id);
      if (mi?.locked) return s;
      if (mi?.state === 'partial_offset') return s + mi.effectiveRemaining;
      return s + Math.max(0, e.expectedAmount - e.paidAmount);
    }, 0);
    const overdueCount = filteredLedger.filter((e) =>
      isEntryOverdue(e, undefined, minInterestMap.get(e.id))
    ).length;
    const pct = expected > 0 ? Math.min(100, (paid / expected) * 100) : 0;
    return { expected, paid, open, overdueCount, pct };
  }, [filteredLedger, minInterestMap]);

  // Dados para gráfico por meta (% mensalidades e % meta de juros)
  const chartData = useMemo(() => {
    return scopedMembers
      .filter((m) => m.status === 'active' && m.quotas > 0)
      .slice(0, 12)
      .map((m) => {
        const row = memberClosingMap.get(m.id);
        const instPct =
          row && row.installmentsExpected > 0
            ? Math.min(100, Math.round((row.installmentsPaid / row.installmentsExpected) * 100))
            : 0;
        const intPct =
          row && row.minInterestTarget > 0
            ? Math.min(100, Math.round((row.minInterestPaid / row.minInterestTarget) * 100))
            : 0;
        return {
          name: m.name.split(' ')[0].slice(0, 12),
          fullName: m.name,
          Mensalidades: instPct,
          'Meta de juros': intPct,
        };
      });
  }, [scopedMembers, memberClosingMap]);

  const pendingReceiptsCount = receipts.filter((r) => r.status === 'pending').length;
  const dropoutAlerts = closing.rows.filter((r) => r.dropoutAlert);
  const expiredSchedulesCount = schedules.filter((s) =>
    isScheduleExpired(s, undefined, caixinha.rules.dueDay)
  ).length;
  const withdrawRequestsCount = schedules.filter((s) => s.status === 'cancel_requested').length;

  const myGoalItems = useMemo(() => {
    if (!myClosing) return [];
    const instPct =
      myClosing.installmentsExpected > 0
        ? Math.min(100, (myClosing.installmentsPaid / myClosing.installmentsExpected) * 100)
        : 0;
    const intPct =
      myClosing.minInterestTarget > 0
        ? Math.min(100, (myClosing.minInterestPaid / myClosing.minInterestTarget) * 100)
        : 0;
    const rafflesTotal = myClosing.rafflesPaid + myClosing.rafflesOpen;
    const rafPct = rafflesTotal > 0 ? Math.min(100, (myClosing.rafflesPaid / rafflesTotal) * 100) : 0;
    return [
      {
        label: 'Mensalidades',
        paid: myClosing.installmentsPaid,
        target: myClosing.installmentsExpected,
        pct: instPct,
      },
      {
        label: 'Meta mínima de juros',
        paid: myClosing.minInterestPaid,
        target: myClosing.minInterestTarget,
        pct: intPct,
      },
      {
        label: 'Rifas do ciclo',
        paid: myClosing.rafflesPaid,
        target: rafflesTotal,
        pct: rafPct,
      },
    ];
  }, [myClosing]);

  return (
    <div className="space-y-6">
      <NoticeBoardBanner
        caixinha={caixinha}
        canEdit={isAdminView}
        authorName={authorName}
        onSaveNotice={onSaveNotice}
        onNotify={onNotify}
      />

      <OfficialPixBanner
        pix={caixinha.officialPix}
        canEdit={canEditPix}
        onEdit={onEditPix}
        onCopied={onNotify}
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onOpenSimulator}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
        >
          <Calculator className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
          Simulador rápido
        </button>
        {isAdminView && onOpenInvite && (
          <button
            type="button"
            onClick={onOpenInvite}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            Convidar participante (link / QR)
          </button>
        )}
      </div>

      {/* Alertas operacionais para Admin/Master */}
      {isAdminView &&
        (pendingReceiptsCount > 0 ||
          dropoutAlerts.length > 0 ||
          expiredSchedulesCount > 0 ||
          withdrawRequestsCount > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingReceiptsCount > 0 && (
              <button
                onClick={() => onNavigate('receipts')}
                className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 text-left hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-colors cursor-pointer"
              >
                <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                  <span className="font-semibold tabular-nums">{pendingReceiptsCount}</span>{' '}
                  {pendingReceiptsCount === 1
                    ? 'comprovante aguardando conferência'
                    : 'comprovantes aguardando conferência'}
                </div>
                <ArrowUpRight className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              </button>
            )}
            {expiredSchedulesCount > 0 && (
              <button
                onClick={() => (onOpenSchedules ? onOpenSchedules() : onNavigate('loans'))}
                className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 text-left hover:bg-amber-100/70 dark:hover:bg-amber-950/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    <strong className="tabular-nums">{expiredSchedulesCount}</strong>{' '}
                    {expiredSchedulesCount === 1
                      ? 'agendamento expirado aguardando decisão'
                      : 'agendamentos expirados aguardando decisão'}
                  </span>
                </div>
                <ArrowUpRight className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              </button>
            )}
            {withdrawRequestsCount > 0 && (
              <button
                onClick={() => (onOpenSchedules ? onOpenSchedules() : onNavigate('loans'))}
                className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-orange-200 dark:border-orange-900/60 bg-orange-50/70 dark:bg-orange-950/30 text-left hover:bg-orange-50 dark:hover:bg-orange-950/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs sm:text-sm text-orange-900 dark:text-orange-200">
                  <AlertTriangle className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                  <span>
                    <strong className="tabular-nums">{withdrawRequestsCount}</strong>{' '}
                    {withdrawRequestsCount === 1
                      ? 'desistência de agendamento aguardando definição da multa'
                      : 'desistências de agendamento aguardando definição da multa'}
                  </span>
                </div>
                <ArrowUpRight className="w-4 h-4 text-orange-700 dark:text-orange-400 shrink-0" />
              </button>
            )}
            {dropoutAlerts.length > 0 && (
              <button
                onClick={() => onNavigate('members')}
                className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/30 text-left hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs sm:text-sm text-red-900 dark:text-red-200">
                  <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <span>
                    <strong className="tabular-nums">{dropoutAlerts.length}</strong>{' '}
                    {dropoutAlerts.length === 1 ? 'cotista atingiu' : 'cotistas atingiram'} o limite de{' '}
                    {caixinha.rules.dropoutDelayMonths} meses de atraso
                  </span>
              </div>
              <ArrowUpRight className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            </button>
          )}
        </div>
      )}

      {/* Barra de filtros */}
      <div className="flex flex-wrap items-end gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        {isAdminView && (
          <div className="flex-1 min-w-[180px]">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Participante
            </label>
            <input
              type="text"
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
              placeholder="Buscar por nome..."
              className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
        )}
        <div className="min-w-[130px]">
          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Mês</label>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="all">Todos os meses</option>
            {MONTH_NAMES.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-[100px]">
          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Ano</label>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="all">Todos</option>
            {yearsAvailable.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-[140px]">
          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Situação</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
          onClick={clearFilters}
          disabled={!hasFilters}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Limpar filtros
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAdminView ? 'Arrecadado no filtro' : 'Total já pago'}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatBRL(totals.paid)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {formatPercent(totals.pct, 0)} de {formatBRL(totals.expected)}
          </p>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAdminView ? 'Em aberto no filtro' : 'Pendente / Em débito'}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatBRL(totals.open)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {totals.overdueCount === 0
              ? 'Nenhum item atrasado'
              : `${totals.overdueCount} ${totals.overdueCount === 1 ? 'item atrasado' : 'itens atrasados'}`}
          </p>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAdminView ? 'Bolo geral atual' : 'Meta mínima de juros'}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {isAdminView
              ? formatBRL(closing.generalPool)
              : formatBRL(myClosing?.minInterestPaid || 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {isAdminView
              ? `${closing.totalActiveQuotas} cotas ativas`
              : myClosing && myClosing.minInterestMissing <= 0.01 && myClosing.minInterestTarget > 0
                ? 'Meta atingida'
                : `Meta: ${formatBRL(myClosing?.minInterestTarget || 0)}`}
          </p>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAdminView ? 'Previsão por cota (abertura)' : 'Previsão líquida a receber'}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400">
            {isAdminView
              ? formatBRL(closing.basePerQuota)
              : formatBRL(myClosing?.netPayout || 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Abertura em {formatDateBR(caixinha.rules.openingDate)}
          </p>
        </div>
      </div>

      {/* Gráficos por meta */}
      {isAdminView ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Progresso por meta (%)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Comparativo de mensalidades pagas e meta mínima de juros por cotista.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-teal-700 inline-block" />
                  Mensalidades
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
                  Meta de juros
                </span>
              </div>
            </div>

            {chartData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                Cadastre participantes com cotas para visualizar o gráfico de metas.
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: '#64748b' }} />
                    <Tooltip
                      formatter={(val) => `${Number(val)}%`}
                      contentStyle={{
                        backgroundColor: 'rgba(15, 23, 42, 0.94)',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="Mensalidades" fill="#0f766e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Meta de juros" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Resumo do bolo geral
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Composição atual para o rateio.
            </p>
            <div className="mt-4 space-y-3 text-sm flex-1">
              {[
                { label: 'Mensalidades recebidas', value: closing.totalInstallmentsPool },
                { label: 'Juros de empréstimos', value: closing.totalLoanInterestPool },
                { label: 'Meta paga direto', value: closing.totalDirectMinInterestPool },
                { label: 'Rifas líquidas', value: closing.totalRafflesNetPool },
                { label: 'Multas pagas', value: closing.totalPenaltiesPaidPool },
                { label: 'Retenções de desistência', value: closing.totalDropoutRetainedPool },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/80 last:border-0"
                >
                  <span className="text-xs text-slate-600 dark:text-slate-400">{item.label}</span>
                  <span className="font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {formatBRL(item.value)}
                  </span>
                </div>
              ))}
            </div>
            <button
              onClick={() => onNavigate('closing')}
              className="mt-4 w-full px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Ver simulação de fechamento
            </button>
          </div>
        </div>
      ) : (
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Progresso das minhas metas
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-5">
            {currentMember
              ? `${currentMember.quotas} ${currentMember.quotas === 1 ? 'cota ativa' : 'cotas ativas'} · Situação: ${
                  myClosing?.isFullyInOrder ? '100% em dia' : 'Com pendências'
                }`
              : 'Seu e-mail ainda não foi vinculado a uma cota nesta caixinha.'}
          </p>
          <div className="space-y-4">
            {myGoalItems.map((g) => (
              <div key={g.label}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{g.label}</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {formatBRL(g.paid)} / {formatBRL(g.target)} ({formatPercent(g.pct, 0)})
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      g.pct >= 100
                        ? 'bg-emerald-600'
                        : g.label === 'Meta mínima de juros'
                          ? 'bg-amber-500'
                          : 'bg-teal-700'
                    }`}
                    style={{ width: `${Math.min(100, g.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lista de lançamentos do filtro */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isAdminView ? 'Lançamentos recentes' : 'Meus lançamentos'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredLedger.length}{' '}
              {filteredLedger.length === 1 ? 'registro encontrado' : 'registros encontrados'}
            </p>
          </div>
          <button
            onClick={() => onNavigate('ledger')}
            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap cursor-pointer"
          >
            Ver todos
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                {isAdminView && <th className="py-2.5 px-4 font-medium">Participante</th>}
                <th className="py-2.5 px-4 font-medium">Descrição</th>
                <th className="py-2.5 px-4 font-medium">Tipo</th>
                <th className="py-2.5 px-4 font-medium">Vencimento</th>
                <th className="py-2.5 px-4 font-medium text-right">Valor</th>
                <th className="py-2.5 px-4 font-medium">Situação</th>
                {!isAdminView && <th className="py-2.5 px-4 font-medium text-right">Ação</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredLedger.slice(0, 12).map((entry) => {
                const mi = minInterestMap.get(entry.id);
                const overdue = isEntryOverdue(entry, undefined, mi);
                const statusLabel =
                  mi?.state === 'met_by_loans'
                    ? 'Coberta por juros'
                    : mi?.state === 'suspended_by_loan'
                      ? 'Suspensa (empréstimo)'
                      : overdue
                        ? 'Atrasado'
                        : getLedgerStatusLabel(entry.status);
                const statusColor =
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
                              : 'text-slate-600 dark:text-slate-400';

                return (
                  <tr
                    key={entry.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    {isAdminView && (
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {entry.memberName}
                      </td>
                    )}
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">{entry.label}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {getLedgerTypeLabel(entry.type)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDateBR(entry.dueDate)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-right text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {mi?.locked
                        ? formatBRL(0)
                        : mi?.state === 'partial_offset'
                          ? formatBRL(mi.effectiveRemaining)
                          : formatBRL(entry.expectedAmount)}
                    </td>
                    <td className={`py-2.5 px-4 text-xs font-medium whitespace-nowrap ${statusColor}`}>
                      {statusLabel}
                    </td>
                    {!isAdminView && (
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {entry.status !== 'paid' && entry.status !== 'in_review' && entry.status !== 'waived' && !mi?.locked ? (
                          <button
                            onClick={() => onUploadReceiptForEntry(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
                          >
                            <Upload className="w-3 h-3" />
                            Comprovante
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {filteredLedger.length === 0 && (
                <tr>
                  <td
                    colSpan={isAdminView ? 6 : 6}
                    className="py-8 px-4 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    Nenhum lançamento encontrado com os filtros atuais.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
