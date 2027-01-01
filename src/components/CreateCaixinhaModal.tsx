import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarRange } from 'lucide-react';
import {
  buildDefaultRules,
  CaixinhaRules,
  EMPTY_OFFICIAL_PIX,
  OfficialPix,
  PixKeyType,
} from '../types';
import { Modal } from './Modal';
import { DecimalInput, IntInput } from './IntInput';
import {
  formatDateBR,
  getCaixinhaCycleWarnings,
  MONTH_SHORT,
  suggestCycleDates,
} from '../lib/finance';
import {
  formatPersonName,
  formatPixKey,
  getPixPlaceholder,
  normalizePersonName,
  validatePixKey,
} from '../lib/formatters';

export function CreateCaixinhaModal({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    year: number;
    rules: CaixinhaRules;
    officialPix: OfficialPix;
  }) => Promise<void>;
}) {
  const defaultYear = new Date().getFullYear();
  const [name, setName] = useState('');
  const [year, setYear] = useState(defaultYear);
  const [rules, setRules] = useState<CaixinhaRules>(() => buildDefaultRules(defaultYear));
  const [pix, setPix] = useState<OfficialPix>({ ...EMPTY_OFFICIAL_PIX });
  const [pixError, setPixError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const cycleInfo = useMemo(() => getCaixinhaCycleWarnings(year, rules), [year, rules]);

  function applyCycleUpdate(nextYear: number, nextRules: CaixinhaRules): CaixinhaRules {
    const suggested = suggestCycleDates(nextYear, nextRules);
    return {
      ...nextRules,
      ...suggested,
    };
  }

  function handleYearChange(nextYear: number) {
    setYear(nextYear);
    setRules((prev) => applyCycleUpdate(nextYear, prev));
  }

  function handleStartMonthChange(nextStartMonth: number) {
    setRules((prev) => applyCycleUpdate(year, { ...prev, startMonth: nextStartMonth }));
  }

  function handleInstallmentCountChange(nextCount: number) {
    const safe = Math.max(1, Math.min(60, nextCount));
    setRules((prev) => applyCycleUpdate(year, { ...prev, installmentCount: safe }));
  }

  function handleDueDayChange(nextDay: number) {
    const safe = Math.min(28, Math.max(1, nextDay));
    setRules((prev) => applyCycleUpdate(year, { ...prev, dueDay: safe }));
  }

  function handleMinIntCountChange(count: number) {
    const safe = Math.max(1, Math.min(12, count));
    setRules((prev) => {
      const suggested = suggestCycleDates(year, {
        ...prev,
        minInterestInstallmentCount: safe,
      });
      return {
        ...prev,
        minInterestInstallmentCount: safe,
        minInterestDueDates: suggested.minInterestDueDates,
      };
    });
  }

  function handleAdjustDatesToCycle() {
    setRules((prev) => applyCycleUpdate(year, prev));
  }

  function toggleRaffleMonth(m: number) {
    setRules((prev) => {
      const exists = prev.raffleMonths.includes(m);
      const next = exists
        ? prev.raffleMonths.filter((x) => x !== m)
        : [...prev.raffleMonths, m].sort((a, b) => a - b);
      return { ...prev, raffleMonths: next };
    });
  }

  function applyPreset() {
    setRules(buildDefaultRules(year));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPixError('');
    if (name.trim().length < 2) {
      setError('Informe um nome com pelo menos 2 caracteres.');
      return;
    }

    const pixErr = validatePixKey(pix.key, pix.keyType, 'PIX oficial');
    if (pixErr) {
      setPixError(pixErr);
      setError(pixErr);
      return;
    }

    const finalRules: CaixinhaRules = {
      ...rules,
      minInterestDueDates: rules.minInterestDueDates.slice(0, rules.minInterestInstallmentCount),
    };
    const finalPix: OfficialPix = {
      ...pix,
      key: pix.key.trim(),
      holderName: normalizePersonName(pix.holderName || ''),
      bankName: (pix.bankName || '').trim(),
      agency: (pix.agency || '').trim(),
      account: (pix.account || '').trim(),
    };

    setError('');
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        year,
        rules: finalRules,
        officialPix: finalPix,
      });
      const fresh = buildDefaultRules(defaultYear);
      setName('');
      setYear(defaultYear);
      setRules(fresh);
      setPix({ ...EMPTY_OFFICIAL_PIX });
      setPixError('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar caixinha.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Criar nova caixinha"
      subtitle="Defina o nome, ano, mês inicial e parâmetros do ciclo. O mês inicial fica travado após a criação."
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nome da caixinha *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Caixinha Família 2027"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ano / Ciclo *
              </label>
              <IntInput
                min={2020}
                max={2100}
                required
                value={year}
                onCommit={handleYearChange}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={applyPreset}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Preencher regras padrão
          </button>
        </div>

        {/* Mensalidades */}
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Cotas e mensalidades
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Nº de parcelas
              </label>
              <IntInput
                min={1}
                max={60}
                value={rules.installmentCount}
                onCommit={handleInstallmentCountChange}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Valor mensal (R$)
              </label>
              <DecimalInput
                min={1}
                value={rules.installmentAmount}
                onCommit={(next) => setRules((prev) => ({ ...prev, installmentAmount: next }))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Mês inicial *
              </label>
              <select
                value={rules.startMonth}
                onChange={(e) => handleStartMonthChange(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {MONTH_SHORT.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Dia vencimento
              </label>
              <IntInput
                min={1}
                max={28}
                value={rules.dueDay}
                onCommit={handleDueDayChange}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Juros atraso (%)
              </label>
              <DecimalInput
                min={0}
                max={100}
                value={rules.lateInterestRate}
                onCommit={(next) => setRules((prev) => ({ ...prev, lateInterestRate: next }))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="mt-3 p-3 rounded-lg border border-teal-200 dark:border-teal-900/70 bg-teal-50/70 dark:bg-teal-950/30 flex items-start gap-2.5 text-xs text-teal-900 dark:text-teal-200">
            <CalendarRange className="w-4 h-4 shrink-0 mt-0.5 text-teal-700 dark:text-teal-400" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                Período das mensalidades: {cycleInfo.period.label} ({cycleInfo.period.installmentCount}{' '}
                {cycleInfo.period.installmentCount === 1 ? 'parcela' : 'parcelas'})
              </p>
              <p className="text-teal-800/80 dark:text-teal-300/80">
                1ª parcela em {formatDateBR(cycleInfo.firstDueDate)} · Última em{' '}
                {formatDateBR(cycleInfo.lastDueDate)}. O mês inicial só pode ser definido aqui na
                criação; ao alterá-lo, o corte de juros, a meta e o fechamento são ajustados
                automaticamente.
              </p>
            </div>
          </div>

          {cycleInfo.warnings.length > 0 && (
            <div className="mt-3 p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-1">
                    <p className="font-semibold">Atenção: datas fora do ciclo da caixinha</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-amber-800 dark:text-amber-300">
                      {cycleInfo.warnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAdjustDatesToCycle}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-400 dark:border-amber-700 bg-white dark:bg-amber-950 text-amber-900 dark:text-amber-200 font-medium whitespace-nowrap shrink-0 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
                >
                  Ajustar datas
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Meta de Juros */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Meta mínima de juros obrigatórios (para quem não emprestar)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Valor mínimo por cota (R$)
              </label>
              <DecimalInput
                min={0}
                value={rules.minInterestPerQuota}
                onCommit={(next) => setRules((prev) => ({ ...prev, minInterestPerQuota: next }))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Nº de parcelas (livre)
              </label>
              <IntInput
                min={1}
                max={12}
                value={rules.minInterestInstallmentCount}
                onCommit={handleMinIntCountChange}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Array.from({ length: rules.minInterestInstallmentCount }).map((_, i) => (
              <div key={i}>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Venc. parcela {i + 1}
                </label>
                <input
                  type="date"
                  value={rules.minInterestDueDates[i] || `${year}-06-02`}
                  onChange={(e) => {
                    const next = [...rules.minInterestDueDates];
                    next[i] = e.target.value;
                    setRules({ ...rules, minInterestDueDates: next });
                  }}
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Empréstimos */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Empréstimos e agendamentos
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Taxa mensal (%)
              </label>
              <DecimalInput
                min={0}
                max={100}
                value={rules.loanInterestRate}
                onCommit={(next) => setRules((prev) => ({ ...prev, loanInterestRate: next }))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Limite / cota (R$)
              </label>
              <DecimalInput
                min={0}
                value={rules.loanLimitPerQuota}
                onCommit={(next) => setRules((prev) => ({ ...prev, loanLimitPerQuota: next }))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Dia de corte
              </label>
              <IntInput
                min={1}
                max={30}
                value={rules.loanCutoffDay}
                onCommit={(next) => setRules((prev) => ({ ...prev, loanCutoffDay: next }))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Mês exceção
              </label>
              <select
                value={rules.loanCutoffExceptionMonth}
                onChange={(e) =>
                  setRules({ ...rules, loanCutoffExceptionMonth: Number(e.target.value) })
                }
                className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value={0}>Nenhum</option>
                {MONTH_SHORT.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Multa desist. (%)
              </label>
              <DecimalInput
                min={0}
                max={100}
                value={rules.scheduleCancelPenaltyRate}
                onCommit={(next) =>
                  setRules((prev) => ({ ...prev, scheduleCancelPenaltyRate: next }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <label className="mt-3 inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={rules.allowThirdPartyLoans}
              onChange={(e) => setRules({ ...rules, allowThirdPartyLoans: e.target.checked })}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            Permitir empréstimos para terceiros (sob responsabilidade do cotista)
          </label>
        </div>

        {/* Rifas */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Rifas programadas
            </h3>
            <div className="w-40">
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Valor por cota (R$)
              </label>
              <DecimalInput
                min={0}
                value={rules.raffleAmount}
                onCommit={(next) => setRules((prev) => ({ ...prev, raffleAmount: next }))}
                className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MONTH_SHORT.map((m, idx) => {
              const monthNum = idx + 1;
              const active = rules.raffleMonths.includes(monthNum);
              return (
                <button
                  type="button"
                  key={m}
                  onClick={() => toggleRaffleMonth(monthNum)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-700 border-teal-700 text-white'
                      : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-teal-600'
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>
        </div>

        {/* Desistência, Administração e Datas */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Desistência, administração e fechamento
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Meses p/ desligar
              </label>
              <IntInput
                min={1}
                max={12}
                value={rules.dropoutDelayMonths}
                onCommit={(next) => setRules((prev) => ({ ...prev, dropoutDelayMonths: next }))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Retorno desist. (%)
              </label>
              <DecimalInput
                min={0}
                max={100}
                value={rules.dropoutRefundRate}
                onCommit={(next) => setRules((prev) => ({ ...prev, dropoutRefundRate: next }))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Taxa admin/cota (R$)
              </label>
              <DecimalInput
                min={0}
                value={rules.adminFeePerQuota}
                onCommit={(next) => setRules((prev) => ({ ...prev, adminFeePerQuota: next }))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Data quitação
              </label>
              <input
                type="date"
                value={rules.settlementDate}
                onChange={(e) => setRules({ ...rules, settlementDate: e.target.value })}
                className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Data abertura
              </label>
              <input
                type="date"
                value={rules.openingDate}
                onChange={(e) => setRules({ ...rules, openingDate: e.target.value })}
                className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
        </div>

        {/* PIX oficial (opcional na criação) */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
            PIX oficial de recebimento (opcional agora)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            O Administrador responsável poderá preencher ou alterar depois.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Tipo da chave
              </label>
              <select
                value={pix.keyType}
                onChange={(e) => {
                  const nextType = e.target.value as PixKeyType;
                  setPix((prev) => ({
                    ...prev,
                    keyType: nextType,
                    key: formatPixKey(prev.key, nextType),
                  }));
                  setPixError('');
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="random">Chave aleatória</option>
                <option value="cpf">CPF / CNPJ</option>
                <option value="email">E-mail</option>
                <option value="phone">Celular</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Chave PIX
              </label>
              <input
                type="text"
                inputMode={
                  pix.keyType === 'cpf'
                    ? 'numeric'
                    : pix.keyType === 'phone'
                      ? 'tel'
                      : pix.keyType === 'email'
                        ? 'email'
                        : 'text'
                }
                placeholder={getPixPlaceholder(pix.keyType)}
                value={pix.key}
                onChange={(e) => {
                  setPix({ ...pix, key: formatPixKey(e.target.value, pix.keyType) });
                  setPixError('');
                }}
                className={`w-full px-3 py-2 text-sm font-mono rounded-lg border bg-white dark:bg-slate-950 ${
                  pixError
                    ? 'border-red-400 dark:border-red-700'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Titular
              </label>
              <input
                type="text"
                placeholder="Nome completo do titular"
                value={pix.holderName}
                onChange={(e) => setPix({ ...pix, holderName: formatPersonName(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Banco
              </label>
              <input
                type="text"
                placeholder="Nome do banco"
                value={pix.bankName}
                onChange={(e) => setPix({ ...pix, bankName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Agência
                </label>
                <input
                  type="text"
                  maxLength={30}
                  placeholder="Ex.: 0001"
                  value={pix.agency}
                  onChange={(e) => setPix({ ...pix, agency: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Conta
                </label>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="Ex.: 12345-6"
                  value={pix.account}
                  onChange={(e) => setPix({ ...pix, account: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
          </div>
          {pixError && (
            <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{pixError}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Criando...' : 'Criar caixinha'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
