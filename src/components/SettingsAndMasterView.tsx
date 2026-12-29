import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarRange, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import {
  AdminPermissions,
  Caixinha,
  CaixinhaRules,
  DEFAULT_FORGIVE_PERMISSIONS,
  JoinRequest,
  LedgerType,
  MemberRole,
  Membership,
  OfficialPix,
  PixKeyType,
  UserProfile,
} from '../types';
import {
  buildIsoDate,
  formatCaixinhaLabel,
  formatDateBR,
  getCaixinhaCycleWarnings,
  MONTH_NAMES,
  MONTH_SHORT,
  suggestCycleDates,
} from '../lib/finance';
import { ConfirmModal } from './Modal';
import { JoinRequestsPanel } from './JoinRequestsPanel';
import { UserManagementPanel } from './UserManagementPanel';
import { ResetRequest, SystemResetPanel } from './SystemResetPanel';
import {
  formatPersonName,
  formatPixKey,
  getPixPlaceholder,
  normalizeEmailInput,
  normalizePersonName,
  validateEmailField,
  validatePixKey,
} from '../lib/formatters';

export function SettingsView({
  caixinha,
  canEditRules,
  canEditPix,
  isMaster,
  onSave,
  onDeleteCaixinha,
}: {
  caixinha: Caixinha;
  canEditRules: boolean;
  canEditPix: boolean;
  isMaster: boolean;
  onSave: (payload: {
    name?: string;
    year?: number;
    rules?: CaixinhaRules;
    officialPix?: OfficialPix;
  }) => Promise<void>;
  onDeleteCaixinha: () => Promise<void>;
}) {
  const [name, setName] = useState(caixinha.name);
  const [year, setYear] = useState(caixinha.year);
  const [rules, setRules] = useState<CaixinhaRules>(caixinha.rules);
  const [pix, setPix] = useState<OfficialPix>(caixinha.officialPix);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setName(caixinha.name);
    setYear(caixinha.year);
    setRules(caixinha.rules);
    setPix({
      ...caixinha.officialPix,
      key: formatPixKey(caixinha.officialPix.key || '', caixinha.officialPix.keyType),
      holderName: formatPersonName(caixinha.officialPix.holderName || ''),
    });
    setFormError('');
  }, [caixinha]);

  const cycleInfo = useMemo(() => getCaixinhaCycleWarnings(year, rules), [year, rules]);

  function handleMinIntCountChange(count: number) {
    const safe = Math.max(1, Math.min(12, count));
    const dates: string[] = [];
    const suggested = suggestCycleDates(year, {
      ...rules,
      minInterestInstallmentCount: safe,
    });
    for (let i = 0; i < safe; i++) {
      dates.push(rules.minInterestDueDates[i] || suggested.minInterestDueDates[i] || buildIsoDate(year, 6, rules.dueDay));
    }
    setRules({ ...rules, minInterestInstallmentCount: safe, minInterestDueDates: dates });
  }

  function handleAdjustDatesToCycle() {
    const suggested = suggestCycleDates(year, rules);
    setRules({ ...rules, ...suggested });
  }

  function toggleRaffleMonth(m: number) {
    const exists = rules.raffleMonths.includes(m);
    const next = exists
      ? rules.raffleMonths.filter((x) => x !== m)
      : [...rules.raffleMonths, m].sort((a, b) => a - b);
    setRules({ ...rules, raffleMonths: next });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (canEditPix) {
      const pixErr = validatePixKey(pix.key, pix.keyType, 'PIX oficial');
      if (pixErr) {
        setFormError(pixErr);
        return;
      }
    }
    setSaving(true);
    try {
      const payload: Parameters<typeof onSave>[0] = {};
      if (canEditRules) {
        payload.name = name.trim();
        payload.year = year;
        payload.rules = {
          ...rules,
          minInterestDueDates: rules.minInterestDueDates.slice(0, rules.minInterestInstallmentCount),
        };
      }
      if (canEditPix) {
        payload.officialPix = {
          ...pix,
          key: pix.key.trim(),
          holderName: normalizePersonName(pix.holderName || ''),
        };
      }
      await onSave(payload);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Configurações da caixinha
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Ajuste o nome, as regras financeiras e a chave PIX oficial de recebimento.
        </p>
      </div>

      {/* PIX Oficial */}
      <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              PIX oficial e conta para depósito
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Exibido em destaque para todos os participantes com botão de copiar.
            </p>
          </div>
          {!canEditPix && (
            <span className="text-xs text-amber-700 dark:text-amber-400">Somente leitura</span>
          )}
        </div>
        {formError && (
          <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
            {formError}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Tipo da chave</label>
            <select
              disabled={!canEditPix}
              value={pix.keyType}
              onChange={(e) => {
                const nextType = e.target.value as PixKeyType;
                setPix({ ...pix, keyType: nextType, key: formatPixKey(pix.key, nextType) });
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            >
              <option value="random">Chave aleatória</option>
              <option value="cpf">CPF / CNPJ</option>
              <option value="email">E-mail</option>
              <option value="phone">Celular</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Chave PIX</label>
            <input
              type="text"
              disabled={!canEditPix}
              value={pix.key}
              onChange={(e) => setPix({ ...pix, key: formatPixKey(e.target.value, pix.keyType) })}
              placeholder={getPixPlaceholder(pix.keyType)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Titular</label>
            <input
              type="text"
              disabled={!canEditPix}
              value={pix.holderName}
              onChange={(e) => setPix({ ...pix, holderName: formatPersonName(e.target.value) })}
              placeholder="Nome completo do titular"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Banco</label>
            <input
              type="text"
              disabled={!canEditPix}
              value={pix.bankName}
              onChange={(e) => setPix({ ...pix, bankName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Agência</label>
              <input
                type="text"
                disabled={!canEditPix}
                value={pix.agency}
                onChange={(e) => setPix({ ...pix, agency: e.target.value })}
                className="w-full px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Conta</label>
              <input
                type="text"
                disabled={!canEditPix}
                value={pix.account}
                onChange={(e) => setPix({ ...pix, account: e.target.value })}
                className="w-full px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Regras */}
      <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Identificação e regras do ciclo
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Todas as taxas, quantidades de parcelas, rifas e datas.
            </p>
          </div>
          {!canEditRules && (
            <span className="text-xs text-amber-700 dark:text-amber-400">Restrito pelo Master</span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Nome da caixinha</label>
            <input
              type="text"
              disabled={!canEditRules}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Ano</label>
            <input
              type="number"
              disabled={!canEditRules}
              value={year}
              onChange={(e) => setYear(Number(e.target.value) || caixinha.year)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
        </div>

        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
          <CalendarRange className="w-4 h-4 shrink-0 mt-0.5 text-teal-700 dark:text-teal-400" />
          <div className="space-y-0.5 flex-1">
            <p className="font-semibold text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-2">
              <span>
                Período das mensalidades: {cycleInfo.period.label} ({cycleInfo.period.installmentCount}{' '}
                {cycleInfo.period.installmentCount === 1 ? 'parcela' : 'parcelas'})
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Lock className="w-3 h-3" />
                Início travado: {MONTH_NAMES[cycleInfo.period.startMonth - 1]}/{cycleInfo.period.startYear}
              </span>
            </p>
            <p className="text-slate-500 dark:text-slate-400">
              1ª parcela em {formatDateBR(cycleInfo.firstDueDate)} · Última em{' '}
              {formatDateBR(cycleInfo.lastDueDate)}. O mês inicial só é definido na criação para
              proteger lançamentos e comprovantes já registrados.
            </p>
          </div>
        </div>

        {cycleInfo.warnings.length > 0 && (
          <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200">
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
              {canEditRules && (
                <button
                  type="button"
                  onClick={handleAdjustDatesToCycle}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-400 dark:border-amber-700 bg-white dark:bg-amber-950 text-amber-900 dark:text-amber-200 font-medium whitespace-nowrap shrink-0 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
                >
                  Ajustar datas
                </button>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Nº parcelas</label>
            <input
              type="number"
              disabled={!canEditRules}
              min={1}
              max={60}
              value={rules.installmentCount}
              onChange={(e) => setRules({ ...rules, installmentCount: Math.max(1, Number(e.target.value) || 1) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Valor mensal (R$)</label>
            <input
              type="number"
              disabled={!canEditRules}
              step="0.01"
              value={rules.installmentAmount}
              onChange={(e) => setRules({ ...rules, installmentAmount: Math.max(1, Number(e.target.value) || 1) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Dia venc.</label>
            <input
              type="number"
              disabled={!canEditRules}
              min={1}
              max={28}
              value={rules.dueDay}
              onChange={(e) => setRules({ ...rules, dueDay: Math.min(28, Math.max(1, Number(e.target.value) || 1)) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Juros atraso (%)</label>
            <input
              type="number"
              disabled={!canEditRules}
              step="0.1"
              value={rules.lateInterestRate}
              onChange={(e) => setRules({ ...rules, lateInterestRate: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Juros empr. (%)</label>
            <input
              type="number"
              disabled={!canEditRules}
              step="0.1"
              value={rules.loanInterestRate}
              onChange={(e) => setRules({ ...rules, loanInterestRate: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Meta juros / cota (R$)</label>
            <input
              type="number"
              disabled={!canEditRules}
              step="0.01"
              value={rules.minInterestPerQuota}
              onChange={(e) => setRules({ ...rules, minInterestPerQuota: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Parcelas meta juros</label>
            <input
              type="number"
              disabled={!canEditRules}
              min={1}
              max={12}
              value={rules.minInterestInstallmentCount}
              onChange={(e) => handleMinIntCountChange(Number(e.target.value) || 1)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Limite empr./cota</label>
            <input
              type="number"
              disabled={!canEditRules}
              value={rules.loanLimitPerQuota}
              onChange={(e) => setRules({ ...rules, loanLimitPerQuota: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Dia corte / exceção</label>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                disabled={!canEditRules}
                min={1}
                max={30}
                value={rules.loanCutoffDay}
                onChange={(e) => setRules({ ...rules, loanCutoffDay: Math.max(1, Number(e.target.value) || 25) })}
                className="w-full px-2 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
              />
              <select
                disabled={!canEditRules}
                value={rules.loanCutoffExceptionMonth}
                onChange={(e) => setRules({ ...rules, loanCutoffExceptionMonth: Number(e.target.value) })}
                className="w-full px-1 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
              >
                <option value={0}>—</option>
                {MONTH_SHORT.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: rules.minInterestInstallmentCount }).map((_, i) => (
            <div key={i}>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Venc. meta juros {i + 1}
              </label>
              <input
                type="date"
                disabled={!canEditRules}
                value={rules.minInterestDueDates[i] || `${year}-06-02`}
                onChange={(e) => {
                  const next = [...rules.minInterestDueDates];
                  next[i] = e.target.value;
                  setRules({ ...rules, minInterestDueDates: next });
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Multa agend. (%)</label>
            <input
              type="number"
              disabled={!canEditRules}
              value={rules.scheduleCancelPenaltyRate}
              onChange={(e) => setRules({ ...rules, scheduleCancelPenaltyRate: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Retorno desist. (%)</label>
            <input
              type="number"
              disabled={!canEditRules}
              value={rules.dropoutRefundRate}
              onChange={(e) => setRules({ ...rules, dropoutRefundRate: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Taxa admin (R$)</label>
            <input
              type="number"
              disabled={!canEditRules}
              step="0.01"
              value={rules.adminFeePerQuota}
              onChange={(e) => setRules({ ...rules, adminFeePerQuota: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Quitação</label>
            <input
              type="date"
              disabled={!canEditRules}
              value={rules.settlementDate}
              onChange={(e) => setRules({ ...rules, settlementDate: e.target.value })}
              className="w-full px-2 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Abertura</label>
            <input
              type="date"
              disabled={!canEditRules}
              value={rules.openingDate}
              onChange={(e) => setRules({ ...rules, openingDate: e.target.value })}
              className="w-full px-2 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Meses com rifa programada (R$ {rules.raffleAmount.toFixed(2)}/cota)
            </span>
            <input
              type="number"
              disabled={!canEditRules}
              step="0.01"
              value={rules.raffleAmount}
              onChange={(e) => setRules({ ...rules, raffleAmount: Math.max(0, Number(e.target.value) || 0) })}
              className="w-28 px-2.5 py-1 text-xs font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MONTH_SHORT.map((m, i) => {
              const num = i + 1;
              const active = rules.raffleMonths.includes(num);
              return (
                <button
                  type="button"
                  key={m}
                  disabled={!canEditRules}
                  onClick={() => toggleRaffleMonth(num)}
                  className={`px-3 py-1 text-xs font-medium rounded-lg border disabled:opacity-60 cursor-pointer ${
                    active
                      ? 'bg-teal-700 border-teal-700 text-white'
                      : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {isMaster ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Excluir caixinha
          </button>
        ) : (
          <span />
        )}
        {(canEditRules || canEditPix) && (
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Salvando...' : 'Salvar configurações'}
          </button>
        )}
      </div>

      <ConfirmModal
        open={confirmDelete}
        title="Excluir caixinha"
        message={`Tem certeza que deseja excluir "${caixinha.name}"? Essa ação remove a edição da lista principal.`}
        confirmLabel="Excluir"
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await onDeleteCaixinha();
          setConfirmDelete(false);
        }}
      />
    </form>
  );
}

const PERMISSION_LABELS: Array<{ key: Exclude<keyof AdminPermissions, 'forgiveByType'>; title: string; desc: string }> = [
  { key: 'canEditRules', title: 'Editar regras e nome da caixinha', desc: 'Parcelas, juros, datas, rifas e taxa de administração.' },
  { key: 'canEditPix', title: 'Configurar PIX oficial de recebimento', desc: 'Alterar chave PIX, banco, agência e conta da caixinha.' },
  { key: 'canManageMembers', title: 'Gerenciar participantes e cotas', desc: 'Cadastrar, editar e atualizar status de cotistas.' },
  { key: 'canApproveReceipts', title: 'Aprovar ou recusar comprovantes', desc: 'Dar baixa nos pagamentos enviados pelos participantes.' },
  { key: 'canManageLoans', title: 'Gerenciar empréstimos e agendamentos', desc: 'Registrar empréstimos, amortizações e multas.' },
  { key: 'canManageRaffles', title: 'Gerenciar rifas e sorteios', desc: 'Criar rifas e registrar os ganhadores.' },
  { key: 'canCloseCycle', title: 'Encerrar o ciclo anual', desc: 'Fechar a caixinha após a abertura.' },
];

const FORGIVE_TYPE_LABELS: Array<{ key: LedgerType; title: string; desc: string; sensitive?: boolean }> = [
  { key: 'installment', title: 'Perdoar mensalidade', desc: 'Reduz o valor cobrado da parcela mensal (impacto direto no caixa do grupo).', sensitive: true },
  { key: 'min_interest', title: 'Perdoar meta mínima de juros', desc: 'Dispensa a parcela da meta sem somar dinheiro ao bolo geral.' },
  { key: 'raffle', title: 'Perdoar rifa', desc: 'Dispensa cobrança de rifa em aberto do participante.' },
  { key: 'loan_interest', title: 'Perdoar juros de empréstimo', desc: 'Dispensa parcela de juros mensal de empréstimo.' },
  { key: 'loan_principal', title: 'Perdoar amortização / principal', desc: 'Abate o saldo devedor do empréstimo (impacto direto no caixa).', sensitive: true },
  { key: 'schedule_penalty', title: 'Perdoar multa de agendamento', desc: 'Dispensa multa gerada por cancelamento de agendamento.' },
  { key: 'adjustment', title: 'Perdoar ajuste avulso', desc: 'Dispensa cobranças e ajustes extras lançados manualmente.' },
];

export function MasterAdminsView({
  caixinha,
  allCaixinhas,
  masterEmail,
  allUsers,
  allMemberships,
  allJoinRequests,
  onSavePermissions,
  onUpdateAdminEmails,
  onUpdateUserProfile,
  onToggleUserDisabled,
  onDeleteUserProfile,
  onExecuteReset,
  onEditJoinRequest,
  onApproveJoinRequest,
  onRejectJoinRequest,
  onReassignJoinRequest,
  onDeleteJoinRequest,
  onNotify,
}: {
  caixinha: Caixinha;
  allCaixinhas: Caixinha[];
  masterEmail: string;
  allUsers: UserProfile[];
  allMemberships: Membership[];
  allJoinRequests: JoinRequest[];
  onSavePermissions: (perms: AdminPermissions) => Promise<void>;
  onUpdateAdminEmails: (emails: string[]) => Promise<void>;
  onUpdateUserProfile: (
    user: UserProfile,
    updates: {
      displayName: string;
      phone: string;
      pix1Type: PixKeyType;
      pix1Key: string;
      pix1Bank: string;
      pix2Type: PixKeyType;
      pix2Key: string;
      pix2Bank: string;
    },
    linkToCaixinha?: {
      caixinha: Caixinha;
      quotas: number;
      role: MemberRole;
      generateSchedule: boolean;
    }
  ) => Promise<void>;
  onToggleUserDisabled: (user: UserProfile, disabled: boolean) => Promise<void>;
  onDeleteUserProfile: (user: UserProfile) => Promise<void>;
  onExecuteReset: (
    request: ResetRequest,
    onProgress: (msg: string) => void
  ) => Promise<void>;
  onNotify: (msg: string) => void;
  onEditJoinRequest: (
    requestId: string,
    updates: {
      name: string;
      phone: string;
      requestedQuotas: number;
      pix1Type: PixKeyType;
      pix1Key: string;
      pix1Bank: string;
      pix2Type: PixKeyType;
      pix2Key: string;
      pix2Bank: string;
      notes: string;
    }
  ) => Promise<void>;
  onApproveJoinRequest: (
    targetCaixinha: Caixinha,
    request: JoinRequest,
    overrides: {
      name: string;
      phone: string;
      role: MemberRole;
      quotas: number;
      pix1Type: PixKeyType;
      pix1Key: string;
      pix1Bank: string;
      pix2Type: PixKeyType;
      pix2Key: string;
      pix2Bank: string;
      notes: string;
      generateSchedule: boolean;
    }
  ) => Promise<void>;
  onRejectJoinRequest: (requestId: string, reason: string) => Promise<void>;
  onReassignJoinRequest: (
    requestId: string,
    target: { id: string; name: string; year: number }
  ) => Promise<void>;
  onDeleteJoinRequest: (requestId: string) => Promise<void>;
}) {
  const [perms, setPerms] = useState<AdminPermissions>(() => ({
    ...caixinha.adminPermissions,
    forgiveByType: {
      ...DEFAULT_FORGIVE_PERMISSIONS,
      ...(caixinha.adminPermissions.forgiveByType || {}),
    },
  }));
  const [newEmail, setNewEmail] = useState('');
  const [adminEmailError, setAdminEmailError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPerms({
      ...caixinha.adminPermissions,
      forgiveByType: {
        ...DEFAULT_FORGIVE_PERMISSIONS,
        ...(caixinha.adminPermissions.forgiveByType || {}),
      },
    });
  }, [caixinha]);

  async function handleAddAdmin(e: React.FormEvent) {
    e.preventDefault();
    setAdminEmailError('');
    const norm = normalizeEmailInput(newEmail);
    const err = validateEmailField(norm, true);
    if (err) {
      setAdminEmailError(err);
      return;
    }
    if (caixinha.adminEmails.includes(norm)) {
      setAdminEmailError('Este e-mail já é administrador desta caixinha.');
      return;
    }
    await onUpdateAdminEmails([...caixinha.adminEmails, norm]);
    setNewEmail('');
  }

  async function handleRemoveAdmin(email: string) {
    if (email === masterEmail) return;
    await onUpdateAdminEmails(caixinha.adminEmails.filter((e) => e !== email));
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Gestão de usuários e acessos
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Exclusivo do Master: gerencie todos os usuários do sistema, os pré-cadastros e quem é Administrador de “{formatCaixinhaLabel(caixinha.name, caixinha.year, caixinha.id)}”.
        </p>
      </div>

      {/* Administradores da caixinha */}
      <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Administradores autorizados
          </h3>
        </div>

        <form onSubmit={handleAddAdmin} noValidate className="flex flex-col sm:flex-row gap-2">
          <input
            type="email"
            required
            value={newEmail}
            onChange={(e) => {
              setNewEmail(normalizeEmailInput(e.target.value));
              if (adminEmailError) setAdminEmailError('');
            }}
            placeholder="E-mail do administrador (ex.: pessoa@exemplo.com)"
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="submit"
            className="px-4 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap cursor-pointer"
          >
            Adicionar admin
          </button>
        </form>
        {adminEmailError && (
          <p className="text-xs text-red-600 dark:text-red-400">{adminEmailError}</p>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {caixinha.adminEmails.map((em) => (
            <div key={em} className="py-2.5 flex items-center justify-between gap-2 text-sm">
              <div>
                <span className="font-medium text-slate-900 dark:text-slate-100">{em}</span>
                {em === masterEmail && (
                  <span className="ml-2 text-xs text-teal-700 dark:text-teal-400">Master</span>
                )}
              </div>
              {em !== masterEmail && (
                <button
                  onClick={() => handleRemoveAdmin(em)}
                  className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                >
                  Remover acesso
                </button>
              )}
            </div>
          ))}
        </div>

      </section>

      {/* Todos os usuários do sistema */}
      <UserManagementPanel
        activeCaixinha={caixinha}
        allCaixinhas={allCaixinhas}
        allUsers={allUsers}
        allMemberships={allMemberships}
        masterEmail={masterEmail}
        onUpdateUserProfile={onUpdateUserProfile}
        onToggleUserDisabled={onToggleUserDisabled}
        onDeleteUserProfile={onDeleteUserProfile}
        onPromoteAdmin={async (em) => {
          if (!caixinha.adminEmails.includes(em)) {
            await onUpdateAdminEmails([...caixinha.adminEmails, em]);
          }
        }}
        onNotify={onNotify}
      />

      {/* Todos os pré-cadastros (correção de caixinha exclusiva do Master) */}
      <JoinRequestsPanel
        title="Todos os pré-cadastros (visão Master)"
        subtitle="Somente o Master pode trocar a caixinha caso o participante tenha selecionado a caixinha errada."
        requests={allJoinRequests}
        activeCaixinha={caixinha}
        allCaixinhas={allCaixinhas}
        isMaster={true}
        canManageMembers={true}
        showCaixinhaBadge={true}
        onEditRequest={onEditJoinRequest}
        onApproveRequest={onApproveJoinRequest}
        onRejectRequest={onRejectJoinRequest}
        onReassignCaixinha={onReassignJoinRequest}
        onDeleteRequest={onDeleteJoinRequest}
      />

      {/* Permissões dos administradores */}
      <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            O que os Administradores podem alterar
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ajuste quando quiser quais configurações ficam liberadas para Administradores e quais ficam exclusivas do Master.
          </p>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {PERMISSION_LABELS.map((item) => (
            <label
              key={item.key}
              className="py-3 flex items-start justify-between gap-4 cursor-pointer"
            >
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {item.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={perms[item.key]}
                onChange={(e) => setPerms({ ...perms, [item.key]: e.target.checked })}
                className="mt-1 w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
            </label>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Perdão de débitos (liberação individual por tipo)
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Desmarcado por padrão para Administradores; o Master sempre pode perdoar. Pode ser
              ligado ou desligado a qualquer momento e fica bloqueado automaticamente quando a
              caixinha estiver encerrada.
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {FORGIVE_TYPE_LABELS.map((item) => (
              <label
                key={item.key}
                className="py-2.5 flex items-start justify-between gap-4 cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <span>{item.title}</span>
                    {item.sensitive && (
                      <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                        Sensível
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(perms.forgiveByType?.[item.key])}
                  onChange={(e) =>
                    setPerms({
                      ...perms,
                      forgiveByType: {
                        ...DEFAULT_FORGIVE_PERMISSIONS,
                        ...(perms.forgiveByType || {}),
                        [item.key]: e.target.checked,
                      },
                    })
                  }
                  className="mt-1 w-4 h-4 rounded border-slate-300 text-violet-700 focus:ring-violet-600"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                await onSavePermissions(perms);
              } finally {
                setSaving(false);
              }
            }}
            className="px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Salvando...' : 'Salvar permissões'}
          </button>
        </div>
      </section>

      {/* Zona de perigo: reset parcial ou total do sistema */}
      <SystemResetPanel
        allCaixinhas={allCaixinhas}
        userCountWithoutMaster={
          allUsers.filter((u) => u.email.toLowerCase() !== masterEmail.toLowerCase()).length
        }
        joinRequestCount={allJoinRequests.length}
        masterEmail={masterEmail}
        onExecuteReset={onExecuteReset}
      />
    </div>
  );
}
