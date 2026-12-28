import { useEffect, useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { copyToClipboard } from '../lib/finance';
import { canShareNative, shareOrCopyText } from '../lib/pixPayload';
import { Modal } from './Modal';

export interface ShareMessageTemplate {
  id: string;
  label: string;
  text: string;
}

export function ShareMessageModal({
  open,
  title = 'Compartilhar mensagem',
  subtitle = 'Revise ou edite o texto antes de compartilhar ou copiar.',
  initialText = '',
  templates,
  initialTemplateId,
  onClose,
  onNotify,
}: {
  open: boolean;
  title?: string;
  subtitle?: string;
  initialText?: string;
  templates?: ShareMessageTemplate[];
  initialTemplateId?: string;
  onClose: () => void;
  onNotify: (msg: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>('');
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    if (templates && templates.length > 0) {
      const target = templates.find((t) => t.id === initialTemplateId) || templates[0];
      setSelectedId(target.id);
      setText(target.text);
    } else {
      setSelectedId('');
      setText(initialText);
    }
  }, [open, initialText, templates, initialTemplateId]);

  const supportsNativeShare = canShareNative();

  async function handleCopy() {
    if (!text.trim()) return;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      onNotify('Mensagem copiada! Cole no aplicativo que preferir.');
      setTimeout(() => setCopied(false), 2200);
    }
  }

  async function handleShare() {
    if (!text.trim()) return;
    const res = await shareOrCopyText({
      title,
      text,
    });
    if (res === 'shared') {
      onNotify('Compartilhamento aberto.');
    } else if (res === 'copied') {
      setCopied(true);
      onNotify('Mensagem copiada para colar no aplicativo desejado.');
      setTimeout(() => setCopied(false), 2200);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle} maxWidth="max-w-lg">
      <div className="space-y-4">
        {templates && templates.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSelectedId(tpl.id);
                  setText(tpl.text);
                  setCopied(false);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  selectedId === tpl.id
                    ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Texto pronto (você pode editar à vontade)
          </label>
          <textarea
            rows={10}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full px-3 py-2.5 text-xs sm:text-sm leading-relaxed rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {supportsNativeShare
              ? 'Toque em Compartilhar para enviar pelo WhatsApp, Telegram, e-mail ou qualquer app instalado.'
              : 'Este aparelho não abriu o menu nativo: use Copiar texto e cole no aplicativo que preferir.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            disabled={!text.trim()}
            onClick={handleShare}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-50 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            Compartilhar
          </button>
          <button
            type="button"
            disabled={!text.trim()}
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Texto copiado' : 'Copiar texto'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
