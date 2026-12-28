import { useMemo, useState } from 'react';
import { Calculator, CalendarClock, Plus } from 'lucide-react';
import { Caixinha, Loan, LoanSchedule, Member } from '../types';
import {
  calculateFirstInterestDueDate,
  formatBRL,
  formatDateBR,
  getMemberActiveLoanTotal,
  getMemberLoanLimit,
  MONTH_NAMES,
  todayISO,
} from '../lib/finance';
import { Modal } from './Modal';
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
  loans,
  schedules,
  onCreateLoan,
  onSettleLoan,
  onCreateSchedule,
  onCancelSchedule,
  onConvertSchedule,
  onOpenSimulator,
}: {
  caixinha: Caixinha;
  isAdminView: boolean;
  canManageLoans: boolean;
  currentMember: Member | null;
  members: Member[];
  loans: Loan[];
  schedules: LoanSchedule[];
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
  onSettleLoan: (loan: Loan, amount: number) => Promise<void>;
  onCreateSchedule: (
    member: Member,
    input: { amount: number; targetMonth: number; targetYear: number; notes?: string }
  ) => Promise<void>;
  onCancelSchedule: (schedule: LoanSchedule, member: Member, convertToLoan: boolean) => Promise<void>;
  onConvertSchedule: (schedule: LoanSchedule, member: Member) => Promise<void>;
  onOpenSimulator?: () => void;
}) {
  const [tab, setTab] = useState<'loans' | 'schedules'>('loans');
  const [loanModal, setLoanModal] = useState(false);
  const [scheduleModal, setScheduleModal] = useState(false);
  const [settleTarget, setSettleTarget] = useState<Loan | null>(null);
  const [settleAmount, setSettleAmount] = useState(0);
  const [cancelTarget, setCancelTarget] = useState<LoanSchedule | null>(null);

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
  const [loanError, setLoanError] = useState('');

  // Schedule form
  const [schMemberId, setSchMemberId] = useState('');
  const [schAmount, setSchAmount] = useState(500);
  const [schMonth, setSchMonth] = useState(Math.min(12, new Date().getMonth() + 2));
  const [schNotes, setSchNotes] = useState('');

  const selectedMember = activeMembers.find((m) => m.id === memberId) || activeMembers[0];
  const selectedLimit = selectedMember ? getMemberLoanLimit(selectedMember, caixinha.rules) : 0;
  const selectedUsed = selectedMember ? getMemberActiveLoanTotal(selectedMember.id, loans) : 0;
  const selectedAvailable = Math.max(0, selectedLimit - selectedUsed);

  const cutoffPreview = useMemo(
    () => calculateFirstInterestDueDate(loanDate, caixinha.rules),
    [loanDate, caixinha.rules]
  );

  const nextInterest = (amount * caixinha.rules.loanInterestRate) / 100;

  async function handleLoanSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoanError('');
    if (!selectedMember) return;
    if (amount <= 0) {
      setLoanError('Informe um valor válido para o empréstimo.');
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
    const m = isAdminView
      ? activeMembers.find((x) => x.id === schMemberId) || activeMembers[0]
      : currentMember;
    if (!m || schAmount <= 0) return;
    setSaving(true);
    try {
      await onCreateSchedule(m, {
        amount: schAmount,
        targetMonth: schMonth,
        targetYear: caixinha.year,
        notes: schNotes,
      });
      setScheduleModal(false);
      setSchNotes('');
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
          onClick={() => setTab('loans')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'loans'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Empréstimos ({loans.length})
        </button>
        <button
          onClick={() => setTab('schedules')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'schedules'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Agendamentos ({schedules.length})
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
                  {isAdminView && canManageLoans && (
                    <th className="py-3 px-4 font-medium text-right">Ação</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {loans.map((loan) => (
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
                      {loan.status === 'settled' ? 'Quitado' : 'Ativo'}
                    </td>
                    {isAdminView && canManageLoans && (
                      <td className="py-3 px-4 text-right">
                        {loan.status === 'active' && (
                          <button
                            onClick={() => {
                              setSettleTarget(loan);
                              setSettleAmount(loan.remainingPrincipal);
                            }}
                            className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Amortizar
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {loans.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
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
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  <th className="py-3 px-4 font-medium">Cotista</th>
                  <th className="py-3 px-4 font-medium">Mês previsto</th>
                  <th className="py-3 px-4 font-medium text-right">Valor</th>
                  <th className="py-3 px-4 font-medium text-right">Multa desist. ({caixinha.rules.scheduleCancelPenaltyRate}%)</th>
                  <th className="py-3 px-4 font-medium">Situação</th>
                  {isAdminView && canManageLoans && (
                    <th className="py-3 px-4 font-medium text-right">Ações</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {schedules.map((sch) => {
                  const member = members.find((m) => m.id === sch.memberId);
                  return (
                    <tr key={sch.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {sch.memberName}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {MONTH_NAMES[sch.targetMonth - 1]}/{sch.targetYear}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-slate-900 dark:text-slate-100">
                        {formatBRL(sch.amount)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-amber-700 dark:text-amber-400">
                        {formatBRL(sch.penaltyAmount)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {sch.status === 'scheduled'
                          ? 'Agendado'
                          : sch.status === 'converted_to_loan'
                            ? 'Efetivado'
                            : sch.status === 'cancelled_paid_penalty'
                              ? 'Desistiu (multa lançada)'
                              : 'Desistiu (multa virou empréstimo)'}
                      </td>
                      {isAdminView && canManageLoans && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {sch.status === 'scheduled' && member && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => onConvertSchedule(sch, member)}
                                className="px-2.5 py-1 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
                              >
                                Efetivar
                              </button>
                              <button
                                onClick={() => setCancelTarget(sch)}
                                className="px-2.5 py-1 text-xs font-medium rounded-md border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                              >
                                Desistir
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
                {schedules.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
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
              Limite total: {formatBRL(selectedLimit)} · Em uso: {formatBRL(selectedUsed)} · Disponível: {formatBRL(selectedAvailable)}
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
              {amount > selectedAvailable && (
                <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                  Atenção: ultrapassa o limite disponível da cota.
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
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">
                Juros mensais ({caixinha.rules.loanInterestRate}%):
              </span>
              <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                {formatBRL(nextInterest)}
              </span>
            </div>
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
              disabled={saving}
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
        <form onSubmit={handleScheduleSubmit} className="space-y-4">
          {isAdminView && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Cotista
              </label>
              <select
                value={schMemberId}
                onChange={(e) => setSchMemberId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Valor desejado (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={schAmount}
                onChange={(e) => setSchAmount(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Mês previsto
              </label>
              <select
                value={schMonth}
                onChange={(e) => setSchMonth(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}/{caixinha.year}
                  </option>
                ))}
              </select>
            </div>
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
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
            >
              Confirmar agendamento
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Amortizar */}
      <Modal
        open={Boolean(settleTarget)}
        onClose={() => setSettleTarget(null)}
        title="Amortizar ou quitar empréstimo"
        maxWidth="max-w-md"
      >
        {settleTarget && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Saldo devedor atual de <strong>{settleTarget.memberName}</strong>:{' '}
              <span className="font-mono font-semibold">{formatBRL(settleTarget.remainingPrincipal)}</span>
            </p>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={settleAmount}
              onChange={(e) => setSettleAmount(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setSettleTarget(null)}
                className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={async () => {
                  await onSettleLoan(settleTarget, settleAmount);
                  setSettleTarget(null);
                }}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
              >
                Registrar baixa
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal desistir agendamento */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Desistência de agendamento"
        subtitle={
          cancelTarget
            ? `Multa prevista (Cláusula 6ª): ${formatBRL(cancelTarget.penaltyAmount)}`
            : ''
        }
        maxWidth="max-w-md"
      >
        {cancelTarget && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Como deseja registrar a multa de{' '}
              <strong className="font-mono">{formatBRL(cancelTarget.penaltyAmount)}</strong>?
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <button
                onClick={async () => {
                  const m = members.find((x) => x.id === cancelTarget.memberId);
                  if (m) await onCancelSchedule(cancelTarget, m, false);
                  setCancelTarget(null);
                }}
                className="w-full px-4 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
              >
                Lançar multa para pagamento
              </button>
              <button
                onClick={async () => {
                  const m = members.find((x) => x.id === cancelTarget.memberId);
                  if (m) await onCancelSchedule(cancelTarget, m, true);
                  setCancelTarget(null);
                }}
                className="w-full px-4 py-2.5 text-sm font-semibold rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
              >
                Converter multa em empréstimo (gera juros)
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
