import { useMemo, useState } from 'react';
import { Calculator, Lock, Share2 } from 'lucide-react';
import { Caixinha, LedgerEntry, Loan, Member, Raffle } from '../types';
import { calculateClosingSummary, formatBRL, formatDateBR } from '../lib/finance';
import { ConfirmModal } from './Modal';
import { ShareMessageModal } from './ShareMessageModal';

export function ClosingView({
  caixinha,
  isAdminView,
  canCloseCycle,
  members,
  ledger,
  loans,
  raffles,
  onCloseCycle,
  onOpenSimulator,
  onNotify,
}: {
  caixinha: Caixinha;
  isAdminView: boolean;
  canCloseCycle: boolean;
  members: Member[];
  ledger: LedgerEntry[];
  loans: Loan[];
  raffles: Raffle[];
  onCloseCycle: () => Promise<void>;
  onOpenSimulator?: () => void;
  onNotify: (msg: string) => void;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const summary = useMemo(
    () => calculateClosingSummary(members, ledger, loans, raffles, caixinha.rules),
    [members, ledger, loans, raffles, caixinha.rules]
  );

  const summaryMessage = useMemo(() => {
    const lines = [
      `*Resumo de Fechamento — ${caixinha.name} (${caixinha.year})*`,
      `Quitação: ${formatDateBR(caixinha.rules.settlementDate)} | Abertura: ${formatDateBR(caixinha.rules.openingDate)}`,
      `Cotas ativas: ${summary.totalActiveQuotas}`,
      `Bolo geral: ${formatBRL(summary.generalPool)}`,
      `Valor base por cota: ${formatBRL(summary.basePerQuota)}`,
      `Fundo extra (faltantes da meta): ${formatBRL(summary.totalMinInterestMissing)}`,
      `Rateio extra por cota em dia: ${formatBRL(summary.extraPerEligibleQuota)}`,
      `Taxa admin total: ${formatBRL(summary.totalAdminFeePool)}`,
      ...(summary.totalWaived > 0
        ? [`Débitos perdoados (auditados): ${formatBRL(summary.totalWaived)}`]
        : []),
      '',
      '*Previsão líquida por participante:*',
      ...summary.rows.map(
        (r) =>
          `• ${r.memberName} (${r.quotas} ${r.quotas === 1 ? 'cota' : 'cotas'}): ${formatBRL(r.netPayout)}${
            r.minInterestMissing > 0 ? ` [desc. meta: ${formatBRL(r.minInterestMissing)}]` : ''
          }`
      ),
    ];
    return lines.join('\n');
  }, [caixinha, summary]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Fechamento e abertura da caixinha
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Quitação até {formatDateBR(caixinha.rules.settlementDate)} · Abertura em{' '}
            {formatDateBR(caixinha.rules.openingDate)} · Taxa admin: {formatBRL(caixinha.rules.adminFeePerQuota)}/cota
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenSimulator && (
            <button
              type="button"
              onClick={onOpenSimulator}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5" />
              Simulador
            </button>
          )}
          {isAdminView && (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Compartilhar resumo
            </button>
          )}
          {isAdminView && canCloseCycle && caixinha.status === 'active' && (
            <button
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Encerrar ciclo
            </button>
          )}
        </div>
      </div>

      {/* KPIs do Fechamento */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Bolo geral acumulado</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatBRL(summary.generalPool)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.totalActiveQuotas} cotas ativas
          </p>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Valor base por cota</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatBRL(summary.basePerQuota)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Inclui admins com cotas
          </p>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Rateio extra (adimplentes)</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400">
            {formatBRL(summary.extraPerEligibleQuota)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Fundo: {formatBRL(summary.totalMinInterestMissing)} ÷ {summary.eligibleExtraQuotas} cotas
          </p>
        </div>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Taxa de administração</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatBRL(summary.totalAdminFeePool)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.adminCount > 0
              ? `${formatBRL(summary.feePerAdmin)} para cada admin (${summary.adminCount})`
              : 'Sem administrador vinculado'}
          </p>
        </div>
      </div>

      {/* Explicação curta da regra */}
      <div className="px-5 py-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
        <strong className="text-slate-800 dark:text-slate-200">Como o rateio é calculado:</strong>{' '}
        todos os cotistas ativos entram no valor base por cota. Quem não atingiu a meta mínima de juros
        tem descontado <strong>apenas a diferença restante</strong> (ex.: pagou R$ 200 de R$ 400 → desconta R$ 200),
        e a soma desses descontos é dividida igualmente <strong>somente entre as cotas 100% em dia</strong>.
        Rifas não pagas e empréstimos/juros em aberto também são abatidos automaticamente.
      </div>

      {summary.totalWaived > 0 && (
        <div className="px-5 py-3 rounded-xl border border-violet-200 dark:border-violet-900/60 bg-violet-50/70 dark:bg-violet-950/30 text-xs text-violet-900 dark:text-violet-200">
          <strong>Transparência — débitos perdoados no ciclo:</strong>{' '}
          <span className="font-mono font-semibold tabular-nums">
            {formatBRL(summary.totalWaived)}
          </span>
          . Esses valores saíram das pendências, mas <strong>não entram como dinheiro pago no bolo geral</strong>.
        </div>
      )}

      {/* Tabela individual */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                <th className="py-3 px-4 font-medium">Participante</th>
                <th className="py-3 px-4 font-medium text-right">Cotas</th>
                <th className="py-3 px-4 font-medium text-right">Base</th>
                <th className="py-3 px-4 font-medium text-right">Extra em dia</th>
                <th className="py-3 px-4 font-medium text-right">Desc. meta</th>
                <th className="py-3 px-4 font-medium text-right">Rifas/Empr./Multas</th>
                <th className="py-3 px-4 font-medium text-right">Taxa admin</th>
                <th className="py-3 px-4 font-medium text-right">Líquido a receber</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {summary.rows.map((row) => {
                const otherDebt =
                  row.rafflesOpen + row.loanPrincipalOpen + row.loanInterestOpen + row.penaltiesOpen;
                return (
                  <tr key={row.memberId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {row.memberName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {row.status === 'active'
                          ? row.isFullyInOrder
                            ? '100% em dia (recebe extra)'
                            : 'Com pendências'
                          : row.status === 'withdrawn'
                            ? `Desistente (${caixinha.rules.dropoutRefundRate}% retorno)`
                            : 'Desligado'}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-right">
                      {row.quotas}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-slate-700 dark:text-slate-300">
                      {row.status === 'active'
                        ? formatBRL(row.baseShare)
                        : formatBRL(row.dropoutRefund)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-teal-700 dark:text-teal-400">
                      {row.extraShare > 0 ? `+${formatBRL(row.extraShare)}` : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-amber-700 dark:text-amber-400">
                      {row.minInterestMissing > 0 ? `-${formatBRL(row.minInterestMissing)}` : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-red-700 dark:text-red-400">
                      {otherDebt > 0 ? `-${formatBRL(otherDebt)}` : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-slate-600 dark:text-slate-400">
                      {row.adminFee > 0 ? `-${formatBRL(row.adminFee)}` : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-sm font-bold tabular-nums text-right text-slate-900 dark:text-white">
                      {formatBRL(row.netPayout)}
                    </td>
                  </tr>
                );
              })}
              {summary.rows.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    Cadastre participantes para visualizar a simulação do fechamento.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="Encerrar ciclo da caixinha"
        message={`Ao encerrar "${caixinha.name}", o ciclo ficará marcado como fechado para consulta histórica. Você poderá continuar acessando os extratos e criar uma nova caixinha para o próximo ano.`}
        confirmLabel="Encerrar ciclo"
        onClose={() => setConfirmOpen(false)}
        onConfirm={async () => {
          await onCloseCycle();
          setConfirmOpen(false);
        }}
      />

      <ShareMessageModal
        open={shareOpen}
        title="Compartilhar resumo de fechamento"
        subtitle="Edite o texto se quiser e envie ou copie para o aplicativo que preferir."
        initialText={summaryMessage}
        onClose={() => setShareOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
}
