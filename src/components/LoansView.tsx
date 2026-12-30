import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Calculator, CalendarClock, Plus, RefreshCw, Upload } from 'lucide-react';
import { Caixinha, LedgerEntry, Loan, LoanSchedule, Member, PaymentMethod } from '../types';
import {
  calculateFirstInterestDueDate,
  calculateLoanInterestSchedule,
  compressReceiptImage,
  formatBRL,
  formatDateBR,
  getMemberActiveLoanTotal,
  getMemberLoanLimit,
  getMemberScheduledPendingTotal,
  getScheduleTargetDate,
  isScheduleExpired,
  MONTH_NAMES,
  todayISO,
} from '../lib/finance';
import { Modal } from './Modal';
import { DecimalInput } from './IntInput';
import { ReceiptPreviewFrame } from './LedgerAndReceiptsView';
import {
  formatPersonName,
  formatPhoneBR,
  normalizePersonName,
  validatePhoneField,
} from '../lib/formatters';

export function LoansView({
  caixinha,
  isAdminView,
  canManageLoans,
  currentMember,
  members,
  ledger,
  loans,
  schedules,
  initialTab = 'loans',
  onTabChange,
  onCreateLoan,
  onSubmitAmortization,
  onSyncMissingInterest,
  onCreateSchedule,
  onRequestWithdrawSchedule,
  onReschedule,
  onCancelExpiredSchedule,
  onCancelSchedule,
  onConvertSchedule,
  onOpenSimulator,
  onNotify,
}: {
  caixinha: Caixinha;
  isAdminView: boolean;
  canManageLoans: boolean;
  currentMember: Member | null;
  members: Member[];
  ledger: LedgerEntry[];
  loans: Loan[];
  schedules: LoanSchedule[];
  initialTab?: 'loans' | 'schedules';
  onTabChange?: (tab: 'loans' | 'schedules') => void;
  onCreateLoan: (
    member: Member,
    input: {
      borrowerType: 'member' | 'third_party';
      thirdPartyName?: string;
      thirdPartyPhone?: string;
      principalAmount: number;
      loanDate: string;
      notes?: string;
    }
  ) => Promise<void>;
  onSubmitAmortization: (
    loan: Loan,
    input: {
      amount: number;
      paymentDate: string;
      paymentMethod: PaymentMethod;
      imageDataUrl?: string;
      fileName?: string;
      notes?: string;
      approveImmediately: boolean;
    }
  ) => Promise<void>;
  onSyncMissingInterest?: () => Promise<void>;
  onCreateSchedule: (
    member: Member,
    input: {
      borrowerType?: 'member' | 'third_party';
      thirdPartyName?: string;
      thirdPartyPhone?: string;
      amount: number;
      targetDate: string;
      notes?: string;
    }
  ) => Promise<void>;
  onRequestWithdrawSchedule: (schedule: LoanSchedule) => Promise<void>;
  onReschedule: (schedule: LoanSchedule, newTargetDate: string) => Promise<void>;
  onCancelExpiredSchedule: (schedule: LoanSchedule) => Promise<void>;
  onCancelSchedule: (schedule: LoanSchedule, member: Member, convertToLoan: boolean) => Promise<void>;
  onConvertSchedule: (schedule: LoanSchedule, member: Member, loanDate: string) => Promise<void>;
  onOpenSimulator?: () => void;
  onNotify?: (message: string, type?: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<'loans' | 'schedules'>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [loanModal, setLoanModal] = useState(false);
  const [scheduleModal, setScheduleModal] = useState(false);
  const [settleTarget, setSettleTarget] = useState<Loan | null>(null);
  const [settleAmount, setSettleAmount] = useState(0);
  const [settleDate, setSettleDate] = useState(todayISO());
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('pix');
  const [settleNotes, setSettleNotes] = useState('');
  const [settleImageDataUrl, setSettleImageDataUrl] = useState('');
  const [settleFileName, setSettleFileName] = useState('');
  const [settleFileLoading, setSettleFileLoading] = useState(false);
  const [settleFileError, setSettleFileError] = useState('');
  const [settleFormError, setSettleFormError] = useState('');
  const [settleApproveNow, setSettleApproveNow] = useState(true);
  const [settleSaving, setSettleSaving] = useState(false);
  const settleFileInputRef = useRef<HTMLInputElement>(null);
  const settleFileErrorRef = useRef<HTMLDivElement>(null);
  const [cancelTarget, setCancelTarget] = useState<LoanSchedule | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<LoanSchedule | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<LoanSchedule | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(todayISO());
  const [cancelExpiredTarget, setCancelExpiredTarget] = useState<LoanSchedule | null>(null);
  const [convertTarget, setConvertTarget] = useState<LoanSchedule | null>(null);
  const [convertDate, setConvertDate] = useState(todayISO());
  const [schSaving, setSchSaving] = useState(false);

  // Loan form
  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active' && m.quotas > 0),
    [members]
  );
  const [memberId, setMemberId] = useState('');
  const [borrowerType, setBorrowerType] = useState<'member' | 'third_party'>('member');
  const [thirdPartyName, setThirdPartyName] = useState('');
  const [thirdPartyPhone, setThirdPartyPhone] = useState('');
  const [amount, setAmount] = useState(500);
  const [loanDate, setLoanDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [loanError, setLoanError] = useState('');

  // Schedule form
  const [schMemberId, setSchMemberId] = useState('');
  const [schBorrowerType, setSchBorrowerType] = useState<'member' | 'third_party'>('member');
  const [schThirdPartyName, setSchThirdPartyName] = useState('');
  const [schThirdPartyPhone, setSchThirdPartyPhone] = useState('');
  const [schAmount, setSchAmount] = useState(500);
  const [schDate, setSchDate] = useState(todayISO());
  const [schNotes, setSchNotes] = useState('');
  const [schError, setSchError] = useState('');

  const today = todayISO();
  const schMaxDate =
    caixinha.rules.settlementDate && caixinha.rules.settlementDate >= today
      ? caixinha.rules.settlementDate
      : undefined;

  const selectedMember = activeMembers.find((m) => m.id === memberId) || activeMembers[0];
  const selectedLimit = selectedMember ? getMemberLoanLimit(selectedMember, caixinha.rules) : 0;
  const selectedUsed = selectedMember ? getMemberActiveLoanTotal(selectedMember.id, loans) : 0;
  const selectedScheduledUsed = selectedMember
    ? getMemberScheduledPendingTotal(selectedMember.id, schedules)
    : 0;
  const selectedAvailable = Math.max(0, selectedLimit - selectedUsed);
  const loanExceedsLimit = amount > selectedAvailable + 0.01;

  const schTargetMember = isAdminView
    ? activeMembers.find((x) => x.id === schMemberId) || activeMembers[0]
    : currentMember;
  const schLimit = schTargetMember ? getMemberLoanLimit(schTargetMember, caixinha.rules) : 0;
  const schActiveUsed = schTargetMember ? getMemberActiveLoanTotal(schTargetMember.id, loans) : 0;
  const schPendingUsed = schTargetMember
    ? getMemberScheduledPendingTotal(schTargetMember.id, schedules)
    : 0;
  const schAvailable = Math.max(0, schLimit - schActiveUsed - schPendingUsed);
  const schExceedsLimit = schAmount > schAvailable + 0.01;

  const cutoffPreview = useMemo(
    () => calculateFirstInterestDueDate(loanDate, caixinha.rules),
    [loanDate, caixinha.rules]
  );

  const schedulePreview = useMemo(
    () => calculateLoanInterestSchedule(loanDate, caixinha.rules),
    [loanDate, caixinha.rules]
  );

  const convertCutoffPreview = useMemo(
    () => calculateFirstInterestDueDate(convertDate, caixinha.rules),
    [convertDate, caixinha.rules]
  );

  const convertSchedulePreview = useMemo(
    () => calculateLoanInterestSchedule(convertDate, caixinha.rules),
    [convertDate, caixinha.rules]
  );

  const loanInterestStats = useMemo(() => {
    const byLoan = new Map<string, { total: number; paid: number; keys: Set<string> }>();
    const pendingAmortByLoan = new Map<string, { count: number; totalAmount: number }>();
    for (const e of ledger) {
      if (!e.loanId) continue;
      if (e.type === 'loan_principal' && e.status === 'in_review') {
        const cur = pendingAmortByLoan.get(e.loanId) || { count: 0, totalAmount: 0 };
        cur.count += 1;
        cur.totalAmount += e.expectedAmount || 0;
        pendingAmortByLoan.set(e.loanId, cur);
        continue;
      }
      if (e.type !== 'loan_interest') continue;
      const current = byLoan.get(e.loanId) || { total: 0, paid: 0, keys: new Set<string>() };
      current.total += 1;
      if (e.status === 'paid' || e.status === 'waived') current.paid += 1;
      current.keys.add(`${e.referenceYear}-${e.referenceMonth}`);
      byLoan.set(e.loanId, current);
    }

    let missingCount = 0;
    for (const loan of loans) {
      if (loan.status !== 'active' || loan.remainingPrincipal <= 0.01) continue;
      const rate = Number.isFinite(loan.interestRate)
        ? loan.interestRate
        : caixinha.rules.loanInterestRate;
      if (rate <= 0) continue;
      const expectedSchedule = calculateLoanInterestSchedule(loan.loanDate, caixinha.rules);
      const keys = byLoan.get(loan.id)?.keys;
      for (const item of expectedSchedule) {
        if (!keys?.has(`${item.targetYear}-${item.targetMonth}`)) {
          missingCount += 1;
        }
      }
    }
    return { byLoan, pendingAmortByLoan, missingCount };
  }, [ledger, loans, caixinha.rules]);

  const canActAsAdminOnLoans = isAdminView && canManageLoans;
  const showLoanActionColumn = canActAsAdminOnLoans || (!isAdminView && Boolean(currentMember));
  const showScheduleActionColumn = canActAsAdminOnLoans || (!isAdminView && Boolean(currentMember));
  const scheduleStats = useMemo(() => {
    let expired = 0;
    let withdrawRequested = 0;
    for (const sch of schedules) {
      if (isScheduleExpired(sch, today, caixinha.rules.dueDay)) expired += 1;
      if (sch.status === 'cancel_requested') withdrawRequested += 1;
    }
    return { expired, withdrawRequested, totalAlerts: expired + withdrawRequested };
  }, [schedules, today, caixinha.rules.dueDay]);

  const handleSelectTab = (next: 'loans' | 'schedules') => {
    setTab(next);
    onTabChange?.(next);
  };

  function openAmortizeModal(loan: Loan) {
    setSettleTarget(loan);
    setSettleAmount(Number(loan.remainingPrincipal.toFixed(2)));
    setSettleDate(todayISO());
    setSettleMethod('pix');
    setSettleNotes('');
    setSettleImageDataUrl('');
    setSettleFileName('');
    setSettleFileError('');
    setSettleFormError('');
    setSettleApproveNow(canActAsAdminOnLoans);
    setSettleSaving(false);
    setSettleFileLoading(false);
  }

  async function handleSettleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    setSettleFileError('');
    setSettleFormError('');
    setSettleFileLoading(true);
    try {
      const dataUrl = await compressReceiptImage(file);
      setSettleImageDataUrl(dataUrl);
      setSettleFileName(file.name);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível ler o arquivo selecionado.';
      setSettleFileError(msg);
      onNotify?.(msg, 'error');
      setTimeout(() => {
        settleFileErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    } finally {
      setSettleFileLoading(false);
      inputEl.value = '';
    }
  }

  const nextInterest = (amount * caixinha.rules.loanInterestRate) / 100;

  async function handleLoanSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoanError('');
    if (!selectedMember) return;
    if (amount <= 0) {
      setLoanError('Informe um valor válido para o empréstimo.');
      return;
    }
    if (amount > selectedAvailable + 0.01) {
      setLoanError(
        `O valor ultrapassa o limite disponível da cota (${formatBRL(selectedAvailable)}). Limite total: ${formatBRL(selectedLimit)} · Em uso: ${formatBRL(selectedUsed)}.`
      );
      return;
    }
    const cleanThirdPartyName =
      borrowerType === 'third_party' ? normalizePersonName(thirdPartyName) : '';
    if (borrowerType === 'third_party') {
      if (cleanThirdPartyName.length < 2) {
        setLoanError('Informe o nome completo do terceiro.');
        return;
      }
      const phoneErr = validatePhoneField(thirdPartyPhone);
      if (phoneErr) {
        setLoanError(phoneErr);
        return;
      }
    }
    setSaving(true);
    try {
      await onCreateLoan(selectedMember, {
        borrowerType,
        thirdPartyName: cleanThirdPartyName,
        thirdPartyPhone: borrowerType === 'third_party' ? thirdPartyPhone.trim() : '',
        principalAmount: amount,
        loanDate,
        notes,
      });
      setLoanModal(false);
      setThirdPartyName('');
      setThirdPartyPhone('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  }

  async function handleScheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSchError('');
    const m = schTargetMember;
    if (!m) return;
    if (schAmount <= 0) {
      setSchError('Informe um valor válido maior que zero.');
      return;
    }
    if (!schDate) {
      setSchError('Informe a data prevista do agendamento.');
      return;
    }
    if (!isAdminView) {
      if (schDate < today) {
        setSchError('Não é permitido agendar empréstimo com data anterior a hoje.');
        return;
      }
      if (schMaxDate && schDate > schMaxDate) {
        setSchError(
          `A data prevista não pode ultrapassar a data limite de quitação (${formatDateBR(schMaxDate)}).`
        );
        return;
      }
    }
    if (schAmount > schAvailable + 0.01) {
      setSchError(
        `O valor ultrapassa o limite disponível da cota (${formatBRL(schAvailable)}). Limite total: ${formatBRL(schLimit)} · Em uso: ${formatBRL(schActiveUsed)} · Já agendado: ${formatBRL(schPendingUsed)}.`
      );
      return;
    }
    const cleanThirdPartyName =
      schBorrowerType === 'third_party' ? normalizePersonName(schThirdPartyName) : '';
    if (caixinha.rules.allowThirdPartyLoans && schBorrowerType === 'third_party') {
      if (cleanThirdPartyName.length < 2) {
        setSchError('Informe o nome completo do terceiro.');
        return;
      }
      const phoneErr = validatePhoneField(schThirdPartyPhone);
      if (phoneErr) {
        setSchError(phoneErr);
        return;
      }
    }
    setSaving(true);
    try {
      await onCreateSchedule(m, {
        borrowerType: caixinha.rules.allowThirdPartyLoans ? schBorrowerType : 'member',
        thirdPartyName:
          caixinha.rules.allowThirdPartyLoans && schBorrowerType === 'third_party'
            ? cleanThirdPartyName
            : '',
        thirdPartyPhone:
          caixinha.rules.allowThirdPartyLoans && schBorrowerType === 'third_party'
            ? schThirdPartyPhone.trim()
            : '',
        amount: schAmount,
        targetDate: schDate,
        notes: schNotes,
      });
      setScheduleModal(false);
      setSchBorrowerType('member');
      setSchThirdPartyName('');
      setSchThirdPartyPhone('');
      setSchNotes('');
      setSchError('');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Empréstimos e agendamentos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Taxa: {caixinha.rules.loanInterestRate}% · Limite: {formatBRL(caixinha.rules.loanLimitPerQuota)}/cota · Corte dia {caixinha.rules.loanCutoffDay}
            {caixinha.rules.loanCutoffExceptionMonth > 0
              ? ` (exceto ${MONTH_NAMES[caixinha.rules.loanCutoffExceptionMonth - 1]})`
              : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdminView &&
            canManageLoans &&
            onSyncMissingInterest &&
            loanInterestStats.missingCount > 0 && (
              <button
                type="button"
                disabled={syncing}
                onClick={async () => {
                  setSyncing(true);
                  try {
                    await onSyncMissingInterest();
                  } finally {
                    setSyncing(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing
                  ? 'Gerando...'
                  : `Gerar juros faltantes (${loanInterestStats.missingCount})`}
              </button>
            )}
          {onOpenSimulator && (
            <button
              type="button"
              onClick={onOpenSimulator}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <Calculator className="w-4 h-4" />
              Simulador
            </button>
          )}
          {(isAdminView || currentMember) && (
            <button
              onClick={() => {
                setSchMemberId(activeMembers[0]?.id || '');
                setSchBorrowerType('member');
                setSchThirdPartyName('');
                setSchThirdPartyPhone('');
                setSchDate(todayISO());
                setSchError('');
                setScheduleModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <CalendarClock className="w-4 h-4" />
              Agendar
            </button>
          )}
          {isAdminView && canManageLoans && activeMembers.length > 0 && (
            <button
              onClick={() => {
                setMemberId(activeMembers[0]?.id || '');
                setLoanError('');
                setLoanModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Novo empréstimo
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
        <button
          onClick={() => handleSelectTab('loans')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'loans'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Empréstimos ({loans.length})
        </button>
        <button
          onClick={() => handleSelectTab('schedules')}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'schedules'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <span>Agendamentos ({schedules.length})</span>
          {canActAsAdminOnLoans && scheduleStats.totalAlerts > 0 && (
            <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 tabular-nums">
              {scheduleStats.totalAlerts}
            </span>
          )}
        </button>
      </div>

      {tab === 'loans' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  <th className="py-3 px-4 font-medium">Cotista responsável</th>
                  <th className="py-3 px-4 font-medium">Tomador</th>
                  <th className="py-3 px-4 font-medium">Data</th>
                  <th className="py-3 px-4 font-medium">1º juros</th>
                  <th className="py-3 px-4 font-medium text-right">Valor</th>
                  <th className="py-3 px-4 font-medium text-right">Saldo aberto</th>
                  <th className="py-3 px-4 font-medium">Situação</th>
                  {showLoanActionColumn && (
                    <th className="py-3 px-4 font-medium text-right">Ação</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {loans.map((loan) => {
                  const canAmortizeRow =
                    loan.status === 'active' &&
                    (canActAsAdminOnLoans ||
                      (!isAdminView && Boolean(currentMember && currentMember.id === loan.memberId)));
                  const pendingAmort = loanInterestStats.pendingAmortByLoan.get(loan.id);
                  return (
                    <tr key={loan.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {loan.memberName}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {loan.borrowerType === 'third_party'
                          ? `Terceiro: ${loan.thirdPartyName || '—'}`
                          : 'Próprio cotista'}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                        {formatDateBR(loan.loanDate)}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatDateBR(loan.firstInterestDueDate)}
                        </span>
                        {(() => {
                          const stat = loanInterestStats.byLoan.get(loan.id);
                          if (!stat) return null;
                          return (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {stat.paid}/{stat.total} parcela{stat.total === 1 ? '' : 's'} quitada
                              {stat.paid === 1 ? '' : 's'}
                            </div>
                          );
                        })()}
                        {loan.cutoffApplied === 'shifted_next_month' && (
                          <div className="text-[11px] text-amber-700 dark:text-amber-400">
                            Regra pós-dia {caixinha.rules.loanCutoffDay}
                          </div>
                        )}
                        {loan.cutoffApplied === 'exception_month' && (
                          <div className="text-[11px] text-teal-700 dark:text-teal-400">
                            Mês de exceção
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-slate-800 dark:text-slate-200">
                        {formatBRL(loan.principalAmount)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-right font-medium text-slate-900 dark:text-slate-100">
                        {formatBRL(loan.remainingPrincipal)}
                      </td>
                      <td
                        className={`py-3 px-4 text-xs font-medium ${
                          loan.status === 'settled'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        <div>{loan.status === 'settled' ? 'Quitado' : 'Ativo'}</div>
                        {pendingAmort && pendingAmort.count > 0 && (
                          <div className="text-[11px] font-normal text-sky-700 dark:text-sky-400 whitespace-nowrap">
                            Em análise: {formatBRL(pendingAmort.totalAmount)}
                          </div>
                        )}
                      </td>
                      {showLoanActionColumn && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {canAmortizeRow && (
                            <button
                              type="button"
                              onClick={() => openAmortizeModal(loan)}
                              className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              {canActAsAdminOnLoans ? 'Amortizar' : 'Pagar / Amortizar'}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
                {loans.length === 0 && (
                  <tr>
                    <td
                      colSpan={showLoanActionColumn ? 8 : 7}
                      className="py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      Nenhum empréstimo registrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {canActAsAdminOnLoans && scheduleStats.totalAlerts > 0 && (
            <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/35 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
              <div className="space-y-0.5">
                {scheduleStats.expired > 0 && (
                  <p>
                    <strong>{scheduleStats.expired}</strong> agendamento
                    {scheduleStats.expired === 1 ? ' expirado aguardando' : 's expirados aguardando'}{' '}
                    manifestação do ADM: efetivar, reagendar ou cancelar sem multa.
                  </p>
                )}
                {scheduleStats.withdrawRequested > 0 && (
                  <p>
                    <strong>{scheduleStats.withdrawRequested}</strong> pedido
                    {scheduleStats.withdrawRequested === 1 ? '' : 's'} de desistência do
                    participante aguardando definição da forma de cobrança da multa.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                    <th className="py-3 px-4 font-medium">Cotista</th>
                    <th className="py-3 px-4 font-medium">Tomador</th>
                    <th className="py-3 px-4 font-medium">Data prevista</th>
                    <th className="py-3 px-4 font-medium text-right">Valor</th>
                    <th className="py-3 px-4 font-medium text-right">
                      Multa desist. ({caixinha.rules.scheduleCancelPenaltyRate}%)
                    </th>
                    <th className="py-3 px-4 font-medium">Situação</th>
                    {showScheduleActionColumn && (
                      <th className="py-3 px-4 font-medium text-right">Ações</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {schedules.map((sch) => {
                    const member = members.find((m) => m.id === sch.memberId);
                    const targetDate = getScheduleTargetDate(sch, caixinha.rules.dueDay);
                    const expired = isScheduleExpired(sch, today, caixinha.rules.dueDay);
                    const isOwnSchedule = Boolean(currentMember && currentMember.id === sch.memberId);
                    const statusLabel =
                      sch.status === 'scheduled'
                        ? expired
                          ? 'Expirado'
                          : 'Agendado'
                        : sch.status === 'cancel_requested'
                          ? 'Desistência solicitada'
                          : sch.status === 'converted_to_loan'
                            ? 'Efetivado'
                            : sch.status === 'cancelled_paid_penalty'
                              ? 'Desistiu (multa lançada)'
                              : sch.status === 'cancelled_converted_penalty'
                                ? 'Desistiu (multa virou empréstimo)'
                                : 'Cancelado (sem multa)';
                    const statusClass =
                      sch.status === 'converted_to_loan'
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : sch.status === 'cancel_requested'
                          ? 'text-orange-700 dark:text-orange-400 font-medium'
                          : sch.status === 'scheduled' && expired
                            ? 'text-amber-700 dark:text-amber-400 font-medium'
                            : 'text-slate-600 dark:text-slate-400';

                    return (
                      <tr
                        key={sch.id}
                        className={
                          sch.status === 'scheduled' && expired
                            ? 'bg-amber-50/40 dark:bg-amber-950/15 hover:bg-amber-50/70 dark:hover:bg-amber-950/25'
                            : sch.status === 'cancel_requested'
                              ? 'bg-orange-50/35 dark:bg-orange-950/15 hover:bg-orange-50/60 dark:hover:bg-orange-950/25'
                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                        }
                      >
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                          <div>{sch.memberName}</div>
                          {sch.notes && (
                            <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                              {sch.notes}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                          {sch.borrowerType === 'third_party' ? (
                            <div>
                              <div>Terceiro: {sch.thirdPartyName || '—'}</div>
                              {sch.thirdPartyPhone && (
                                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                  {sch.thirdPartyPhone}
                                </div>
                              )}
                            </div>
                          ) : (
                            'Próprio cotista'
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <div className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            {formatDateBR(targetDate)}
                          </div>
                          {expired && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-400">
                              Prazo vencido
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-slate-900 dark:text-slate-100">
                          {formatBRL(sch.amount)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-amber-700 dark:text-amber-400">
                          {formatBRL(sch.penaltyAmount)}
                        </td>
                        <td className={`py-3 px-4 text-xs ${statusClass}`}>{statusLabel}</td>
                        {showScheduleActionColumn && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {canActAsAdminOnLoans ? (
                              sch.status === 'cancel_requested' && member ? (
                                <button
                                  type="button"
                                  onClick={() => setCancelTarget(sch)}
                                  className="px-2.5 py-1 text-xs font-medium rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
                                >
                                  Definir multa
                                </button>
                              ) : sch.status === 'scheduled' && member ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConvertTarget(sch);
                                      setConvertDate(targetDate);
                                    }}
                                    className="px-2.5 py-1 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
                                  >
                                    Efetivar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRescheduleTarget(sch);
                                      setRescheduleDate(expired ? todayISO() : targetDate);
                                    }}
                                    className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    Reagendar
                                  </button>
                                  {expired && (
                                    <button
                                      type="button"
                                      onClick={() => setCancelExpiredTarget(sch)}
                                      className="px-2.5 py-1 text-xs font-medium rounded-md border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                    >
                                      Cancelar sem multa
                                    </button>
                                  )}
                                </div>
                              ) : null
                            ) : isOwnSchedule ? (
                              sch.status === 'scheduled' && !expired ? (
                                <button
                                  type="button"
                                  onClick={() => setWithdrawTarget(sch)}
                                  className="px-2.5 py-1 text-xs font-medium rounded-md border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                >
                                  Desistir
                                </button>
                              ) : sch.status === 'cancel_requested' ||
                                (sch.status === 'scheduled' && expired) ? (
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Aguardando ADM
                                </span>
                              ) : null
                            ) : null}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {schedules.length === 0 && (
                    <tr>
                      <td
                        colSpan={showScheduleActionColumn ? 7 : 6}
                        className="py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400"
                      >
                        Nenhum agendamento cadastrado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Novo Empréstimo */}
      <Modal
        open={loanModal}
        onClose={() => setLoanModal(false)}
        title="Registrar empréstimo"
        subtitle="O 1º vencimento de juros é calculado automaticamente pela regra de corte."
      >
        <form onSubmit={handleLoanSubmit} noValidate className="space-y-4">
          {loanError && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {loanError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Cotista responsável
            </label>
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} — {m.quotas} {m.quotas === 1 ? 'cota' : 'cotas'}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
              Limite total: {formatBRL(selectedLimit)} · Em uso: {formatBRL(selectedUsed)}
              {selectedScheduledUsed > 0 ? ` · Agendado: ${formatBRL(selectedScheduledUsed)}` : ''} · Disponível: {formatBRL(selectedAvailable)}
            </p>
          </div>

          {caixinha.rules.allowThirdPartyLoans && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setBorrowerType('member');
                  setLoanError('');
                }}
                className={`px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                  borrowerType === 'member'
                    ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                Para o próprio cotista
              </button>
              <button
                type="button"
                onClick={() => {
                  setBorrowerType('third_party');
                  setLoanError('');
                }}
                className={`px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                  borrowerType === 'third_party'
                    ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                Para terceiro (cotista responde)
              </button>
            </div>
          )}

          {borrowerType === 'third_party' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Nome do terceiro *"
                value={thirdPartyName}
                onChange={(e) => setThirdPartyName(formatPersonName(e.target.value))}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="tel"
                inputMode="tel"
                placeholder="(91) 90000-0000"
                value={thirdPartyPhone}
                onChange={(e) => setThirdPartyPhone(formatPhoneBR(e.target.value))}
                className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Valor (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              {loanExceedsLimit && (
                <p className="text-[11px] font-medium text-red-600 dark:text-red-400 mt-1">
                  Ultrapassa o limite disponível da cota ({formatBRL(selectedAvailable)}).
                </p>
              )}
              {!loanExceedsLimit &&
                selectedScheduledUsed > 0 &&
                selectedUsed + selectedScheduledUsed + amount > selectedLimit + 0.01 && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                    Atenção: somado aos agendamentos pendentes ({formatBRL(selectedScheduledUsed)}), o total ultrapassa o limite da cota.
                  </p>
                )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Data do empréstimo
              </label>
              <input
                type="date"
                required
                value={loanDate}
                onChange={(e) => setLoanDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">1º vencimento de juros:</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {formatDateBR(cutoffPreview.dueDate)}
              </span>
            </div>
            {schedulePreview.length > 0 && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">
                    Último vencimento (até {formatDateBR(caixinha.rules.settlementDate)}):
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {formatDateBR(schedulePreview[schedulePreview.length - 1].dueDate)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">
                    Juros mensais ({caixinha.rules.loanInterestRate}%):
                  </span>
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                    {formatBRL(nextInterest)}/mês
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    Lançamentos gerados ({schedulePreview.length}{' '}
                    {schedulePreview.length === 1 ? 'mês' : 'meses'}):
                  </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {formatBRL(nextInterest * schedulePreview.length)}
                  </span>
                </div>
              </>
            )}
            {schedulePreview.length === 0 && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400 pt-1">
                Com a data informada e a regra de corte, o 1º vencimento ({formatDateBR(cutoffPreview.dueDate)}) ultrapassa a data limite de quitação ({formatDateBR(caixinha.rules.settlementDate)}). Nenhuma parcela de juros será gerada.
              </p>
            )}
            {cutoffPreview.cutoffApplied === 'shifted_next_month' && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400 pt-0.5">
                Empréstimo após o dia {caixinha.rules.loanCutoffDay}: o 1º juros pula para o vencimento seguinte.
              </p>
            )}
            {cutoffPreview.cutoffApplied === 'exception_month' && (
              <p className="text-[11px] text-teal-700 dark:text-teal-400 pt-0.5">
                Mês de exceção ({MONTH_NAMES[caixinha.rules.loanCutoffExceptionMonth - 1]}): cobra já no próximo vencimento.
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLoanModal(false)}
              className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || loanExceedsLimit || amount <= 0}
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Registrando...' : 'Registrar empréstimo'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Agendamento */}
      <Modal
        open={scheduleModal}
        onClose={() => setScheduleModal(false)}
        title="Agendar empréstimo"
        subtitle={`Desistência gera multa de ${caixinha.rules.scheduleCancelPenaltyRate}% sobre os juros previstos.`}
      >
        <form onSubmit={handleScheduleSubmit} noValidate className="space-y-4">
          {schError && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {schError}
            </div>
          )}
          {isAdminView && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Cotista
              </label>
              <select
                value={schMemberId}
                onChange={(e) => {
                  setSchMemberId(e.target.value);
                  setSchError('');
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — {m.quotas} {m.quotas === 1 ? 'cota' : 'cotas'}
                  </option>
                ))}
              </select>
            </div>
          )}
          {schTargetMember && (
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Limite total: {formatBRL(schLimit)} · Em uso: {formatBRL(schActiveUsed)} · Agendado: {formatBRL(schPendingUsed)} · Disponível: {formatBRL(schAvailable)}
            </p>
          )}
          {caixinha.rules.allowThirdPartyLoans && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSchBorrowerType('member');
                    setSchError('');
                  }}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                    schBorrowerType === 'member'
                      ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Para o próprio cotista
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSchBorrowerType('third_party');
                    setSchError('');
                  }}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                    schBorrowerType === 'third_party'
                      ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Para terceiro (cotista responde)
                </button>
              </div>
              {schBorrowerType === 'third_party' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Nome do terceiro *"
                    value={schThirdPartyName}
                    onChange={(e) => setSchThirdPartyName(formatPersonName(e.target.value))}
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="(91) 90000-0000"
                    value={schThirdPartyPhone}
                    onChange={(e) => setSchThirdPartyPhone(formatPhoneBR(e.target.value))}
                    className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              )}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Valor desejado (R$)
              </label>
              <DecimalInput
                value={schAmount}
                min={1}
                required
                placeholder="500,00"
                onCommit={(v) => {
                  setSchAmount(v);
                  setSchError('');
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              {schExceedsLimit && (
                <p className="text-[11px] font-medium text-red-600 dark:text-red-400 mt-1">
                  Ultrapassa o limite disponível ({formatBRL(schAvailable)}).
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Data prevista
              </label>
              <input
                type="date"
                required
                min={!isAdminView ? today : undefined}
                max={!isAdminView ? schMaxDate : undefined}
                value={schDate}
                onChange={(e) => {
                  setSchDate(e.target.value);
                  setSchError('');
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          {isAdminView && schDate && schDate < today && (
            <p className="text-[11px] text-amber-700 dark:text-amber-400">
              Atenção: a data selecionada já passou e será sinalizada como expirada para análise do ADM.
            </p>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Observação (opcional)
            </label>
            <input
              type="text"
              maxLength={250}
              placeholder="Ex.: Retirada prevista para reforma"
              value={schNotes}
              onChange={(e) => setSchNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
            Multa estimada em caso de desistência:{' '}
            <strong className="font-mono">
              {formatBRL(
                (((schAmount * caixinha.rules.loanInterestRate) / 100) *
                  caixinha.rules.scheduleCancelPenaltyRate) /
                  100
              )}
            </strong>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setScheduleModal(false)}
              className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !schDate || schExceedsLimit || schAmount <= 0}
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Salvando...' : 'Confirmar agendamento'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Amortizar */}
      <Modal
        open={Boolean(settleTarget)}
        onClose={() => {
          if (!settleSaving) setSettleTarget(null);
        }}
        title="Amortizar ou quitar empréstimo"
        subtitle={
          canActAsAdminOnLoans
            ? 'O lançamento será refletido automaticamente em Lançamentos e Comprovantes.'
            : 'Envie o comprovante do pagamento para análise e aprovação da administração.'
        }
        maxWidth="max-w-lg"
      >
        {settleTarget && (() => {
          const maxAmt = Number(settleTarget.remainingPrincipal.toFixed(2));
          const isOver = settleAmount > maxAmt + 0.01;
          const isInvalid = settleAmount <= 0 || isOver;
          const isFull = settleAmount > 0 && Math.abs(settleAmount - maxAmt) <= 0.01;
          const effectiveApproveNow = canActAsAdminOnLoans && settleApproveNow;
          const receiptRequired = !effectiveApproveNow;
          const missingRequiredReceipt = receiptRequired && !settleImageDataUrl;
          const pendingForLoan = loanInterestStats.pendingAmortByLoan.get(settleTarget.id);

          return (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSettleFormError('');
                if (isOver) {
                  setSettleFormError(`O valor não pode ultrapassar ${formatBRL(maxAmt)}.`);
                  return;
                }
                if (settleAmount <= 0) {
                  setSettleFormError('Informe um valor válido maior que zero.');
                  return;
                }
                if (missingRequiredReceipt) {
                  const msg = 'Anexe o comprovante de pagamento (JPG, PNG ou PDF) para enviar para aprovação.';
                  setSettleFileError(msg);
                  setSettleFormError(msg);
                  setTimeout(() => {
                    settleFileErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                  }, 60);
                  return;
                }
                setSettleSaving(true);
                try {
                  await onSubmitAmortization(settleTarget, {
                    amount: settleAmount,
                    paymentDate: settleDate,
                    paymentMethod: settleMethod,
                    imageDataUrl: settleImageDataUrl || undefined,
                    fileName: settleFileName || undefined,
                    notes: settleNotes.trim() || undefined,
                    approveImmediately: effectiveApproveNow,
                  });
                  setSettleTarget(null);
                } catch (err) {
                  setSettleFormError(
                    err instanceof Error ? err.message : 'Não foi possível registrar a amortização.'
                  );
                } finally {
                  setSettleSaving(false);
                }
              }}
              className="space-y-4"
            >
              {pendingForLoan && pendingForLoan.count > 0 && (
                <div className="flex items-start gap-2 p-2.5 rounded-lg border border-sky-200 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/40 text-xs text-sky-800 dark:text-sky-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Já existe {pendingForLoan.count} pagamento(s) aguardando aprovação ({formatBRL(pendingForLoan.totalAmount)}) para este empréstimo. Evite enviar em duplicidade.
                  </span>
                </div>
              )}

              {settleFormError && (
                <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                  {settleFormError}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  <span>
                    Saldo devedor de <strong>{settleTarget.memberName}</strong>:{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {formatBRL(maxAmt)}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSettleAmount(maxAmt);
                      setSettleFormError('');
                    }}
                    className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Quitar total
                  </button>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={maxAmt}
                  value={settleAmount}
                  onChange={(e) => {
                    setSettleAmount(Number(e.target.value) || 0);
                    setSettleFormError('');
                  }}
                  className={`w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border bg-white dark:bg-slate-950 ${
                    isOver
                      ? 'border-red-400 dark:border-red-700'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                />
                {isOver ? (
                  <p className="text-[11px] font-medium text-red-600 dark:text-red-400 mt-1">
                    O valor ultrapassa o saldo devedor ({formatBRL(maxAmt)}). Informe até {formatBRL(maxAmt)}.
                  </p>
                ) : isFull ? (
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mt-1 leading-relaxed">
                    Quitação total: {effectiveApproveNow ? 'o empréstimo será marcado como Quitado, os juros futuros em aberto serão removidos' : 'após aprovação, o empréstimo será marcado como Quitado, os juros futuros em aberto serão removidos'} e a meta de juros será ajustada automaticamente conforme os juros já pagos.
                  </p>
                ) : settleAmount > 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Amortização parcial: o novo saldo ficará em{' '}
                    <strong className="font-mono">{formatBRL(Math.max(0, maxAmt - settleAmount))}</strong>{' '}
                    e os juros futuros em aberto serão recalculados{' '}
                    {effectiveApproveNow ? 'agora.' : 'após aprovação.'}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Informe um valor entre R$ 0,01 e {formatBRL(maxAmt)}.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Data do pagamento
                  </label>
                  <input
                    type="date"
                    required
                    value={settleDate}
                    onChange={(e) => setSettleDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Forma de pagamento
                  </label>
                  <select
                    value={settleMethod}
                    onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="pix">PIX</option>
                    <option value="deposit">Depósito / Transferência</option>
                  </select>
                </div>
              </div>

              {canActAsAdminOnLoans && (
                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settleApproveNow}
                    onChange={(e) => {
                      setSettleApproveNow(e.target.checked);
                      setSettleFileError('');
                      setSettleFormError('');
                    }}
                    className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <div className="text-xs leading-relaxed">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Aprovar e dar baixa agora
                    </div>
                    <p className="text-slate-500 dark:text-slate-400">
                      {settleApproveNow
                        ? 'Registra o lançamento como pago, abate o saldo e atualiza juros futuros imediatamente.'
                        : 'Envia o lançamento como Aguardando aprovação em Lançamentos e Comprovantes (comprovante obrigatório).'}
                    </p>
                  </div>
                </label>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Comprovante de pagamento{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      {receiptRequired ? '(obrigatório)' : '(opcional)'}
                    </span>
                  </label>
                  {settleImageDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setSettleImageDataUrl('');
                        setSettleFileName('');
                        setSettleFileError('');
                      }}
                      className="text-[11px] font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Remover arquivo
                    </button>
                  )}
                </div>

                <input
                  ref={settleFileInputRef}
                  type="file"
                  accept="image/*,application/pdf,.pdf"
                  onChange={handleSettleFileChange}
                  className="hidden"
                />

                {!settleImageDataUrl ? (
                  <button
                    type="button"
                    disabled={settleFileLoading}
                    onClick={() => settleFileInputRef.current?.click()}
                    className="w-full flex flex-col items-center justify-center gap-1.5 px-4 py-5 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-600 dark:hover:border-teal-500 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-5 h-5 text-slate-400" />
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      {settleFileLoading ? 'Processando arquivo...' : 'Clique para anexar comprovante'}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      JPG, PNG ou PDF (máx. 300 KB)
                    </span>
                  </button>
                ) : (
                  <div className="space-y-2">
                    <ReceiptPreviewFrame
                      dataUrl={settleImageDataUrl}
                      fileName={settleFileName}
                      alt="Prévia do comprovante de amortização"
                    />
                    <button
                      type="button"
                      onClick={() => settleFileInputRef.current?.click()}
                      className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      Trocar comprovante
                    </button>
                  </div>
                )}

                {settleFileError && (
                  <div
                    ref={settleFileErrorRef}
                    className="mt-2 p-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300"
                  >
                    {settleFileError}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  placeholder="Ex.: Pix referente à amortização parcial"
                  value={settleNotes}
                  onChange={(e) => setSettleNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={settleSaving}
                  onClick={() => setSettleTarget(null)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isInvalid || settleSaving || settleFileLoading}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-50 cursor-pointer"
                >
                  {settleSaving
                    ? 'Enviando...'
                    : !effectiveApproveNow
                      ? 'Enviar para aprovação'
                      : isFull
                        ? 'Confirmar quitação'
                        : 'Registrar amortização'}
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* Modal definir multa de desistência (ADM) */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => {
          if (!schSaving) setCancelTarget(null);
        }}
        title="Definir multa de desistência"
        subtitle={
          cancelTarget
            ? `${cancelTarget.memberName} · Multa prevista: ${formatBRL(cancelTarget.penaltyAmount)}`
            : ''
        }
        maxWidth="max-w-md"
      >
        {cancelTarget && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              O participante solicitou desistência deste agendamento. Como deseja cobrar a multa de{' '}
              <strong className="font-mono">{formatBRL(cancelTarget.penaltyAmount)}</strong>?
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                disabled={schSaving}
                onClick={async () => {
                  const m = members.find((x) => x.id === cancelTarget.memberId);
                  if (!m) return;
                  setSchSaving(true);
                  try {
                    await onCancelSchedule(cancelTarget, m, false);
                    setCancelTarget(null);
                  } finally {
                    setSchSaving(false);
                  }
                }}
                className="w-full px-4 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
              >
                Lançar multa para pagamento
              </button>
              <button
                type="button"
                disabled={schSaving}
                onClick={async () => {
                  const m = members.find((x) => x.id === cancelTarget.memberId);
                  if (!m) return;
                  setSchSaving(true);
                  try {
                    await onCancelSchedule(cancelTarget, m, true);
                    setCancelTarget(null);
                  } finally {
                    setSchSaving(false);
                  }
                }}
                className="w-full px-4 py-2.5 text-sm font-semibold rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-60 cursor-pointer"
              >
                Converter multa em empréstimo (gera juros)
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal confirmar desistência (Participante) */}
      <Modal
        open={Boolean(withdrawTarget)}
        onClose={() => {
          if (!schSaving) setWithdrawTarget(null);
        }}
        title="Confirmar desistência"
        subtitle={
          withdrawTarget
            ? `Agendamento de ${formatBRL(withdrawTarget.amount)} para ${formatDateBR(
                getScheduleTargetDate(withdrawTarget, caixinha.rules.dueDay)
              )}`
            : ''
        }
        maxWidth="max-w-md"
      >
        {withdrawTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Ao solicitar a desistência, será prevista multa de{' '}
              <strong className="font-mono">{formatBRL(withdrawTarget.penaltyAmount)}</strong>. O
              administrador irá definir se a multa será lançada como valor fixo para pagamento ou
              convertida em empréstimo.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={schSaving}
                onClick={() => setWithdrawTarget(null)}
                className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-60"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={schSaving}
                onClick={async () => {
                  setSchSaving(true);
                  try {
                    await onRequestWithdrawSchedule(withdrawTarget);
                    setWithdrawTarget(null);
                  } finally {
                    setSchSaving(false);
                  }
                }}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white disabled:opacity-60 cursor-pointer"
              >
                {schSaving ? 'Enviando...' : 'Confirmar desistência'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal reagendar empréstimo (ADM) */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => {
          if (!schSaving) setRescheduleTarget(null);
        }}
        title="Reagendar empréstimo"
        subtitle={
          rescheduleTarget
            ? `${rescheduleTarget.memberName} · ${formatBRL(rescheduleTarget.amount)}`
            : ''
        }
        maxWidth="max-w-sm"
      >
        {rescheduleTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!rescheduleDate) return;
              setSchSaving(true);
              try {
                await onReschedule(rescheduleTarget, rescheduleDate);
                setRescheduleTarget(null);
              } finally {
                setSchSaving(false);
              }
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nova data prevista
              </label>
              <input
                type="date"
                required
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={schSaving}
                onClick={() => setRescheduleTarget(null)}
                className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={schSaving || !rescheduleDate}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
              >
                {schSaving ? 'Salvando...' : 'Salvar nova data'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal cancelar agendamento expirado sem multa (ADM) */}
      <Modal
        open={Boolean(cancelExpiredTarget)}
        onClose={() => {
          if (!schSaving) setCancelExpiredTarget(null);
        }}
        title="Cancelar agendamento expirado"
        subtitle={
          cancelExpiredTarget
            ? `${cancelExpiredTarget.memberName} · ${formatBRL(cancelExpiredTarget.amount)}`
            : ''
        }
        maxWidth="max-w-md"
      >
        {cancelExpiredTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Este agendamento passou da data prevista (
              {formatDateBR(getScheduleTargetDate(cancelExpiredTarget, caixinha.rules.dueDay))}).
              Ao cancelar por aqui, <strong>não será gerada multa</strong> para o participante (por
              exemplo, quando não há saldo disponível no caixa).
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={schSaving}
                onClick={() => setCancelExpiredTarget(null)}
                className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-60"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={schSaving}
                onClick={async () => {
                  setSchSaving(true);
                  try {
                    await onCancelExpiredSchedule(cancelExpiredTarget);
                    setCancelExpiredTarget(null);
                  } finally {
                    setSchSaving(false);
                  }
                }}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-red-700 hover:bg-red-800 text-white disabled:opacity-60 cursor-pointer"
              >
                {schSaving ? 'Cancelando...' : 'Cancelar sem multa'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal efetivar agendamento (ADM) */}
      <Modal
        open={Boolean(convertTarget)}
        onClose={() => {
          if (!schSaving) setConvertTarget(null);
        }}
        title="Efetivar agendamento"
        subtitle={
          convertTarget
            ? `${convertTarget.memberName} · ${formatBRL(convertTarget.amount)}`
            : ''
        }
        maxWidth="max-w-md"
      >
        {convertTarget && (() => {
          const member = members.find((x) => x.id === convertTarget.memberId);
          const memberLimit = member ? getMemberLoanLimit(member, caixinha.rules) : 0;
          const memberActiveUsed = member ? getMemberActiveLoanTotal(member.id, loans) : 0;
          const memberAvailable = Math.max(0, memberLimit - memberActiveUsed);
          const exceedsLimit = convertTarget.amount > memberAvailable + 0.01;
          const monthlyInterest = (convertTarget.amount * caixinha.rules.loanInterestRate) / 100;
          const scheduledDateLabel = formatDateBR(
            getScheduleTargetDate(convertTarget, caixinha.rules.dueDay)
          );

          return (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!member || exceedsLimit || !convertDate) return;
                setSchSaving(true);
                try {
                  await onConvertSchedule(convertTarget, member, convertDate);
                  setConvertTarget(null);
                } finally {
                  setSchSaving(false);
                }
              }}
              className="space-y-4"
            >
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Tomador:</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {convertTarget.borrowerType === 'third_party'
                      ? `Terceiro: ${convertTarget.thirdPartyName || '—'}`
                      : 'Próprio cotista'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Data agendada:</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">
                    {scheduledDateLabel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Limite disponível:</span>
                  <span
                    className={`font-mono font-semibold ${
                      exceedsLimit
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatBRL(memberAvailable)} / {formatBRL(memberLimit)}
                  </span>
                </div>
              </div>

              {exceedsLimit && (
                <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                  Não é possível efetivar: o valor ({formatBRL(convertTarget.amount)}) ultrapassa o limite disponível da cota ({formatBRL(memberAvailable)}).
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Data efetiva do empréstimo
                  </label>
                  <button
                    type="button"
                    onClick={() => setConvertDate(today)}
                    className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Usar hoje
                  </button>
                </div>
                <input
                  type="date"
                  required
                  value={convertDate}
                  onChange={(e) => setConvertDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">1º vencimento de juros:</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {formatDateBR(convertCutoffPreview.dueDate)}
                  </span>
                </div>
                {convertSchedulePreview.length > 0 ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">
                        Último vencimento (até {formatDateBR(caixinha.rules.settlementDate)}):
                      </span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {formatDateBR(
                          convertSchedulePreview[convertSchedulePreview.length - 1].dueDate
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">
                        Juros mensais ({caixinha.rules.loanInterestRate}%):
                      </span>
                      <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                        {formatBRL(monthlyInterest)}/mês
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-800">
                      <span className="text-slate-600 dark:text-slate-300 font-medium">
                        Lançamentos gerados ({convertSchedulePreview.length}{' '}
                        {convertSchedulePreview.length === 1 ? 'mês' : 'meses'}):
                      </span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {formatBRL(monthlyInterest * convertSchedulePreview.length)}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 pt-1">
                    Com a data informada e a regra de corte, o 1º vencimento ({formatDateBR(convertCutoffPreview.dueDate)}) ultrapassa a data limite de quitação ({formatDateBR(caixinha.rules.settlementDate)}). Nenhuma parcela de juros será gerada.
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={schSaving}
                  onClick={() => setConvertTarget(null)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-60"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={schSaving || !member || exceedsLimit || !convertDate}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
                >
                  {schSaving ? 'Efetivando...' : 'Confirmar efetivação'}
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>
    </div>
  );
}
