import { useState } from 'react';
import {
  buildDefaultRules,
  CaixinhaRules,
  EMPTY_OFFICIAL_PIX,
  OfficialPix,
  PixKeyType,
} from '../types';
import { Modal } from './Modal';
import { buildIsoDate, MONTH_SHORT } from '../lib/finance';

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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function handleYearChange(nextYear: number) {
    setYear(nextYear);
    setRules((prev) => ({
      ...prev,
      settlementDate: `${nextYear}-12-03`,
      openingDate: `${nextYear}-12-04`,
      minInterestDueDates: prev.minInterestDueDates.map((d) =>
        d.replace(/^\d{4}/, String(nextYear))
      ),
    }));
  }

  function handleMinIntCountChange(count: number) {
    const safe = Math.max(1, Math.min(12, count));
    const dates: string[] = [];
    for (let i = 0; i < safe; i++) {
      const m = Math.min(12, Math.max(1, Math.round(((i + 1) * 12) / safe)));
      dates.push(rules.minInterestDueDates[i] || buildIsoDate(year, m, rules.dueDay));
    }
    setRules((prev) => ({
      ...prev,
      minInterestInstallmentCount: safe,
      minInterestDueDates: dates,
    }));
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
    if (name.trim().length < 2) {
      setError('Informe um nome com pelo menos 2 caracteres.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        year,
        rules: {
          ...rules,
          minInterestDueDates: rules.minInterestDueDates.slice(
            0,
            rules.minInterestInstallmentCount
          ),
        },
        officialPix: pix,
      });
      setName('');
      setPix({ ...EMPTY_OFFICIAL_PIX });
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
      subtitle="Defina o nome, ano e parâmetros iniciais. Tudo poderá ser editado depois."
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
              <input
                type="number"
                min={2020}
                max={2100}
                required
                value={year}
                onChange={(e) => handleYearChange(Number(e.target.value) || defaultYear)}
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
              <input
                type="number"
                min={1}
                max={60}
                value={rules.installmentCount}
                onChange={(e) =>
                  setRules({ ...rules, installmentCount: Math.max(1, Number(e.target.value) || 1) })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Valor mensal (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min={1}
                value={rules.installmentAmount}
                onChange={(e) =>
                  setRules({ ...rules, installmentAmount: Math.max(1, Number(e.target.value) || 1) })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Mês inicial
              </label>
              <select
                value={rules.startMonth}
                onChange={(e) => setRules({ ...rules, startMonth: Number(e.target.value) })}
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
              <input
                type="number"
                min={1}
                max={28}
                value={rules.dueDay}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    dueDay: Math.min(28, Math.max(1, Number(e.target.value) || 1)),
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Juros atraso (%)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={rules.lateInterestRate}
                onChange={(e) =>
                  setRules({ ...rules, lateInterestRate: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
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
              <input
                type="number"
                step="0.01"
                min={0}
                value={rules.minInterestPerQuota}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    minInterestPerQuota: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Nº de parcelas (livre)
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={rules.minInterestInstallmentCount}
                onChange={(e) => handleMinIntCountChange(Number(e.target.value) || 1)}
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
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={rules.loanInterestRate}
                onChange={(e) =>
                  setRules({ ...rules, loanInterestRate: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Limite / cota (R$)
              </label>
              <input
                type="number"
                step="10"
                min={0}
                value={rules.loanLimitPerQuota}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    loanLimitPerQuota: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Dia de corte
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={rules.loanCutoffDay}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    loanCutoffDay: Math.min(30, Math.max(1, Number(e.target.value) || 25)),
                  })
                }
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
              <input
                type="number"
                min={0}
                max={100}
                value={rules.scheduleCancelPenaltyRate}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    scheduleCancelPenaltyRate: Math.max(0, Number(e.target.value) || 0),
                  })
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
              <input
                type="number"
                step="0.01"
                min={0}
                value={rules.raffleAmount}
                onChange={(e) =>
                  setRules({ ...rules, raffleAmount: Math.max(0, Number(e.target.value) || 0) })
                }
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
              <input
                type="number"
                min={1}
                max={12}
                value={rules.dropoutDelayMonths}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    dropoutDelayMonths: Math.max(1, Number(e.target.value) || 2),
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Retorno desist. (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={rules.dropoutRefundRate}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    dropoutRefundRate: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Taxa admin/cota (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={rules.adminFeePerQuota}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    adminFeePerQuota: Math.max(0, Number(e.target.value) || 0),
                  })
                }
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
            <select
              value={pix.keyType}
              onChange={(e) => setPix({ ...pix, keyType: e.target.value as PixKeyType })}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="random">Chave aleatória</option>
              <option value="cpf">CPF / CNPJ</option>
              <option value="email">E-mail</option>
              <option value="phone">Celular</option>
            </select>
            <input
              type="text"
              placeholder="Chave PIX"
              value={pix.key}
              onChange={(e) => setPix({ ...pix, key: e.target.value })}
              className="sm:col-span-2 px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="text"
              placeholder="Nome do titular"
              value={pix.holderName}
              onChange={(e) => setPix({ ...pix, holderName: e.target.value })}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="text"
              placeholder="Banco"
              value={pix.bankName}
              onChange={(e) => setPix({ ...pix, bankName: e.target.value })}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="text"
              placeholder="Agência / Conta"
              value={pix.account}
              onChange={(e) => setPix({ ...pix, account: e.target.value })}
              className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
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
