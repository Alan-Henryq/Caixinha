import {
  CaixinhaRules,
  CutoffApplied,
  LedgerEntry,
  Loan,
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

export function isEntryOverdue(entry: LedgerEntry, referenceDateISO = todayISO()): boolean {
  if (entry.status === 'paid' || entry.status === 'in_review') return false;
  return entry.status === 'overdue' || entry.dueDate < referenceDateISO;
}

export function getMemberLoanLimit(member: Member, rules: CaixinhaRules): number {
  return Math.max(0, member.quotas) * rules.loanLimitPerQuota;
}

export function getMemberActiveLoanTotal(memberId: string, loans: Loan[]): number {
  return loans
    .filter((l) => l.memberId === memberId && l.status === 'active')
    .reduce((acc, l) => acc + l.remainingPrincipal, 0);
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

  // Raffles net pool
  const totalRafflesCollected = raffles.reduce((sum, r) => sum + (r.totalCollected || 0), 0);
  const totalRafflesPrizes = raffles.reduce((sum, r) => sum + (r.totalPrizePool || 0), 0);
  const totalRafflesNetPool = Math.max(0, totalRafflesCollected - totalRafflesPrizes);

  const memberMapRows: MemberClosingRow[] = members.map((member) => {
    const entries = ledger.filter((e) => e.memberId === member.id);
    const memberLoans = loans.filter((l) => l.memberId === member.id);

    const instEntries = entries.filter((e) => e.type === 'installment');
    const installmentsExpected = instEntries.reduce((s, e) => s + e.expectedAmount, 0);
    const installmentsPaid = instEntries.reduce((s, e) => s + e.paidAmount, 0);
    const installmentsOpen = instEntries.reduce(
      (s, e) => s + Math.max(0, e.expectedAmount - e.paidAmount),
      0
    );
    const overdueInstallmentCount = instEntries.filter((e) =>
      isEntryOverdue(e, referenceDateISO)
    ).length;

    const minIntEntries = entries.filter((e) => e.type === 'min_interest');
    const directMinIntPaid = minIntEntries.reduce((s, e) => s + e.paidAmount, 0);

    const loanIntEntries = entries.filter((e) => e.type === 'loan_interest');
    const ledgerLoanIntPaid = loanIntEntries.reduce((s, e) => s + e.paidAmount, 0);
    const loanInterestOpen = loanIntEntries.reduce(
      (s, e) => s + Math.max(0, e.expectedAmount - e.paidAmount),
      0
    );
    const loanInterestPaidFromLoans = memberLoans.reduce(
      (s, l) => s + (l.totalInterestPaid || 0),
      0
    );
    const loanInterestPaid = Math.max(ledgerLoanIntPaid, loanInterestPaidFromLoans);

    const raffleEntries = entries.filter((e) => e.type === 'raffle');
    const rafflesPaid = raffleEntries.reduce((s, e) => s + e.paidAmount, 0);
    const rafflesOpen = raffleEntries.reduce(
      (s, e) => s + Math.max(0, e.expectedAmount - e.paidAmount),
      0
    );

    const penaltyEntries = entries.filter((e) => e.type === 'schedule_penalty');
    const penaltiesPaid = penaltyEntries.reduce((s, e) => s + e.paidAmount, 0);
    const penaltiesOpen = penaltyEntries.reduce(
      (s, e) => s + Math.max(0, e.expectedAmount - e.paidAmount),
      0
    );

    const loanPrincipalOpen = memberLoans
      .filter((l) => l.status === 'active')
      .reduce((s, l) => s + Math.max(0, l.remainingPrincipal), 0);

    const minInterestTarget = member.status === 'active' ? member.quotas * rules.minInterestPerQuota : 0;
    const minInterestPaid = directMinIntPaid + loanInterestPaid;
    const minInterestMissing =
      member.status === 'active' ? Math.max(0, minInterestTarget - minInterestPaid) : 0;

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

/**
 * Redimensiona e comprime imagem de comprovante no cliente (JPEG <= ~400 KB)
 * para armazenamento seguro em documento Firestore dedicado.
 */
export async function compressReceiptImage(file: File): Promise<string> {
  const MAX_DIM = 1100;
  const MAX_CHARS = 420000;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      if (!file.type.startsWith('image/')) {
        if (result.length > MAX_CHARS) {
          reject(new Error('Arquivo muito grande. Envie uma imagem (JPG/PNG) do comprovante.'));
          return;
        }
        resolve(result);
        return;
      }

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
    case 'pending':
      return 'Pendente';
  }
}
