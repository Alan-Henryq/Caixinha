import { useState } from 'react';
import { Copy, Check, Landmark, Pencil, QrCode } from 'lucide-react';
import { OfficialPix } from '../types';
import { copyToClipboard, PIX_TYPE_LABELS } from '../lib/finance';
import { PixQrModal } from './PixQrModal';

export function OfficialPixBanner({
  pix,
  canEdit,
  defaultAmount,
  txDescription,
  txid,
  onEdit,
  onCopied,
}: {
  pix: OfficialPix;
  canEdit: boolean;
  defaultAmount?: number;
  txDescription?: string;
  txid?: string;
  onEdit?: () => void;
  onCopied?: (msg: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  async function handleCopy() {
    if (!pix.key) return;
    const ok = await copyToClipboard(pix.key);
    if (ok) {
      setCopied(true);
      onCopied?.('Chave PIX da caixinha copiada.');
      setTimeout(() => setCopied(false), 2200);
    }
  }

  if (!pix.key && !pix.agency && !pix.account) {
    if (!canEdit) return null;
    return (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30">
        <div className="flex items-start gap-3">
          <Landmark className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <span className="font-semibold">PIX oficial ainda não cadastrado.</span>{' '}
            <span className="text-amber-800/80 dark:text-amber-300/80">
              Configure a chave PIX e a conta de recebimento para aparecer em destaque a todos os participantes.
            </span>
          </div>
        </div>
        {onEdit && (
          <button
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-700 hover:bg-amber-800 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            Cadastrar PIX
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-5 py-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-teal-700 dark:text-teal-400">
              Conta oficial para pagamentos
            </span>
            {pix.bankName && (
              <>
                <span aria-hidden="true">·</span>
                <span>{pix.bankName}</span>
              </>
            )}
            {pix.accountType && (
              <>
                <span aria-hidden="true">·</span>
                <span>{pix.accountType}</span>
              </>
            )}
            {(pix.agency || pix.account) && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {[
                    pix.agency ? `Ag. ${pix.agency}` : '',
                    pix.account ? `Conta ${pix.account}` : '',
                  ]
                    .filter(Boolean)
                    .join(' / ')}
                </span>
              </>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            {pix.key && (
              <span className="font-mono text-sm font-medium text-slate-900 dark:text-slate-100 break-all tabular-nums">
                {pix.key}
              </span>
            )}
            {pix.key && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {PIX_TYPE_LABELS[pix.keyType] || 'PIX'}
              </span>
            )}
            {pix.holderName && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Titular: {pix.holderName}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {pix.key && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar PIX'}
            </button>
          )}
          {pix.key && (
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              QR Code
            </button>
          )}
          {canEdit && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Editar
            </button>
          )}
        </div>
      </div>

      <PixQrModal
        open={qrOpen}
        pix={pix}
        defaultAmount={defaultAmount}
        description={txDescription}
        txid={txid}
        onClose={() => setQrOpen(false)}
        onNotify={(msg) => onCopied?.(msg)}
      />
    </>
  );
}
