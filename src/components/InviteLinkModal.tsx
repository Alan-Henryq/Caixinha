import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Link2, Share2 } from 'lucide-react';
import { Caixinha } from '../types';
import { copyToClipboard, formatCaixinhaLabel } from '../lib/finance';
import { buildInviteMessage, buildInviteUrl, shareOrCopyText } from '../lib/pixPayload';
import { Modal } from './Modal';

export function InviteLinkModal({
  open,
  caixinha,
  onClose,
  onNotify,
}: {
  open: boolean;
  caixinha: Caixinha;
  onClose: () => void;
  onNotify: (msg: string) => void;
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const inviteUrl = useMemo(
    () => (open ? buildInviteUrl(caixinha.id) : ''),
    [open, caixinha.id]
  );

  const inviteMessage = useMemo(
    () => (open ? buildInviteMessage({ caixinha, inviteUrl }) : ''),
    [open, caixinha, inviteUrl]
  );

  useEffect(() => {
    if (!open || !inviteUrl) {
      setQrDataUrl('');
      return;
    }
    setCopiedLink(false);
    let cancelled = false;
    QRCode.toDataURL(inviteUrl, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [open, inviteUrl]);

  async function handleCopyLink() {
    if (!inviteUrl) return;
    const ok = await copyToClipboard(inviteUrl);
    if (ok) {
      setCopiedLink(true);
      onNotify('Link de convite copiado!');
      setTimeout(() => setCopiedLink(false), 2200);
    }
  }

  async function handleShareInvite() {
    if (!inviteMessage) return;
    const res = await shareOrCopyText({
      title: `Convite — ${caixinha.name}`,
      text: inviteMessage,
    });
    if (res === 'shared') {
      onNotify('Compartilhamento aberto.');
    } else if (res === 'copied') {
      onNotify('Mensagem de convite copiada para colar no aplicativo desejado.');
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Convidar para a caixinha"
      subtitle={formatCaixinhaLabel(caixinha.name, caixinha.year, caixinha.id)}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Quem abrir este link ou escanear o QR Code fará login e já cairá no pré-cadastro com esta
          caixinha selecionada automaticamente — evitando erros de escolha.
        </p>

        <div className="flex flex-col items-center justify-center p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="QR Code de convite" className="w-48 h-48 object-contain" />
          ) : (
            <div className="w-48 h-48 flex items-center justify-center text-xs text-slate-500">
              Gerando QR Code...
            </div>
          )}
          <span className="mt-2 text-[11px] font-medium text-slate-700">
            Aponte a câmera para entrar no pré-cadastro
          </span>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Link direto de convite
          </label>
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 min-w-0">
              <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                readOnly
                value={inviteUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full bg-transparent text-xs font-mono text-slate-700 dark:text-slate-300 focus:outline-none truncate"
              />
            </div>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={handleShareInvite}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            Compartilhar convite com mensagem pronta
          </button>
        </div>
      </div>
    </Modal>
  );
}
