import { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, Check, Loader2, Search, Users } from 'lucide-react';
import { Caixinha, Member } from '../types';
import { fetchMembersForCaixinha } from '../lib/db';
import { formatCaixinhaLabel, normalizeEmail } from '../lib/finance';
import { parseFirestoreErrorMessage } from '../lib/firebase';
import { Modal } from './Modal';

const CAIXINHA_STATUS_LABEL: Record<Caixinha['status'], string> = {
  active: 'Ativa',
  closed: 'Encerrada',
  archived: 'Arquivada',
};

const MEMBER_STATUS_LABEL: Record<Member['status'], string> = {
  active: 'Ativo',
  withdrawn: 'Desistente',
  removed: 'Desligado',
};

export function ImportMembersModal({
  open,
  targetCaixinha,
  sourceCaixinhas,
  existingMembers,
  onClose,
  onImport,
}: {
  open: boolean;
  targetCaixinha: Caixinha;
  sourceCaixinhas: Caixinha[];
  existingMembers: Member[];
  onClose: () => void;
  onImport: (
    items: Array<{ source: Member; quotas: number }>,
    options: { generateSchedule: boolean },
    sourceLabel: string
  ) => Promise<void>;
}) {
  const [sourceId, setSourceId] = useState('');
  const [sourceMembers, setSourceMembers] = useState<Member[]>([]);
  const [loadingSource, setLoadingSource] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [quotasById, setQuotasById] = useState<Record<string, number>>({});
  const [generateSchedule, setGenerateSchedule] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const existingKeys = useMemo(() => {
    const keys = new Set<string>();
    existingMembers.forEach((m) => {
      keys.add(m.id);
      if (m.email) keys.add(`email:${normalizeEmail(m.email)}`);
    });
    return keys;
  }, [existingMembers]);

  const isAlreadyInTarget = (m: Member) =>
    existingKeys.has(m.id) || (Boolean(m.email) && existingKeys.has(`email:${normalizeEmail(m.email)}`));

  useEffect(() => {
    if (!open) return;
    const defaultSource = sourceCaixinhas[0]?.id || '';
    setSourceId((prev) =>
      prev && sourceCaixinhas.some((c) => c.id === prev) ? prev : defaultSource
    );
    setSearch('');
    setOnlyActive(false);
    setGenerateSchedule(true);
    setLoadError('');
  }, [open, sourceCaixinhas]);

  useEffect(() => {
    if (!open || !sourceId) {
      setSourceMembers([]);
      setSelectedIds(new Set());
      setQuotasById({});
      return;
    }

    let cancelled = false;
    setLoadingSource(true);
    setLoadError('');
    fetchMembersForCaixinha(sourceId)
      .then((list) => {
        if (cancelled) return;
        setSourceMembers(list);
        const nextQuotas: Record<string, number> = {};
        list.forEach((m) => {
          nextQuotas[m.id] = m.quotas >= 1 ? m.quotas : 1;
        });
        setQuotasById(nextQuotas);
        setSelectedIds(new Set());
      })
      .catch((err) => {
        if (cancelled) return;
        setSourceMembers([]);
        setSelectedIds(new Set());
        setLoadError(parseFirestoreErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoadingSource(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, sourceId]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sourceMembers.filter((m) => {
      if (onlyActive && m.status !== 'active') return false;
      if (q) {
        return (
          m.name.toLowerCase().includes(q) ||
          (m.email || '').toLowerCase().includes(q) ||
          (m.pix1Key || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [sourceMembers, search, onlyActive]);

  const selectableFiltered = useMemo(
    () => filteredMembers.filter((m) => !isAlreadyInTarget(m)),
    [filteredMembers, existingKeys]
  );

  const selectedList = useMemo(
    () => sourceMembers.filter((m) => selectedIds.has(m.id) && !isAlreadyInTarget(m)),
    [sourceMembers, selectedIds, existingKeys]
  );

  const allFilteredSelected =
    selectableFiltered.length > 0 && selectableFiltered.every((m) => selectedIds.has(m.id));

  function toggleOne(member: Member) {
    if (isAlreadyInTarget(member)) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(member.id)) {
        next.delete(member.id);
      } else {
        next.add(member.id);
      }
      return next;
    });
  }

  function toggleAllFiltered() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        selectableFiltered.forEach((m) => next.delete(m.id));
      } else {
        selectableFiltered.forEach((m) => next.add(m.id));
      }
      return next;
    });
  }

  async function handleConfirm() {
    if (selectedList.length === 0) return;
    const source = sourceCaixinhas.find((c) => c.id === sourceId);
    const sourceLabel = source ? `${source.name} (${source.year})` : 'outra caixinha';
    setSubmitting(true);
    try {
      await onImport(
        selectedList.map((m) => ({
          source: m,
          quotas: quotasById[m.id] ?? (m.quotas >= 1 ? m.quotas : 1),
        })),
        { generateSchedule },
        sourceLabel
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      title="Importar participantes de outra caixinha"
      subtitle={`Reaproveite nome, e-mail, telefone e chaves PIX em ${formatCaixinhaLabel(targetCaixinha.name, targetCaixinha.year, targetCaixinha.id)}.`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Seletor da caixinha de origem */}
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Caixinha de origem
          </label>
          <select
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            disabled={submitting}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            {sourceCaixinhas.map((c) => (
              <option key={c.id} value={c.id}>
                {formatCaixinhaLabel(c.name, c.year, c.id)} · {CAIXINHA_STATUS_LABEL[c.status]}
              </option>
            ))}
          </select>
        </div>

        {/* Busca e filtro */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, e-mail ou PIX..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={onlyActive}
              onChange={(e) => setOnlyActive(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            Só ativos
          </label>
        </div>

        {/* Barra de seleção em massa */}
        {!loadingSource && !loadError && sourceMembers.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={toggleAllFiltered}
              disabled={selectableFiltered.length === 0 || submitting}
              className="font-medium text-teal-700 dark:text-teal-400 hover:underline disabled:opacity-40 cursor-pointer"
            >
              {allFilteredSelected
                ? 'Desmarcar visíveis'
                : `Selecionar todos disponíveis (${selectableFiltered.length})`}
            </button>
            <span>
              {selectedList.length}{' '}
              {selectedList.length === 1 ? 'selecionado' : 'selecionados'}
            </span>
          </div>
        )}

        {/* Lista */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-[340px] overflow-y-auto">
          {loadingSource ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              Carregando participantes...
            </div>
          ) : loadError ? (
            <div className="p-6 text-center text-sm text-red-600 dark:text-red-400">
              {loadError}
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400 flex flex-col items-center gap-2">
              <Users className="w-5 h-5 text-slate-400" />
              <span>Nenhum participante encontrado nesta seleção.</span>
            </div>
          ) : (
            filteredMembers.map((m) => {
              const already = isAlreadyInTarget(m);
              const checked = !already && selectedIds.has(m.id);
              const quotaVal = quotasById[m.id] ?? (m.quotas >= 1 ? m.quotas : 1);
              return (
                <div
                  key={m.id}
                  onClick={() => !already && !submitting && toggleOne(m)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                    already
                      ? 'bg-slate-50/70 dark:bg-slate-900/50 opacity-65'
                      : checked
                        ? 'bg-teal-50/70 dark:bg-teal-950/30 cursor-pointer'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        already
                          ? 'border-slate-300 dark:border-slate-700 bg-slate-200 dark:bg-slate-800'
                          : checked
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                      }`}
                    >
                      {(checked || already) && <Check className="w-3 h-3" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {m.name}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {MEMBER_STATUS_LABEL[m.status]}
                        </span>
                        {already && (
                          <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                            · Já está nesta caixinha
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {m.email || 'Sem e-mail'}
                        {m.pix1Key ? ` · PIX: ${m.pix1Key}` : ' · Sem PIX'}
                      </div>
                    </div>
                  </div>

                  {!already && (
                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Cotas</span>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        disabled={!checked || submitting}
                        value={quotaVal}
                        onChange={(e) => {
                          const v = Math.max(1, Math.min(50, Number(e.target.value) || 1));
                          setQuotasById((prev) => ({ ...prev, [m.id]: v }));
                        }}
                        className="w-14 px-2 py-1 text-xs font-mono tabular-nums text-right rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-50"
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Opções */}
        <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={generateSchedule}
            onChange={(e) => setGenerateSchedule(e.target.checked)}
            disabled={submitting}
            className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
          />
          <span>
            Gerar cronograma inicial (mensalidades, meta de juros e rifas) para os participantes
            importados.
          </span>
        </label>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          A caixinha de origem não é alterada. Todos entram como <strong>Participante</strong> com
          histórico financeiro e sorteios zerados; se precisar promover alguém a administrador, o
          Master pode fazer isso em <strong>Gestão de usuários</strong>.
        </p>

        {/* Ações */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={selectedList.length === 0 || submitting}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Importando...
              </>
            ) : (
              <>
                <ArrowDownToLine className="w-4 h-4" />
                Importar {selectedList.length > 0 ? selectedList.length : ''}
                {selectedList.length === 1 ? ' pessoa' : selectedList.length > 1 ? ' pessoas' : ''}
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
