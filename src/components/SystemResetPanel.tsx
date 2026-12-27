import { useState } from 'react';
import { AlertTriangle, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { Caixinha } from '../types';
import { formatCaixinhaLabel } from '../lib/finance';
import { Modal } from './Modal';

export interface ResetRequest {
  mode: 'full' | 'partial';
  caixinhaIdsToDelete?: string[];
  deleteAllReceipts?: boolean;
  deleteAllJoinRequests?: boolean;
  deleteNonMasterUsers?: boolean;
}

const CAIXINHA_STATUS_LABEL: Record<Caixinha['status'], string> = {
  active: 'Ativa',
  closed: 'Encerrada',
  archived: 'Arquivada',
};

export function SystemResetPanel({
  allCaixinhas,
  userCountWithoutMaster,
  joinRequestCount,
  masterEmail,
  onExecuteReset,
}: {
  allCaixinhas: Caixinha[];
  userCountWithoutMaster: number;
  joinRequestCount: number;
  masterEmail: string;
  onExecuteReset: (
    request: ResetRequest,
    onProgress: (msg: string) => void
  ) => Promise<void>;
}) {
  const [selectedCxIds, setSelectedCxIds] = useState<Set<string>>(new Set());
  const [clearReceipts, setClearReceipts] = useState(false);
  const [clearJoinRequests, setClearJoinRequests] = useState(false);
  const [clearUsers, setClearUsers] = useState(false);

  const [confirmMode, setConfirmMode] = useState<'none' | 'partial' | 'full'>('none');
  const [ackChecked, setAckChecked] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [running, setRunning] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');

  const hasPartialSelection =
    selectedCxIds.size > 0 || clearReceipts || clearJoinRequests || clearUsers;

  function toggleCaixinha(id: string) {
    setSelectedCxIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openPartialConfirm() {
    if (!hasPartialSelection) return;
    setAckChecked(false);
    setConfirmPhrase('');
    setProgressMsg('');
    setConfirmMode('partial');
  }

  function openFullConfirm() {
    setAckChecked(false);
    setConfirmPhrase('');
    setProgressMsg('');
    setConfirmMode('full');
  }

  function closeConfirm() {
    if (running) return;
    setConfirmMode('none');
    setAckChecked(false);
    setConfirmPhrase('');
    setProgressMsg('');
  }

  const canConfirm =
    confirmMode === 'partial'
      ? ackChecked
      : confirmMode === 'full'
        ? ackChecked && confirmPhrase.trim().toUpperCase() === 'RESETAR TUDO'
        : false;

  async function handleConfirm() {
    if (!canConfirm || confirmMode === 'none') return;
    setRunning(true);
    setProgressMsg('Iniciando exclusão...');
    try {
      if (confirmMode === 'full') {
        await onExecuteReset({ mode: 'full' }, setProgressMsg);
      } else {
        await onExecuteReset(
          {
            mode: 'partial',
            caixinhaIdsToDelete: Array.from(selectedCxIds),
            deleteAllReceipts: clearReceipts,
            deleteAllJoinRequests: clearJoinRequests,
            deleteNonMasterUsers: clearUsers,
          },
          setProgressMsg
        );
      }
      setSelectedCxIds(new Set());
      setClearReceipts(false);
      setClearJoinRequests(false);
      setClearUsers(false);
      setConfirmMode('none');
      setAckChecked(false);
      setConfirmPhrase('');
      setProgressMsg('');
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="rounded-xl border border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 overflow-hidden">
      {/* Tarja vermelha de aviso */}
      <div className="bg-red-600 dark:bg-red-700 text-white px-5 py-3.5 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <h3 className="text-sm font-bold tracking-tight">
            Zona de perigo — Resetar sistema (exclusivo do Master)
          </h3>
          <p className="text-xs text-red-50 leading-relaxed">
            Atenção: as ações abaixo excluem registros permanentemente do banco de dados para liberar espaço ou recomeçar do zero e <strong>não podem ser desfeitas</strong>. A sua conta Master ({masterEmail}) nunca será apagada.
          </p>
        </div>
      </div>

      <div className="p-5 space-y-6">
        {/* Reset parcial */}
        <div className="space-y-4">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Reset parcial (escolher o que excluir)
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Marque apenas os dados que deseja apagar definitivamente.
            </p>
          </div>

          {/* Caixinhas específicas */}
          {allCaixinhas.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Excluir caixinhas específicas (apaga participantes, lançamentos, comprovantes, empréstimos e rifas daquela caixinha):
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                {allCaixinhas.map((c) => {
                  const checked = selectedCxIds.has(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                        checked
                          ? 'bg-red-50/70 dark:bg-red-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCaixinha(c.id)}
                          className="rounded border-slate-300 text-red-600 focus:ring-red-600"
                        />
                        <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {formatCaixinhaLabel(c.name, c.year, c.id)}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                        {CAIXINHA_STATUS_LABEL[c.status]}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Limpezas seletivas */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Outras limpezas seletivas:
            </div>
            <div className="space-y-2">
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearReceipts}
                  onChange={(e) => setClearReceipts(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-red-600 focus:ring-red-600"
                />
                <div className="text-xs">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    Excluir todas as imagens de comprovantes
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    É o item que mais ocupa armazenamento. Os valores e pagamentos já baixados continuam registrados nos lançamentos.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearJoinRequests}
                  onChange={(e) => setClearJoinRequests(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-red-600 focus:ring-red-600"
                />
                <div className="text-xs">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    Excluir todos os pré-cadastros ({joinRequestCount})
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Remove solicitações pendentes, aprovadas e recusadas do histórico.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearUsers}
                  onChange={(e) => setClearUsers(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-red-600 focus:ring-red-600"
                />
                <div className="text-xs">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    Excluir todos os perfis de usuários ({userCountWithoutMaster}), exceto o Master
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Remove os cadastros gerais da lista de usuários. Contas antigas do login (Authentication) não são apagadas por aqui.
                  </div>
                </div>
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!hasPartialSelection}
              onClick={openPartialConfirm}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Excluir itens selecionados
            </button>
          </div>
        </div>

        {/* Reset total */}
        <div className="pt-5 border-t border-red-200/70 dark:border-red-900/50 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-red-700 dark:text-red-400">
                Resetar todo o sistema (voltar ao início)
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                Apaga todas as caixinhas ({allCaixinhas.length}), todos os lançamentos, comprovantes, empréstimos, rifas, vínculos, pré-cadastros ({joinRequestCount}) e todos os perfis de usuários ({userCountWithoutMaster}), deixando apenas a sua conta Master para começar novamente do zero.
              </p>
            </div>
            <button
              type="button"
              onClick={openFullConfirm}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Resetar tudo
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Nota: contas de e-mail/senha ou Google em <strong>Firebase Authentication</strong> só podem ser apagadas diretamente no console do Firebase; se um login antigo entrar novamente após o reset, o perfil dele recomeçará vazio e sem caixinhas.
          </p>
        </div>
      </div>

      {/* Modal de confirmação forte */}
      <Modal
        open={confirmMode !== 'none'}
        onClose={closeConfirm}
        title={
          confirmMode === 'full'
            ? 'ATENÇÃO: Resetar todo o sistema'
            : 'Confirmar exclusão parcial'
        }
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-lg bg-red-600 text-white text-xs leading-relaxed flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {confirmMode === 'full'
                ? 'ATENÇÃO: você irá excluir TODOS os registros do sistema permanentemente (caixinhas, participantes, lançamentos, comprovantes, empréstimos, rifas, pré-cadastros e usuários, exceto o Master). Essa ação NÃO pode ser desfeita.'
                : 'ATENÇÃO: os itens selecionados serão excluídos permanentemente do banco de dados. Essa ação NÃO pode ser desfeita.'}
            </span>
          </div>

          {confirmMode === 'partial' && (
            <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-1 list-disc pl-5">
              {selectedCxIds.size > 0 && (
                <li>
                  {selectedCxIds.size}{' '}
                  {selectedCxIds.size === 1 ? 'caixinha completa' : 'caixinhas completas'} (com todos os registros financeiros)
                </li>
              )}
              {clearReceipts && <li>Todas as imagens de comprovantes das demais caixinhas</li>}
              {clearJoinRequests && <li>Todos os pré-cadastros ({joinRequestCount})</li>}
              {clearUsers && (
                <li>Todos os perfis de usuários ({userCountWithoutMaster}), exceto o Master</li>
              )}
            </ul>
          )}

          <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={ackChecked}
              disabled={running}
              onChange={(e) => setAckChecked(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-red-600 focus:ring-red-600"
            />
            <span>
              {confirmMode === 'full'
                ? 'Tenho certeza absoluta e entendo que todos os registros do sistema serão apagados.'
                : 'Entendo que esta exclusão é permanente e não pode ser desfeita.'}
            </span>
          </label>

          {confirmMode === 'full' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Para confirmar, digite <strong className="text-red-600">RESETAR TUDO</strong>:
              </label>
              <input
                type="text"
                disabled={running}
                value={confirmPhrase}
                onChange={(e) => setConfirmPhrase(e.target.value)}
                placeholder="RESETAR TUDO"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-slate-950"
              />
            </div>
          )}

          {running && progressMsg && (
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <Loader2 className="w-4 h-4 animate-spin text-red-600 shrink-0" />
              <span>{progressMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={closeConfirm}
              disabled={running}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!canConfirm || running}
              onClick={handleConfirm}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white disabled:opacity-40 cursor-pointer"
            >
              {running ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Excluindo...
                </>
              ) : confirmMode === 'full' ? (
                'Confirmar reset total'
              ) : (
                'Confirmar exclusão'
              )}
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
