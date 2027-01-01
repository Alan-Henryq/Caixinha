import { FormEvent, useState } from 'react';
import { Megaphone, Pencil, Share2, Trash2 } from 'lucide-react';
import { Caixinha, CaixinhaNotice } from '../types';
import { buildNoticeShareMessage } from '../lib/pixPayload';
import { Modal } from './Modal';
import { ShareMessageModal } from './ShareMessageModal';

function formatNoticeDate(iso?: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function NoticeBoardBanner({
  caixinha,
  canEdit,
  authorName,
  onSaveNotice,
  onNotify,
}: {
  caixinha: Caixinha;
  canEdit: boolean;
  authorName: string;
  onSaveNotice: (notice: CaixinhaNotice) => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const currentText = caixinha.notice?.text?.trim() || '';
  const hasNotice = Boolean(currentText);

  if (!hasNotice && !canEdit) {
    return null;
  }

  function openEditor() {
    setDraft(currentText);
    setSaveError('');
    setEditOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError('');
    try {
      await onSaveNotice({
        text: draft.trim().slice(0, 600),
        updatedAt: new Date().toISOString(),
        updatedByName: (authorName || 'Administrador').trim().slice(0, 120),
      });
      setEditOpen(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Não foi possível salvar o aviso.');
    } finally {
      setSaving(false);
    }
  }

  async function handleClear() {
    setSaving(true);
    setSaveError('');
    try {
      await onSaveNotice({
        text: '',
        updatedAt: new Date().toISOString(),
        updatedByName: (authorName || 'Administrador').trim().slice(0, 120),
      });
      setEditOpen(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Não foi possível limpar o aviso.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {hasNotice ? (
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 px-4 py-3.5 rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/70 dark:bg-teal-950/30">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <Megaphone className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                <span>Quadro de avisos</span>
                {caixinha.notice?.updatedAt && (
                  <span className="font-normal text-teal-700/80 dark:text-teal-400/80">
                    · Atualizado em {formatNoticeDate(caixinha.notice.updatedAt)}
                    {caixinha.notice.updatedByName ? ` por ${caixinha.notice.updatedByName}` : ''}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs sm:text-sm text-slate-800 dark:text-slate-100 whitespace-pre-line leading-relaxed">
                {currentText}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-teal-200 dark:border-teal-800 bg-white/80 dark:bg-slate-900/70 text-teal-800 dark:text-teal-300 hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Compartilhar
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={openEditor}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-teal-200 dark:border-teal-800 bg-white/80 dark:bg-slate-900/70 text-teal-800 dark:text-teal-300 hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40">
          <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <Megaphone className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Nenhum aviso fixado para os participantes desta caixinha.</span>
          </div>
          <button
            type="button"
            onClick={openEditor}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            Publicar aviso
          </button>
        </div>
      )}

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Quadro de avisos da caixinha"
        subtitle="O aviso aparece no topo do painel para todos os participantes."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {saveError && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {saveError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Mensagem do aviso
            </label>
            <textarea
              rows={5}
              maxLength={600}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ex.: Reunião/sorteio da rifa dia 15 às 19h. Lembrem de enviar os comprovantes até o dia 10."
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <div className="mt-1 text-right text-[11px] text-slate-400 tabular-nums">
              {draft.length}/600
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {hasNotice ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpar aviso
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Salvando...' : 'Publicar aviso'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      <ShareMessageModal
        open={shareOpen}
        title="Compartilhar aviso"
        initialText={buildNoticeShareMessage({ caixinha, text: currentText })}
        onClose={() => setShareOpen(false)}
        onNotify={onNotify}
      />
    </>
  );
}
