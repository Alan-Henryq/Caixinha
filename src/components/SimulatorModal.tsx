import { useEffect, useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';
import { Caixinha, LedgerEntry, Loan, Member, Raffle } from '../types';
import {
  calculateClosingSummary,
  calculateFirstInterestDueDate,
  formatBRL,
  formatDateBR,
  MONTH_NAMES,
  todayISO,
} from '../lib/finance';
import { Modal } from './Modal';

export function SimulatorModal({
  open,
  caixinha,
  members,
  ledger,
  loans,
  raffles,
  defaultTab = 'loan',
  onClose,
}: {
  open: boolean;
  caixinha: Caixinha;
  members: Member[];
  ledger: LedgerEntry[];
  loans: Loan[];
  raffles: Raffle[];
  defaultTab?: 'loan' | 'closing';
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'loan' | 'closing'>(defaultTab);

  useEffect(() => {
    if (open) {
      setTab(defaultTab);
    }
  }, [open, defaultTab]);

  // Loan simulation
  const [loanAmount, setLoanAmount] = useState(1000);
  const [loanDate, setLoanDate] = useState(todayISO());
  const [loanQuotas, setLoanQuotas] = useState(1);

  // Closing & dropout simulation
  const [simQuotas, setSimQuotas] = useState(1);
  const [dropoutMonthsPaid, setDropoutMonthsPaid] = useState(
    Math.min(caixinha.rules.installmentCount, 6)
  );

  const rules = caixinha.rules;

  const loanCalc = useMemo(() => {
    const safeAmount = Math.max(0, loanAmount);
    const safeQuotas = Math.max(1, loanQuotas);
    const monthlyInterest = (safeAmount * rules.loanInterestRate) / 100;
    const cutoff = calculateFirstInterestDueDate(loanDate, rules);
    const minInterestTarget = safeQuotas * rules.minInterestPerQuota;
    const monthsToHitTarget =
      monthlyInterest > 0 ? Math.ceil(minInterestTarget / monthlyInterest) : 0;
    const limit = safeQuotas * rules.loanLimitPerQuota;
    const penaltyIfCancelled = (monthlyInterest * rules.scheduleCancelPenaltyRate) / 100;

    return {
      monthlyInterest,
      cutoff,
      minInterestTarget,
      monthsToHitTarget,
      limit,
      penaltyIfCancelled,
      exceedsLimit: safeAmount > limit && limit > 0,
    };
  }, [loanAmount, loanDate, loanQuotas, rules]);

  const closingLive = useMemo(() => {
    if (!open) return null;
    return calculateClosingSummary(members, ledger, loans, raffles, rules);
  }, [open, members, ledger, loans, raffles, rules]);

  const closingSim = useMemo(() => {
    const q = Math.max(1, simQuotas);
    const totalInstallmentsPerQuota = rules.installmentCount * rules.installmentAmount;
    const totalRafflesPerQuota = rules.raffleMonths.length * rules.raffleAmount;
    const minInterestPerQuota = rules.minInterestPerQuota;
    const adminFeeTotal = q * rules.adminFeePerQuota;

    // Estimated contribution per member (base without extra pool)
    const contributedBase = q * (totalInstallmentsPerQuota + minInterestPerQuota);
    const projectedMinimumNet = contributedBase - adminFeeTotal;

    // Live pool estimate if available
    const liveBasePerQuota = closingLive?.basePerQuota || 0;
    const liveExtraPerQuota = closingLive?.extraPerEligibleQuota || 0;
    const liveEstimatedNet =
      liveBasePerQuota > 0
        ? q * (liveBasePerQuota + liveExtraPerQuota) - adminFeeTotal
        : 0;

    // Dropout simulation
    const paidMonths = Math.max(0, Math.min(rules.installmentCount, dropoutMonthsPaid));
    const depositedInstallments = q * paidMonths * rules.installmentAmount;
    const dropoutRefund = depositedInstallments * (rules.dropoutRefundRate / 100);
    const dropoutRetained = Math.max(0, depositedInstallments - dropoutRefund);

    return {
      totalInstallmentsPerQuota,
      totalRafflesPerQuota,
      minInterestPerQuota,
      adminFeeTotal,
      contributedBase,
      projectedMinimumNet,
      liveBasePerQuota,
      liveExtraPerQuota,
      liveEstimatedNet,
      depositedInstallments,
      dropoutRefund,
      dropoutRetained,
    };
  }, [simQuotas, dropoutMonthsPaid, rules, closingLive]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Simulador rápido"
      subtitle="Simulação apenas para consulta — nada é salvo na caixinha."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('loan')}
            className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'loan'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Empréstimo
          </button>
          <button
            type="button"
            onClick={() => setTab('closing')}
            className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === 'closing'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Fechamento e desistência
          </button>
        </div>

        {tab === 'loan' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  step="50"
                  min="1"
                  value={loanAmount || ''}
                  onChange={(e) => setLoanAmount(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Data prevista
                </label>
                <input
                  type="date"
                  value={loanDate}
                  onChange={(e) => setLoanDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Suas cotas
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={loanQuotas}
                  onChange={(e) => setLoanQuotas(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            {loanCalc.exceedsLimit && (
              <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
                Atenção: este valor ultrapassa o limite configurado de{' '}
                <strong className="font-mono">{formatBRL(loanCalc.limit)}</strong> para {loanQuotas}{' '}
                {loanQuotas === 1 ? 'cota' : 'cotas'}.
              </div>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Juros mensal ({rules.loanInterestRate}%):
                </span>
                <span className="font-mono text-sm font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                  {formatBRL(loanCalc.monthlyInterest)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">1º vencimento de juros:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatDateBR(loanCalc.cutoff.dueDate)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200/70 dark:border-slate-800 pb-2">
                {loanCalc.cutoff.cutoffApplied === 'shifted_next_month'
                  ? `Após o dia de corte (${rules.loanCutoffDay}): o 1º juro pula para ${MONTH_NAMES[loanCalc.cutoff.targetMonth - 1]}/${loanCalc.cutoff.targetYear}.`
                  : loanCalc.cutoff.cutoffApplied === 'exception_month'
                    ? `Mês de exceção (${MONTH_NAMES[rules.loanCutoffExceptionMonth - 1]}): vence no próximo mês mesmo após o dia ${rules.loanCutoffDay}.`
                    : `Até o dia de corte (${rules.loanCutoffDay}): o 1º juro vence no mês seguinte.`}
              </div>
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-slate-600 dark:text-slate-400">
                  Meta mínima de juros ({loanQuotas} {loanQuotas === 1 ? 'cota' : 'cotas'}):
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatBRL(loanCalc.minInterestTarget)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Meses pagando juros para bater a meta:
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {loanCalc.monthsToHitTarget > 0
                    ? `${loanCalc.monthsToHitTarget} ${loanCalc.monthsToHitTarget === 1 ? 'mês' : 'meses'}`
                    : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Multa se agendar e desistir ({rules.scheduleCancelPenaltyRate}%):
                </span>
                <span className="font-mono text-amber-700 dark:text-amber-400 font-medium tabular-nums">
                  {formatBRL(loanCalc.penaltyIfCancelled)}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Quantidade de cotas
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={simQuotas}
                  onChange={(e) => setSimQuotas(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Mensalidades pagas (desistência)
                </label>
                <input
                  type="number"
                  min="0"
                  max={rules.installmentCount}
                  value={dropoutMonthsPaid}
                  onChange={(e) =>
                    setDropoutMonthsPaid(
                      Math.max(0, Math.min(rules.installmentCount, Number(e.target.value) || 0))
                    )
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-4 space-y-2.5 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                Estimativa no fechamento ({simQuotas} {simQuotas === 1 ? 'cota' : 'cotas'})
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Mensalidades ({rules.installmentCount}× {formatBRL(rules.installmentAmount)}):
                </span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatBRL(simQuotas * closingSim.totalInstallmentsPerQuota)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Meta mínima de juros:
                </span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatBRL(simQuotas * closingSim.minInterestPerQuota)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Taxa de administração ({formatBRL(rules.adminFeePerQuota)}/cota):
                </span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  -{formatBRL(closingSim.adminFeeTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  Piso estimado (sem extras/rifas):
                </span>
                <span className="font-mono text-sm font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                  {formatBRL(closingSim.projectedMinimumNet)}
                </span>
              </div>
              {closingSim.liveBasePerQuota > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">
                    Projeção pelo bolo atual ({closingLive?.totalActiveQuotas} cotas):
                  </span>
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatBRL(closingSim.liveEstimatedNet)}
                  </span>
                </div>
              )}
              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                O valor final costuma aumentar com o rateio líquido das rifas, juros extras de
                empréstimos, multas e eventuais descontos de quem não atingiu a meta.
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 p-4 space-y-2 text-xs">
              <div className="font-semibold text-amber-900 dark:text-amber-200">
                Simulação de desistência ({rules.dropoutRefundRate}% de retorno)
              </div>
              <div className="flex items-center justify-between">
                <span className="text-amber-900/80 dark:text-amber-300/80">
                  Mensalidades depositadas ({dropoutMonthsPaid} meses):
                </span>
                <span className="font-mono tabular-nums text-amber-950 dark:text-amber-100">
                  {formatBRL(closingSim.depositedInstallments)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-amber-900/80 dark:text-amber-300/80">Valor devolvido:</span>
                <span className="font-mono font-bold tabular-nums text-amber-950 dark:text-amber-100">
                  {formatBRL(closingSim.dropoutRefund)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-amber-900/80 dark:text-amber-300/80">Retido para o grupo:</span>
                <span className="font-mono tabular-nums text-amber-900 dark:text-amber-200">
                  {formatBRL(closingSim.dropoutRetained)}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <Calculator className="w-3.5 h-3.5" />
            Usa as regras atuais de {caixinha.name}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </Modal>
  );
}
