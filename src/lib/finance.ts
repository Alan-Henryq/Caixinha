import {
  AdminPermissions,
  CaixinhaRules,
  CutoffApplied,
  LedgerEntry,
  LedgerType,
  Loan,
  LoanSchedule,
  Member,
  PixKeyType,
  Raffle,
} from '../types';

export const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export const MONTH_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export const PIX_TYPE_LABELS: Record<PixKeyType, string> = {
  '': 'Não informado',
  cpf: 'CPF / CNPJ',
  email: 'E-mail',
  phone: 'Celular',
  random: 'Chave aleatória',
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function getMemberDocId(email: string): string {
  const norm = normalizeEmail(email);
  if (!norm) {
    return `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
  return `m_${norm.replace(/[^a-z0-9]/g, '_')}`;
}

export function getMembershipDocId(caixinhaId: string, memberId: string): string {
  const raw = `${caixinhaId}_${memberId}`;
  return raw.slice(0, 128);
}

export function generateSafeId(prefix = 'doc'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getCaixinhaCode(caixinhaId?: string): string {
  if (!caixinhaId || caixinhaId === 'unassigned') return '';
  const clean = caixinhaId.trim();
  const parts = clean.split('_').filter(Boolean);
  const raw = parts.length >= 2 ? parts[parts.length - 1] : clean;
  const alnum = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!alnum) return '';
  return `#${alnum.slice(0, 4)}`;
}

export function formatCaixinhaLabel(name: string, year?: number, caixinhaId?: string): string {
  const code = getCaixinhaCode(caixinhaId);
  const yearPart = year ? ` (${year})` : '';
  return `${name}${yearPart}${code ? ` · ${code}` : ''}`;
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatPercent(value: number, digits = 0): string {
  const v = Number.isFinite(value) ? value : 0;
  return `${v.toFixed(digits).replace('.', ',')}%`;
}

export function formatDateBR(iso?: string): string {
  if (!iso) return '—';
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function buildIsoDate(year: number, month: number, day: number): string {
  const clampedDay = Math.min(Math.max(1, day), 28);
  return `${year}-${pad2(month)}-${pad2(clampedDay)}`;
}

function addDaysToIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function addMonthsToYearMonth(
  year: number,
  month: number,
  offset: number
): { year: number; month: number } {
  const total = year * 12 + (month - 1) + offset;
  return {
    year: Math.floor(total / 12),
    month: ((total % 12) + 12) % 12 + 1,
  };
}

export interface CaixinhaPeriodInfo {
  startYear: number;
  startMonth: number;
  endYear: number;
  endMonth: number;
  installmentCount: number;
  label: string;
  shortLabel: string;
  monthSet: Set<number>;
}

export function getCaixinhaPeriod(
  year: number,
  startMonth: number,
  installmentCount: number
): CaixinhaPeriodInfo {
  const safeYear = Number.isFinite(year) && year > 1900 ? Math.floor(year) : new Date().getFullYear();
  const safeStartMonth = Math.min(12, Math.max(1, Math.floor(startMonth || 1)));
  const safeCount = Math.max(1, Math.floor(installmentCount || 1));
  const end = addMonthsToYearMonth(safeYear, safeStartMonth, safeCount - 1);
  const monthSet = new Set<number>();
  for (let i = 0; i < safeCount; i++) {
    monthSet.add(addMonthsToYearMonth(safeYear, safeStartMonth, i).month);
  }
  const startLabel = `${MONTH_NAMES[safeStartMonth - 1]}/${safeYear}`;
  const endLabel = `${MONTH_NAMES[end.month - 1]}/${end.year}`;
  const startShort = `${MONTH_SHORT[safeStartMonth - 1]}/${safeYear}`;
  const endShort = `${MONTH_SHORT[end.month - 1]}/${end.year}`;
  return {
    startYear: safeYear,
    startMonth: safeStartMonth,
    endYear: end.year,
    endMonth: end.month,
    installmentCount: safeCount,
    label: safeCount === 1 ? startLabel : `${startLabel} até ${endLabel}`,
    shortLabel: safeCount === 1 ? startShort : `${startShort} – ${endShort}`,
    monthSet,
  };
}

export function suggestCycleDates(
  year: number,
  rules: Pick<
    CaixinhaRules,
    'startMonth' | 'installmentCount' | 'dueDay' | 'minInterestInstallmentCount'
  >
): {
  loanCutoffExceptionMonth: number;
  settlementDate: string;
  openingDate: string;
  minInterestDueDates: string[];
} {
  const period = getCaixinhaPeriod(year, rules.startMonth, rules.installmentCount);
  const safeDueDay = Math.min(28, Math.max(1, Math.floor(rules.dueDay || 2)));
  const afterEnd = addMonthsToYearMonth(period.endYear, period.endMonth, 1);
  const closingDue = buildIsoDate(afterEnd.year, afterEnd.month, safeDueDay);
  const settlementDate = addDaysToIsoDate(closingDue, 1);
  const openingDate = addDaysToIsoDate(closingDue, 2);

  const count = Math.max(1, Math.min(12, Math.floor(rules.minInterestInstallmentCount || 1)));
  const minInterestDueDates: string[] = [];
  for (let i = 0; i < count; i++) {
    const offset = Math.floor(((i + 1) * period.installmentCount) / count);
    const target = addMonthsToYearMonth(period.startYear, period.startMonth, offset);
    minInterestDueDates.push(buildIsoDate(target.year, target.month, safeDueDay));
  }

  return {
    loanCutoffExceptionMonth: period.endMonth,
    settlementDate,
    openingDate,
    minInterestDueDates,
  };
}

export function getCaixinhaCycleWarnings(
  year: number,
  rules: CaixinhaRules
): {
  period: CaixinhaPeriodInfo;
  firstDueDate: string;
  lastDueDate: string;
  warnings: string[];
} {
  const period = getCaixinhaPeriod(year, rules.startMonth, rules.installmentCount);
  const safeDueDay = Math.min(28, Math.max(1, Math.floor(rules.dueDay || 2)));
  const firstDueDate = buildIsoDate(period.startYear, period.startMonth, safeDueDay);
  const lastDueDate = buildIsoDate(period.endYear, period.endMonth, safeDueDay);
  const afterEnd = addMonthsToYearMonth(period.endYear, period.endMonth, 1);
  const defaultUpperBound = buildIsoDate(afterEnd.year, afterEnd.month, 28);
  const warnings: string[] = [];

  if (rules.settlementDate && rules.settlementDate < lastDueDate) {
    warnings.push(
      `Data de quitação (${formatDateBR(rules.settlementDate)}) é anterior à última mensalidade (${formatDateBR(lastDueDate)}).`
    );
  }

  if (rules.openingDate) {
    if (rules.settlementDate && rules.openingDate < rules.settlementDate) {
      warnings.push(
        `Data de abertura (${formatDateBR(rules.openingDate)}) é anterior à data de quitação (${formatDateBR(rules.settlementDate)}).`
      );
    } else if (rules.openingDate < lastDueDate) {
      warnings.push(
        `Data de abertura (${formatDateBR(rules.openingDate)}) é anterior à última mensalidade (${formatDateBR(lastDueDate)}).`
      );
    }
  }

  if (rules.loanCutoffExceptionMonth > 0 && !period.monthSet.has(rules.loanCutoffExceptionMonth)) {
    warnings.push(
      `Mês de exceção do corte de juros (${MONTH_NAMES[rules.loanCutoffExceptionMonth - 1]}) está fora do período das mensalidades (${period.shortLabel}).`
    );
  }

  if (rules.minInterestPerQuota > 0 && rules.minInterestInstallmentCount > 0) {
    const upperBound =
      rules.settlementDate && rules.settlementDate >= lastDueDate
        ? rules.settlementDate
        : defaultUpperBound;
    for (let i = 0; i < rules.minInterestInstallmentCount; i++) {
      const due = rules.minInterestDueDates[i];
      if (!due) continue;
      if (due < firstDueDate || due > upperBound) {
        warnings.push(
          `Vencimento da meta de juros ${i + 1} (${formatDateBR(due)}) está fora do ciclo (${formatDateBR(firstDueDate)} até ${formatDateBR(upperBound)}).`
        );
      }
    }
  }

  if (rules.raffleAmount > 0 && rules.raffleMonths.length > 0) {
    const outsideRaffles = rules.raffleMonths
      .filter((m) => m >= 1 && m <= 12 && !period.monthSet.has(m))
      .sort((a, b) => a - b);
    if (outsideRaffles.length > 0) {
      const labels = outsideRaffles.map((m) => MONTH_SHORT[m - 1]).join(', ');
      warnings.push(
        `Rifa programada em ${labels} está fora do período das mensalidades (${period.shortLabel}).`
      );
    }
  }

  return { period, firstDueDate, lastDueDate, warnings };
}

/**
 * Cláusula 9ª: Regra de corte para cobrança do 1º juro de empréstimo.
 * Empréstimos até o dia de corte vencem no dia de vencimento do mês seguinte.
 * Empréstimos após o dia de corte são considerados do mês seguinte (pulam 1 vencimento),
 * exceto no mês de exceção configurado (padrão: novembro).
 */
export function calculateFirstInterestDueDate(
  loanDateISO: string,
  rules: Pick<CaixinhaRules, 'loanCutoffDay' | 'loanCutoffExceptionMonth' | 'dueDay'>
): { dueDate: string; cutoffApplied: CutoffApplied; targetMonth: number; targetYear: number } {
  const [yStr, mStr, dStr] = loanDateISO.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = Number(mStr) || 1;
  const day = Number(dStr) || 1;

  let monthsToAdd = 1;
  let cutoffApplied: CutoffApplied = 'normal';

  if (day > rules.loanCutoffDay) {
    if (rules.loanCutoffExceptionMonth > 0 && month === rules.loanCutoffExceptionMonth) {
      monthsToAdd = 1;
      cutoffApplied = 'exception_month';
    } else {
      monthsToAdd = 2;
      cutoffApplied = 'shifted_next_month';
    }
  }

  const totalMonths = year * 12 + (month - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;

  return {
    dueDate: buildIsoDate(targetYear, targetMonth, rules.dueDay),
    cutoffApplied,
    targetMonth,
    targetYear,
  };
}

export interface LoanInterestScheduleItem {
  dueDate: string;
  targetMonth: number;
  targetYear: number;
  cutoffApplied: CutoffApplied;
}

/**
 * Gera todos os vencimentos mensais de juros do empréstimo,
 * iniciando pela regra de corte (dia de corte + mês de exceção)
 * e seguindo mês a mês no dia de vencimento até a data limite de quitação.
 */
export function calculateLoanInterestSchedule(
  loanDateISO: string,
  rules: Pick<CaixinhaRules, 'loanCutoffDay' | 'loanCutoffExceptionMonth' | 'dueDay' | 'settlementDate'>
): LoanInterestScheduleItem[] {
  const first = calculateFirstInterestDueDate(loanDateISO, rules);
  const limitDate = (rules.settlementDate || '').trim();
  if (!limitDate) {
    return [first];
  }
  if (first.dueDate > limitDate) {
    return [];
  }

  const items: LoanInterestScheduleItem[] = [];
  const MAX_INSTALLMENTS = 60;
  let currentYear = first.targetYear;
  let currentMonth = first.targetMonth;

  for (let i = 0; i < MAX_INSTALLMENTS; i++) {
    const dueDate = buildIsoDate(currentYear, currentMonth, rules.dueDay);
    if (dueDate > limitDate) break;
    items.push({
      dueDate,
      targetMonth: currentMonth,
      targetYear: currentYear,
      cutoffApplied: i === 0 ? first.cutoffApplied : 'normal',
    });
    const next = addMonthsToYearMonth(currentYear, currentMonth, 1);
    currentYear = next.year;
    currentMonth = next.month;
  }

  return items;
}

/**
 * Cláusula 2ª: Juros compostos (juros sobre juros) após o vencimento.
 */
export function calculateLateInterest(
  expectedAmount: number,
  dueDateISO: string,
  lateRatePercent: number,
  referenceDateISO = todayISO()
): { monthsLate: number; interest: number; totalDue: number; isLate: boolean } {
  if (!dueDateISO || expectedAmount <= 0 || referenceDateISO <= dueDateISO) {
    return { monthsLate: 0, interest: 0, totalDue: expectedAmount, isLate: false };
  }
  const due = new Date(`${dueDateISO}T00:00:00`);
  const ref = new Date(`${referenceDateISO}T00:00:00`);
  const diffDays = Math.floor((ref.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) {
    return { monthsLate: 0, interest: 0, totalDue: expectedAmount, isLate: false };
  }
  const monthsLate = Math.max(1, Math.ceil(diffDays / 30));
  const totalDue = expectedAmount * Math.pow(1 + lateRatePercent / 100, monthsLate);
  return {
    monthsLate,
    interest: Math.max(0, totalDue - expectedAmount),
    totalDue,
    isLate: true,
  };
}

export function canUserForgiveLedgerType(
  isMaster: boolean,
  perms: AdminPermissions | undefined,
  type: LedgerType
): boolean {
  if (isMaster) return true;
  return Boolean(perms?.forgiveByType?.[type]);
}

export type MinInterestLockState = 'none' | 'suspended_by_loan' | 'met_by_loans' | 'partial_offset';

export interface MinInterestEntryState {
  state: MinInterestLockState;
  locked: boolean;
  coveredByLoans: number;
  effectiveRemaining: number;
  memberLoanInterestPaid: number;
  memberMinInterestTarget: number;
  memberRemainingNeeded: number;
  settlementDate: string;
}

export function computeMinInterestOffsetMap(
  members: Member[],
  ledger: LedgerEntry[],
  loans: Loan[],
  rules: CaixinhaRules,
  referenceDateISO = todayISO()
): Map<string, MinInterestEntryState> {
  const result = new Map<string, MinInterestEntryState>();
  const settlementDate = rules.settlementDate || '';
  const reachedSettlement = Boolean(settlementDate && referenceDateISO >= settlementDate);

  const memberById = new Map<string, Member>();
  for (const m of members) memberById.set(m.id, m);

  // Agrupa lançamentos de meta de juros por participante
  const minEntriesByMember = new Map<string, LedgerEntry[]>();
  const loanIntLedgerByMember = new Map<string, number>();

  for (const e of ledger) {
    if (e.type === 'min_interest') {
      const list = minEntriesByMember.get(e.memberId) || [];
      list.push(e);
      minEntriesByMember.set(e.memberId, list);
    } else if (e.type === 'loan_interest') {
      loanIntLedgerByMember.set(
        e.memberId,
        (loanIntLedgerByMember.get(e.memberId) || 0) + (e.paidAmount || 0)
      );
    }
  }

  for (const [memberId, entries] of minEntriesByMember.entries()) {
    const member = memberById.get(memberId);
    const memberLoans = loans.filter((l) => l.memberId === memberId);
    const hasActiveLoan = memberLoans.some((l) => l.status === 'active');

    const ledgerLoanIntPaid = loanIntLedgerByMember.get(memberId) || 0;
    const loansTotalIntPaid = memberLoans.reduce((s, l) => s + (l.totalInterestPaid || 0), 0);
    const memberLoanInterestPaid = Math.max(ledgerLoanIntPaid, loansTotalIntPaid);

    const directMinIntPaid = entries.reduce((s, e) => s + (e.paidAmount || 0), 0);
    const minIntWaived = entries.reduce(
      (s, e) =>
        s +
        (e.status === 'waived'
          ? (e.waivedAmount ?? Math.max(0, e.expectedAmount - e.paidAmount))
          : 0),
      0
    );
    const expectedSum = entries.reduce((s, e) => s + (e.expectedAmount || 0), 0);
    const memberMinInterestTarget =
      member && member.status === 'active'
        ? Math.max(member.quotas * rules.minInterestPerQuota, 0) || expectedSum
        : expectedSum;

    const memberRemainingNeeded = Math.max(
      0,
      Number((memberMinInterestTarget - directMinIntPaid - memberLoanInterestPaid - minIntWaived).toFixed(2))
    );

    // Ordena por vencimento (mais antigo primeiro) para abater juros pagos de forma previsível
    const sorted = [...entries].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    let loanPoolToAllocate = memberLoanInterestPaid;

    for (const entry of sorted) {
      if (entry.status === 'paid' || entry.status === 'waived') {
        result.set(entry.id, {
          state: 'none',
          locked: false,
          coveredByLoans: 0,
          effectiveRemaining: 0,
          memberLoanInterestPaid,
          memberMinInterestTarget,
          memberRemainingNeeded,
          settlementDate,
        });
        continue;
      }

      const rawOpen = Math.max(0, Number((entry.expectedAmount - entry.paidAmount).toFixed(2)));
      const covered = Math.min(rawOpen, Math.max(0, Number(loanPoolToAllocate.toFixed(2))));
      loanPoolToAllocate = Math.max(0, Number((loanPoolToAllocate - covered).toFixed(2)));
      const remaining = Math.max(0, Number((rawOpen - covered).toFixed(2)));

      if (memberRemainingNeeded <= 0.01 && memberLoanInterestPaid > 0) {
        result.set(entry.id, {
          state: 'met_by_loans',
          locked: true,
          coveredByLoans: rawOpen,
          effectiveRemaining: 0,
          memberLoanInterestPaid,
          memberMinInterestTarget,
          memberRemainingNeeded: 0,
          settlementDate,
        });
        continue;
      }

      if (remaining <= 0.01 && covered > 0) {
        result.set(entry.id, {
          state: 'met_by_loans',
          locked: true,
          coveredByLoans: covered,
          effectiveRemaining: 0,
          memberLoanInterestPaid,
          memberMinInterestTarget,
          memberRemainingNeeded,
          settlementDate,
        });
        continue;
      }

      if (hasActiveLoan && !reachedSettlement) {
        result.set(entry.id, {
          state: 'suspended_by_loan',
          locked: true,
          coveredByLoans: covered,
          effectiveRemaining: 0,
          memberLoanInterestPaid,
          memberMinInterestTarget,
          memberRemainingNeeded,
          settlementDate,
        });
        continue;
      }

      if (covered > 0.01) {
        result.set(entry.id, {
          state: 'partial_offset',
          locked: false,
          coveredByLoans: covered,
          effectiveRemaining: remaining,
          memberLoanInterestPaid,
          memberMinInterestTarget,
          memberRemainingNeeded,
          settlementDate,
        });
        continue;
      }

      result.set(entry.id, {
        state: 'none',
        locked: false,
        coveredByLoans: 0,
        effectiveRemaining: rawOpen,
        memberLoanInterestPaid,
        memberMinInterestTarget,
        memberRemainingNeeded,
        settlementDate,
      });
    }
  }

  return result;
}

export function isEntryOverdue(
  entry: LedgerEntry,
  referenceDateISO = todayISO(),
  minInterestState?: MinInterestEntryState
): boolean {
  if (entry.status === 'paid' || entry.status === 'in_review' || entry.status === 'waived') return false;
  if (minInterestState?.locked) return false;
  return entry.status === 'overdue' || entry.dueDate < referenceDateISO;
}

export function getScheduleTargetDate(
  schedule: Pick<LoanSchedule, 'targetDate' | 'targetYear' | 'targetMonth'>,
  fallbackDueDay = 2
): string {
  if (schedule.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(schedule.targetDate)) {
    return schedule.targetDate;
  }
  return buildIsoDate(schedule.targetYear, schedule.targetMonth, fallbackDueDay);
}

export function isScheduleExpired(
  schedule: Pick<LoanSchedule, 'status' | 'targetDate' | 'targetYear' | 'targetMonth'>,
  referenceDateISO = todayISO(),
  fallbackDueDay = 2
): boolean {
  if (schedule.status !== 'scheduled') return false;
  return getScheduleTargetDate(schedule, fallbackDueDay) < referenceDateISO;
}

export function getMemberLoanLimit(member: Member, rules: CaixinhaRules): number {
  return Math.max(0, member.quotas) * rules.loanLimitPerQuota;
}

export function getMemberActiveLoanTotal(memberId: string, loans: Loan[]): number {
  return loans
    .filter((l) => l.memberId === memberId && l.status === 'active')
    .reduce((acc, l) => acc + l.remainingPrincipal, 0);
}

export function getMemberScheduledPendingTotal(memberId: string, schedules: LoanSchedule[]): number {
  return schedules
    .filter((s) => s.memberId === memberId && s.status === 'scheduled')
    .reduce((acc, s) => acc + s.amount, 0);
}

export interface MemberClosingRow {
  memberId: string;
  memberName: string;
  email: string;
  role: Member['role'];
  status: Member['status'];
  quotas: number;
  installmentsExpected: number;
  installmentsPaid: number;
  installmentsOpen: number;
  overdueInstallmentCount: number;
  dropoutAlert: boolean;
  minInterestTarget: number;
  minInterestPaid: number;
  minInterestMissing: number;
  rafflesPaid: number;
  rafflesOpen: number;
  loanPrincipalOpen: number;
  loanInterestPaid: number;
  loanInterestOpen: number;
  penaltiesOpen: number;
  penaltiesPaid: number;
  totalWaived: number;
  isFullyInOrder: boolean;
  baseShare: number;
  extraShare: number;
  adminFee: number;
  dropoutRefund: number;
  dropoutRetained: number;
  netPayout: number;
  pix1Key?: string;
  pix1Type?: PixKeyType;
}

export interface ClosingSummary {
  totalActiveQuotas: number;
  eligibleExtraQuotas: number;
  totalInstallmentsPool: number;
  totalLoanInterestPool: number;
  totalDirectMinInterestPool: number;
  totalRafflesCollected: number;
  totalRafflesPrizes: number;
  totalRafflesNetPool: number;
  totalPenaltiesPaidPool: number;
  totalDropoutRetainedPool: number;
  totalDropoutRefunds: number;
  totalWaived: number;
  generalPool: number;
  basePerQuota: number;
  totalMinInterestMissing: number;
  extraPerEligibleQuota: number;
  totalAdminFeePool: number;
  adminCount: number;
  feePerAdmin: number;
  rows: MemberClosingRow[];
}

export function calculateClosingSummary(
  members: Member[],
  ledger: LedgerEntry[],
  loans: Loan[],
  raffles: Raffle[],
  rules: CaixinhaRules,
  referenceDateISO = todayISO()
): ClosingSummary {
  const activeMembers = members.filter((m) => m.status === 'active');
  const totalActiveQuotas = activeMembers.reduce((sum, m) => sum + m.quotas, 0);

  let totalInstallmentsPool = 0;
  let totalLoanInterestPool = 0;
  let totalDirectMinInterestPool = 0;
  let totalPenaltiesPaidPool = 0;
  let totalDropoutRetainedPool = 0;
  let totalDropoutRefunds = 0;
  let totalWaived = 0;

  const effectiveOpen = (e: LedgerEntry) =>
    e.status === 'waived' ? 0 : Math.max(0, e.expectedAmount - e.paidAmount);
  const waivedAmountOf = (e: LedgerEntry) =>
    e.status === 'waived' ? (e.waivedAmount ?? Math.max(0, e.expectedAmount - e.paidAmount)) : 0;

  // Raffles net pool
  const totalRafflesCollected = raffles.reduce((sum, r) => sum + (r.totalCollected || 0), 0);
  const totalRafflesPrizes = raffles.reduce((sum, r) => sum + (r.totalPrizePool || 0), 0);
  const totalRafflesNetPool = Math.max(0, totalRafflesCollected - totalRafflesPrizes);

  const memberMapRows: MemberClosingRow[] = members.map((member) => {
    const entries = ledger.filter((e) => e.memberId === member.id);
    const memberLoans = loans.filter((l) => l.memberId === member.id);
    const memberTotalWaived = entries.reduce((s, e) => s + waivedAmountOf(e), 0);
    totalWaived += memberTotalWaived;

    const instEntries = entries.filter((e) => e.type === 'installment');
    const installmentsExpected = instEntries.reduce((s, e) => s + e.expectedAmount, 0);
    const installmentsPaid = instEntries.reduce((s, e) => s + e.paidAmount, 0);
    const installmentsOpen = instEntries.reduce((s, e) => s + effectiveOpen(e), 0);
    const overdueInstallmentCount = instEntries.filter((e) =>
      isEntryOverdue(e, referenceDateISO)
    ).length;

    const minIntEntries = entries.filter((e) => e.type === 'min_interest');
    const directMinIntPaid = minIntEntries.reduce((s, e) => s + e.paidAmount, 0);
    const minInterestWaived = minIntEntries.reduce((s, e) => s + waivedAmountOf(e), 0);

    const loanIntEntries = entries.filter((e) => e.type === 'loan_interest');
    const ledgerLoanIntPaid = loanIntEntries.reduce((s, e) => s + e.paidAmount, 0);
    const loanInterestOpen = loanIntEntries.reduce((s, e) => s + effectiveOpen(e), 0);
    const loanInterestPaidFromLoans = memberLoans.reduce(
      (s, l) => s + (l.totalInterestPaid || 0),
      0
    );
    const loanInterestPaid = Math.max(ledgerLoanIntPaid, loanInterestPaidFromLoans);

    const raffleEntries = entries.filter((e) => e.type === 'raffle');
    const rafflesPaid = raffleEntries.reduce((s, e) => s + e.paidAmount, 0);
    const rafflesOpen = raffleEntries.reduce((s, e) => s + effectiveOpen(e), 0);

    const penaltyEntries = entries.filter((e) => e.type === 'schedule_penalty');
    const penaltiesPaid = penaltyEntries.reduce((s, e) => s + e.paidAmount, 0);
    const penaltiesOpen = penaltyEntries.reduce((s, e) => s + effectiveOpen(e), 0);

    const loanPrincipalOpen = memberLoans
      .filter((l) => l.status === 'active')
      .reduce((s, l) => s + Math.max(0, l.remainingPrincipal), 0);

    const minInterestTarget = member.status === 'active' ? member.quotas * rules.minInterestPerQuota : 0;
    const minInterestPaid = directMinIntPaid + loanInterestPaid;
    const minInterestMissing =
      member.status === 'active'
        ? Math.max(0, minInterestTarget - minInterestPaid - minInterestWaived)
        : 0;

    if (member.status === 'active') {
      totalInstallmentsPool += installmentsPaid;
      totalLoanInterestPool += loanInterestPaid;
      totalDirectMinInterestPool += directMinIntPaid;
      totalPenaltiesPaidPool += penaltiesPaid;
    }

    let dropoutRefund = 0;
    let dropoutRetained = 0;
    if (member.status === 'withdrawn' || member.status === 'removed') {
      const deposited = installmentsPaid;
      dropoutRefund = deposited * (rules.dropoutRefundRate / 100);
      dropoutRetained = Math.max(0, deposited - dropoutRefund) + directMinIntPaid + loanInterestPaid + penaltiesPaid;
      totalDropoutRefunds += dropoutRefund;
      totalDropoutRetainedPool += dropoutRetained;
    }

    const hasOverdueOrDebt =
      installmentsOpen > 0.01 ||
      rafflesOpen > 0.01 ||
      penaltiesOpen > 0.01 ||
      loanInterestOpen > 0.01 ||
      loanPrincipalOpen > 0.01 ||
      minInterestMissing > 0.01;

    const isFullyInOrder = member.status === 'active' && member.quotas > 0 && !hasOverdueOrDebt;

    return {
      memberId: member.id,
      memberName: member.name,
      email: member.email,
      role: member.role,
      status: member.status,
      quotas: member.quotas,
      installmentsExpected,
      installmentsPaid,
      installmentsOpen,
      overdueInstallmentCount,
      dropoutAlert: member.status === 'active' && overdueInstallmentCount >= rules.dropoutDelayMonths,
      minInterestTarget,
      minInterestPaid,
      minInterestMissing,
      rafflesPaid,
      rafflesOpen,
      loanPrincipalOpen,
      loanInterestPaid,
      loanInterestOpen,
      penaltiesOpen,
      penaltiesPaid,
      totalWaived: memberTotalWaived,
      isFullyInOrder,
      baseShare: 0,
      extraShare: 0,
      adminFee: member.status === 'active' ? member.quotas * rules.adminFeePerQuota : 0,
      dropoutRefund,
      dropoutRetained,
      netPayout: 0,
      pix1Key: member.pix1Key,
      pix1Type: member.pix1Type,
    };
  });

  // Se houver pagamentos de rifa no ledger além do totalCollected das rifas, considerar o maior
  const ledgerRafflesPaid = memberMapRows.reduce((s, r) => s + r.rafflesPaid, 0);
  const effectiveRafflesCollected = Math.max(totalRafflesCollected, ledgerRafflesPaid);
  const effectiveRafflesNetPool = Math.max(0, effectiveRafflesCollected - totalRafflesPrizes);

  const generalPool =
    totalInstallmentsPool +
    totalLoanInterestPool +
    totalDirectMinInterestPool +
    effectiveRafflesNetPool +
    totalPenaltiesPaidPool +
    totalDropoutRetainedPool;

  const basePerQuota = totalActiveQuotas > 0 ? generalPool / totalActiveQuotas : 0;

  const totalMinInterestMissing = memberMapRows
    .filter((r) => r.status === 'active')
    .reduce((s, r) => s + r.minInterestMissing, 0);

  const eligibleExtraQuotas = memberMapRows
    .filter((r) => r.isFullyInOrder)
    .reduce((s, r) => s + r.quotas, 0);

  const extraPerEligibleQuota =
    eligibleExtraQuotas > 0 ? totalMinInterestMissing / eligibleExtraQuotas : 0;

  const finalRows = memberMapRows.map((row) => {
    if (row.status !== 'active') {
      return {
        ...row,
        netPayout: Math.max(0, row.dropoutRefund - row.loanPrincipalOpen - row.loanInterestOpen),
      };
    }
    const baseShare = row.quotas * basePerQuota;
    const extraShare = row.isFullyInOrder ? row.quotas * extraPerEligibleQuota : 0;
    const totalDeductions =
      row.minInterestMissing +
      row.rafflesOpen +
      row.loanPrincipalOpen +
      row.loanInterestOpen +
      row.penaltiesOpen +
      row.adminFee;
    const netPayout = baseShare + extraShare - totalDeductions;
    return {
      ...row,
      baseShare,
      extraShare,
      netPayout,
    };
  });

  const totalAdminFeePool = finalRows
    .filter((r) => r.status === 'active')
    .reduce((s, r) => s + r.adminFee, 0);
  const adminCount = members.filter((m) => m.role === 'admin' && m.status === 'active').length;
  const feePerAdmin = adminCount > 0 ? totalAdminFeePool / adminCount : totalAdminFeePool;

  return {
    totalActiveQuotas,
    eligibleExtraQuotas,
    totalInstallmentsPool,
    totalLoanInterestPool,
    totalDirectMinInterestPool,
    totalRafflesCollected: effectiveRafflesCollected,
    totalRafflesPrizes,
    totalRafflesNetPool: effectiveRafflesNetPool,
    totalPenaltiesPaidPool,
    totalDropoutRetainedPool,
    totalDropoutRefunds,
    totalWaived,
    generalPool,
    basePerQuota,
    totalMinInterestMissing,
    extraPerEligibleQuota,
    totalAdminFeePool,
    adminCount,
    feePerAdmin,
    rows: finalRows,
  };
}

const RECEIPT_MAX_DATA_URL_CHARS = 420000;
const RECEIPT_PDF_PREFIX = 'data:application/pdf;base64,';

export function isReceiptPdfDataUrl(dataUrl?: string): boolean {
  return Boolean(dataUrl && dataUrl.startsWith(RECEIPT_PDF_PREFIX));
}

export function isReceiptImageDataUrl(dataUrl?: string): boolean {
  return Boolean(dataUrl && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(dataUrl));
}

export function getReceiptDataUrlSizeKB(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1);
  const bytes = Math.floor((base64.length * 3) / 4);
  return Math.max(1, Math.round(bytes / 1024));
}

export function sanitizeDownloadFileName(name: string, fallback = 'comprovante.pdf'): string {
  const clean = (name || '').replace(/[^\w.\-()\s]/g, '_').replace(/\.+/g, '.').trim();
  if (!clean) return fallback;
  return clean.slice(0, 100);
}

export function dataUrlToBlobUrl(dataUrl: string): string | null {
  try {
    let mimeType = '';
    if (isReceiptPdfDataUrl(dataUrl)) {
      mimeType = 'application/pdf';
    } else if (isReceiptImageDataUrl(dataUrl)) {
      const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,/i);
      mimeType = match ? match[1].toLowerCase() : 'image/jpeg';
    } else {
      return null;
    }

    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const base64 = dataUrl.slice(commaIdx + 1);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

async function hasPdfMagicHeader(file: File): Promise<boolean> {
  try {
    const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    // Assinatura ASCII "%PDF-" (0x25 0x50 0x44 0x46 0x2D)
    return (
      header.length === 5 &&
      header[0] === 0x25 &&
      header[1] === 0x50 &&
      header[2] === 0x44 &&
      header[3] === 0x46 &&
      header[4] === 0x2d
    );
  } catch {
    return false;
  }
}

/**
 * Redimensiona e comprime imagem de comprovante no cliente (JPEG <= ~400 KB)
 * ou valida PDF (assinatura %PDF-, <= ~300 KB) para armazenamento seguro no Firestore.
 */
export async function compressReceiptImage(file: File): Promise<string> {
  const MAX_DIM = 1100;
  const MAX_CHARS = RECEIPT_MAX_DATA_URL_CHARS;

  const isPdf =
    file.type === 'application/pdf' ||
    /\.pdf$/i.test(file.name || '');

  if (isPdf) {
    if (file.size <= 0) {
      throw new Error('O arquivo PDF selecionado está vazio.');
    }
    // Checagem rápida de tamanho antes de ler bytes/base64 (~300 KB brutos)
    const maxRawBytes = Math.floor((MAX_CHARS - RECEIPT_PDF_PREFIX.length) * 0.75);
    if (file.size > maxRawBytes) {
      const sizeKB = Math.round(file.size / 1024);
      throw new Error(
        `O PDF selecionado tem ${sizeKB} KB e ultrapassa o limite de 300 KB. Envie um PDF mais leve ou uma foto/print (JPG/PNG) do comprovante.`
      );
    }
    const validHeader = await hasPdfMagicHeader(file);
    if (!validHeader) {
      throw new Error('Arquivo PDF inválido ou corrompido. Envie um PDF válido ou uma imagem (JPG/PNG).');
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Não foi possível ler o arquivo PDF.'));
      reader.onload = () => {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        if (commaIdx === -1) {
          reject(new Error('Não foi possível processar o arquivo PDF.'));
          return;
        }
        const normalized = `${RECEIPT_PDF_PREFIX}${result.slice(commaIdx + 1)}`;
        if (normalized.length > MAX_CHARS) {
          reject(
            new Error(
              'O PDF ultrapassa o limite de 300 KB. Envie um PDF mais leve ou uma foto/print (JPG/PNG) do comprovante.'
            )
          );
          return;
        }
        resolve(normalized);
      };
      reader.readAsDataURL(file);
    });
  }

  const isImage =
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name || '');

  if (!isImage) {
    throw new Error('Formato não suportado. Envie uma imagem (JPG/PNG) ou um comprovante em PDF.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    reader.onload = () => {
      const result = String(reader.result || '');

      const img = new Image();
      img.onerror = () => reject(new Error('Imagem inválida ou corrompida.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width > height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Erro ao processar imagem.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > MAX_CHARS && quality > 0.3) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > MAX_CHARS) {
          reject(new Error('Mesmo após compressão a imagem ficou muito grande. Tire uma foto mais leve.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
}

export function getLedgerTypeLabel(type: LedgerEntry['type']): string {
  switch (type) {
    case 'installment':
      return 'Mensalidade';
    case 'min_interest':
      return 'Meta de juros';
    case 'raffle':
      return 'Rifa';
    case 'loan_interest':
      return 'Juros empréstimo';
    case 'loan_principal':
      return 'Amortização';
    case 'schedule_penalty':
      return 'Multa agendamento';
    case 'adjustment':
      return 'Ajuste';
  }
}

export function getLedgerStatusLabel(status: LedgerEntry['status']): string {
  switch (status) {
    case 'paid':
      return 'Pago';
    case 'in_review':
      return 'Em conferência';
    case 'overdue':
      return 'Atrasado';
    case 'rejected':
      return 'Recusado';
    case 'waived':
      return 'Perdoado';
    case 'pending':
      return 'Pendente';
  }
}
