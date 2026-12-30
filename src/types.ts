import { Timestamp } from 'firebase/firestore';

export type PixKeyType = '' | 'cpf' | 'email' | 'phone' | 'random';
export type GlobalRole = 'master' | 'user';
export type CaixinhaStatus = 'active' | 'closed' | 'archived';
export type MemberRole = 'admin' | 'member';
export type MemberStatus = 'active' | 'withdrawn' | 'removed';
export type LedgerType =
  | 'installment'
  | 'min_interest'
  | 'raffle'
  | 'loan_interest'
  | 'loan_principal'
  | 'schedule_penalty'
  | 'adjustment';
export type LedgerStatus = 'pending' | 'in_review' | 'paid' | 'overdue' | 'rejected' | 'waived';
export type PaymentMethod = 'pix' | 'deposit';
export type ReceiptStatus = 'pending' | 'approved' | 'rejected';
export type BorrowerType = 'member' | 'third_party';
export type CutoffApplied = 'normal' | 'shifted_next_month' | 'exception_month';
export type LoanStatus = 'active' | 'settled';
export type LoanSource = 'direct' | 'from_schedule' | 'from_penalty';
export type ScheduleStatus =
  | 'scheduled'
  | 'cancel_requested'
  | 'converted_to_loan'
  | 'cancelled_paid_penalty'
  | 'cancelled_converted_penalty'
  | 'cancelled_by_admin';
