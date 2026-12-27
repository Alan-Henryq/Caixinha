import { useMemo, useState } from 'react';
import { Award, Plus, Ticket } from 'lucide-react';
import { Caixinha, Member, PrizeMode, Raffle, RaffleKind, RaffleWinner } from '../types';
import { formatBRL, formatDateBR, MONTH_NAMES, todayISO } from '../lib/finance';
import { Modal } from './Modal';

export function RafflesView({
  caixinha,
  isAdminView,
  canManageRaffles,
  members,
  raffles,
  onCreateRaffle,
  onAddWinner,
}: {
  caixinha: Caixinha;
  isAdminView: boolean;
  canManageRaffles: boolean;
  members: Member[];
  raffles: Raffle[];
  onCreateRaffle: (input: {
    title: string;
    kind: RaffleKind;
    month: number;
    year: number;
    ticketAmount: number;
    totalCollected: number;
    prizeMode: PrizeMode;
    prizeConfigValue: number;
    objectDescription?: string;
    generateChargesForActive: boolean;
  }) => Promise<void>;
  onAddWinner: (raffle: Raffle, winner: RaffleWinner) => Promise<void>;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [winnerTarget, setWinnerTarget] = useState<Raffle | null>(null);
  const [saving, setSaving] = useState(false);

  // Create form
  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members]
  );
  const totalQuotas = useMemo(
    () => activeMembers.reduce((s, m) => s + m.quotas, 0),
    [activeMembers]
  );
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<RaffleKind>('scheduled');
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [ticketAmount, setTicketAmount] = useState(caixinha.rules.raffleAmount);
  const [totalCollected, setTotalCollected] = useState(
    caixinha.rules.raffleAmount * Math.max(1, totalQuotas)
  );
  const [prizeMode, setPrizeMode] = useState<PrizeMode>('fixed');
  const [prizeValue, setPrizeValue] = useState(100);
  const [objectDesc, setObjectDesc] = useState('');
  const [generateCharges, setGenerateCharges] = useState(false);

  // Winner form (apenas quem AINDA NÃO ganhou no ciclo!)
  const eligibleMembers = useMemo(
    () => activeMembers.filter((m) => !m.hasWonRaffle),
    [activeMembers]
  );
  const [winnerMemberId, setWinnerMemberId] = useState('');
  const [winnerPrize, setWinnerPrize] = useState(50);
  const [winnerDate, setWinnerDate] = useState(todayISO());
  const [paidViaPix, setPaidViaPix] = useState(true);
  const [winnerNotes, setWinnerNotes] = useState('');

  const previewPrizePool =
    prizeMode === 'object'
      ? 0
      : prizeMode === 'percent'
        ? (totalCollected * prizeValue) / 100
        : prizeValue;
  const previewNet = Math.max(0, totalCollected - previewPrizePool);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onCreateRaffle({
        title: title.trim(),
        kind,
        month,
        year: caixinha.year,
        ticketAmount,
        totalCollected,
        prizeMode,
        prizeConfigValue: prizeValue,
        objectDescription: objectDesc,
        generateChargesForActive: generateCharges,
      });
      setCreateOpen(false);
      setTitle('');
      setObjectDesc('');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddWinner(e: React.FormEvent) {
    e.preventDefault();
    if (!winnerTarget) return;
    const member = eligibleMembers.find((m) => m.id === winnerMemberId) || eligibleMembers[0];
    if (!member) return;
    setSaving(true);
    try {
      await onAddWinner(winnerTarget, {
        memberId: member.id,
        memberName: member.name,
        prizeAmount: winnerTarget.prizeMode === 'object' ? 0 : winnerPrize,
        drawnDate: winnerDate,
        paidViaPix,
        notes: winnerNotes.trim(),
      });
      setWinnerTarget(null);
      setWinnerNotes('');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Rifas e sorteios
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Registre o valor arrecadado, a fatia de prêmios e os ganhadores manuais (quem já ganhou não repete no ciclo).
          </p>
        </div>
        {isAdminView && canManageRaffles && (
          <button
            onClick={() => {
              setTicketAmount(caixinha.rules.raffleAmount);
              setTotalCollected(caixinha.rules.raffleAmount * Math.max(1, totalQuotas));
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nova rifa / sorteio
          </button>
        )}
      </div>

      {isAdminView && (
        <div className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span>
            Elegíveis para os próximos sorteios:{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {eligibleMembers.length}
            </strong>{' '}
            de {activeMembers.length} participantes ativos
          </span>
          <span>
            Já sorteados no ciclo:{' '}
            <strong className="font-mono text-teal-700 dark:text-teal-400">
              {activeMembers.length - eligibleMembers.length}
            </strong>
          </span>
        </div>
      )}

      {raffles.length === 0 ? (
        <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">
          <Ticket className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Nenhuma rifa ou sorteio registrado ainda.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {raffles.map((r) => (
            <div
              key={r.id}
              className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {r.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {MONTH_NAMES[r.month - 1]}/{r.year} ·{' '}
                    {r.kind === 'scheduled' ? 'Rifa programada' : 'Rifa extra'} ·{' '}
                    {formatBRL(r.ticketAmount)}/cota
                  </p>
                </div>
                <span className="text-xs font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap">
                  {r.winners.length > 0 ? `${r.winners.length} sorteado(s)` : 'Em aberto'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Arrecadado</p>
                  <p className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                    {formatBRL(r.totalCollected)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Prêmios</p>
                  <p className="font-mono text-sm font-semibold tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                    {r.prizeMode === 'object' ? 'Objeto' : formatBRL(r.totalPrizePool)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Vai p/ bolo geral</p>
                  <p className="font-mono text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {formatBRL(r.netToGeneralPool)}
                  </p>
                </div>
              </div>

              {r.winners.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Ganhadores registrados
                  </p>
                  {r.winners.map((w, idx) => (
                    <div
                      key={`${w.memberId}_${idx}`}
                      className="flex items-center justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800/70 last:border-0"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                        <Award className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                        {w.memberName}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {formatBRL(w.prizeAmount)} · {formatDateBR(w.drawnDate)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {isAdminView && canManageRaffles && (
                <div className="mt-auto">
                  <button
                    onClick={() => {
                      setWinnerTarget(r);
                      setWinnerMemberId(eligibleMembers[0]?.id || '');
                      setWinnerPrize(
                        r.prizeMode === 'object'
                          ? 0
                          : Math.max(0, Number(((r.totalPrizePool || 100) / Math.max(1, r.winners.length + 1)).toFixed(2)))
                      );
                    }}
                    disabled={eligibleMembers.length === 0}
                    className="w-full px-3.5 py-2 text-xs font-semibold rounded-lg border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 disabled:opacity-40 cursor-pointer"
                  >
                    {eligibleMembers.length === 0
                      ? 'Todos os ativos já foram sorteados'
                      : 'Registrar ganhador do sorteio'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal Criar Rifa */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nova rifa ou sorteio"
        subtitle="Defina a arrecadação esperada e a parte destinada a prêmios."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Título *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Rifa de Março"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Mês
              </label>
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tipo
              </label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as RaffleKind)}
                className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="scheduled">Programada</option>
                <option value="extra">Extra</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Valor/cota (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={ticketAmount}
                onChange={(e) => {
                  const val = Number(e.target.value) || 0;
                  setTicketAmount(val);
                  setTotalCollected(val * Math.max(1, totalQuotas));
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Arrecadação total
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={totalCollected}
                onChange={(e) => setTotalCollected(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Formato do prêmio
              </label>
              <select
                value={prizeMode}
                onChange={(e) => setPrizeMode(e.target.value as PrizeMode)}
                className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="fixed">Valor fixo em dinheiro (R$)</option>
                <option value="percent">Percentual do arrecadado (%)</option>
                <option value="object">Objeto / brinde</option>
              </select>
            </div>
            {prizeMode !== 'object' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {prizeMode === 'percent' ? 'Percentual (%)' : 'Total p/ prêmios (R$)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={prizeValue}
                  onChange={(e) => setPrizeValue(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Descrição do objeto
                </label>
                <input
                  type="text"
                  value={objectDesc}
                  onChange={(e) => setObjectDesc(e.target.value)}
                  placeholder="Ex.: Cesta de Natal"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            )}
          </div>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs flex justify-between">
            <span className="text-slate-600 dark:text-slate-400">
              Prêmios: <strong className="font-mono">{formatBRL(previewPrizePool)}</strong>
            </span>
            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
              Líquido p/ bolo geral: <strong className="font-mono">{formatBRL(previewNet)}</strong>
            </span>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={generateCharges}
              onChange={(e) => setGenerateCharges(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            Gerar cobrança automática no extrato de todos os cotistas ativos
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
            >
              Salvar rifa
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Registrar Ganhador */}
      <Modal
        open={Boolean(winnerTarget)}
        onClose={() => setWinnerTarget(null)}
        title={`Registrar ganhador — ${winnerTarget?.title || ''}`}
        subtitle="Apenas participantes que ainda não foram sorteados neste ciclo aparecem abaixo."
        maxWidth="max-w-md"
      >
        {winnerTarget && (
          <form onSubmit={handleAddWinner} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Participante sorteado
              </label>
              <select
                value={winnerMemberId}
                onChange={(e) => setWinnerMemberId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {eligibleMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.pix1Key ? `(PIX: ${m.pix1Key})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Valor do prêmio (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={winnerPrize}
                  onChange={(e) => setWinnerPrize(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Data do sorteio
                </label>
                <input
                  type="date"
                  required
                  value={winnerDate}
                  onChange={(e) => setWinnerDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={paidViaPix}
                onChange={(e) => setPaidViaPix(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              Prêmio pago via PIX
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWinnerTarget(null)}
                className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
              >
                Confirmar ganhador
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