export type RaffleKind = 'scheduled' | 'extra';
export type PrizeMode = 'fixed' | 'percent' | 'object';
export type RaffleStatus = 'open' | 'drawn' | 'closed';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  globalRole: GlobalRole;
  pix1Type?: PixKeyType;
  pix1Key?: string;
  pix1Bank?: string;
  pix2Type?: PixKeyType;
  pix2Key?: string;
  pix2Bank?: string;
  disabled?: boolean;
  disabledAt?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Membership {
  id: string;
  email: string;
  caixinhaId: string;
  caixinhaName: string;
  caixinhaYear: number;
  memberId: string;
  role: MemberRole;
  status: MemberStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type JoinRequestStatus = 'pending' | 'approved' | 'rejected';

export interface CaixinhaDirectoryItem {
  id: string;
  name: string;
  year: number;
  status: CaixinhaStatus;
  updatedAt?: Timestamp;
}

export interface JoinRequest {
  id: string;
  uid: string;
  name: string;
  email: string;
  phone?: string;
  caixinhaId: string;
  caixinhaName: string;
  caixinhaYear: number;
  requestedQuotas: number;
  pix1Type?: PixKeyType;
  pix1Key?: string;
  pix1Bank?: string;
  pix2Type?: PixKeyType;
  pix2Key?: string;
  pix2Bank?: string;
  notes?: string;
  status: JoinRequestStatus;
  rejectionReason?: string;
  reviewedByUid?: string;
  reviewedAt?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type ForgiveByTypePermissions = Partial<Record<LedgerType, boolean>>;

export interface AdminPermissions {
  canEditRules: boolean;
  canEditPix: boolean;
  canManageMembers: boolean;
  canManageLoans: boolean;
  canManageRaffles: boolean;
  canApproveReceipts: boolean;
  canCloseCycle: boolean;
  forgiveByType?: ForgiveByTypePermissions;
}

export interface OfficialPix {
  keyType: PixKeyType;
  key: string;
  holderName: string;
  bankName: string;
  agency: string;
  account: string;
  accountType: string;
}

export interface CaixinhaRules {
  installmentCount: number;
  installmentAmount: number;
  dueDay: number;
  startMonth: number;
  lateInterestRate: number;
  loanInterestRate: number;
  loanLimitPerQuota: number;
  loanCutoffDay: number;
  loanCutoffExceptionMonth: number;
  allowThirdPartyLoans: boolean;
  scheduleCancelPenaltyRate: number;
  minInterestPerQuota: number;
  minInterestInstallmentCount: number;
  minInterestDueDates: string[];
  dropoutDelayMonths: number;
  dropoutRefundRate: number;
  adminFeePerQuota: number;
  settlementDate: string;
  openingDate: string;
  raffleMonths: number[];
  raffleAmount: number;
}

export interface CaixinhaNotice {
  text: string;
  updatedAt: string;
  updatedByName: string;
}

export interface Caixinha {
  id: string;
  name: string;
  year: number;
  status: CaixinhaStatus;
  createdBy: string;
  adminUids: string[];
  adminEmails: string[];
  adminPermissions: AdminPermissions;
  rules: CaixinhaRules;
  officialPix: OfficialPix;
  notice?: CaixinhaNotice;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Member {
  id: string;
  name: string;
  email: string;
  linkedUid?: string;
  phone?: string;
  role: MemberRole;
  quotas: number;
  status: MemberStatus;
  joinedAt: string;
  withdrawnAt?: string;
  hasWonRaffle: boolean;
  wonRaffleCount: number;
  pix1Type?: PixKeyType;
  pix1Key?: string;
  pix1Bank?: string;
  pix2Type?: PixKeyType;
  pix2Key?: string;
  pix2Bank?: string;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LedgerEntry {
  id: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
  type: LedgerType;
  referenceMonth: number;
  referenceYear: number;
  quotaIndex?: number;
  label: string;
  dueDate: string;
  expectedAmount: number;
  paidAmount: number;
  paidDate?: string;
  status: LedgerStatus;
  receiptId?: string;
  rejectionReason?: string;
  loanId?: string;
  raffleId?: string;
  notes?: string;
  waivedAmount?: number;
  waivedReason?: string;
  waivedByUid?: string;
  waivedByName?: string;
  waivedAt?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Receipt {
  id: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
  uploadedByUid: string;
  ledgerEntryId: string;
  ledgerLabel: string;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  imageDataUrl: string;
  fileName: string;
  status: ReceiptStatus;
  reviewedByUid?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Loan {
  id: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
  borrowerType: BorrowerType;
  thirdPartyName?: string;
  thirdPartyPhone?: string;
  principalAmount: number;
  remainingPrincipal: number;
  interestRate: number;
  loanDate: string;
  firstInterestDueDate: string;
  cutoffApplied: CutoffApplied;
  totalInterestPaid: number;
  status: LoanStatus;
  source: LoanSource;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LoanSchedule {
  id: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
  borrowerType?: 'member' | 'third_party';
  thirdPartyName?: string;
  thirdPartyPhone?: string;
  amount: number;
  targetDate?: string;
  targetMonth: number;
  targetYear: number;
  estimatedInterest: number;
  penaltyAmount: number;
  status: ScheduleStatus;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface RaffleWinner {
  memberId: string;
  memberName: string;
  prizeAmount: number;
  drawnDate: string;
  paidViaPix: boolean;
  notes?: string;
}

export interface Raffle {
  id: string;
  title: string;
  kind: RaffleKind;
  month: number;
  year: number;
  ticketAmount: number;
  totalCollected: number;
  prizeMode: PrizeMode;
  prizeConfigValue: number;
  totalPrizePool: number;
  netToGeneralPool: number;
  objectDescription?: string;
  winners: RaffleWinner[];
  status: RaffleStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export const DEFAULT_FORGIVE_PERMISSIONS: Record<LedgerType, boolean> = {
  installment: false,
  min_interest: false,
  raffle: false,
  loan_interest: false,
  loan_principal: false,
  schedule_penalty: false,
  adjustment: false,
};

export const DEFAULT_ADMIN_PERMISSIONS: AdminPermissions = {
  canEditRules: true,
  canEditPix: true,
  canManageMembers: true,
  canManageLoans: true,
  canManageRaffles: true,
  canApproveReceipts: true,
  canCloseCycle: true,
  forgiveByType: { ...DEFAULT_FORGIVE_PERMISSIONS },
};

export const EMPTY_OFFICIAL_PIX: OfficialPix = {
  keyType: 'random',
  key: '',
  holderName: '',
  bankName: '',
  agency: '',
  account: '',
  accountType: 'Poupança',
};

export function buildDefaultRules(year: number): CaixinhaRules {
  return {
    installmentCount: 10,
    installmentAmount: 200,
    dueDay: 2,
    startMonth: 1,
    lateInterestRate: 15,
    loanInterestRate: 15,
    loanLimitPerQuota: 2000,
    loanCutoffDay: 25,
    loanCutoffExceptionMonth: 10,
    allowThirdPartyLoans: true,
    scheduleCancelPenaltyRate: 50,
    minInterestPerQuota: 400,
    minInterestInstallmentCount: 2,
    minInterestDueDates: [`${year}-06-02`, `${year}-11-02`],
    dropoutDelayMonths: 2,
    dropoutRefundRate: 50,
    adminFeePerQuota: 30,
    settlementDate: `${year}-11-03`,
    openingDate: `${year}-11-04`,
    raffleMonths: [3, 5, 7, 9],
    raffleAmount: 60,
  };
}

export type AppSection =
  | 'home'
  | 'dashboard'
  | 'members'
  | 'ledger'
  | 'receipts'
  | 'loans'
  | 'raffles'
  | 'closing'
  | 'settings'
  | 'master_admins'
  | 'my_profile'
  | 'pre_register'
  | 'about';
