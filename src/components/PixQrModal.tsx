import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode, Share2 } from 'lucide-react';
import { OfficialPix } from '../types';
import { copyToClipboard, formatBRL, PIX_TYPE_LABELS } from '../lib/finance';
import { buildPixPayload, shareOrCopyText } from '../lib/pixPayload';
import { Modal } from './Modal';

export function PixQrModal({
  open,
  pix,
  defaultAmount,
  title = 'PIX Copia e Cola e QR Code',
  description,
  txid,
  onClose,
  onNotify,
}: {
  open: boolean;
  pix: OfficialPix;
  defaultAmount?: number;
  title?: string;
  description?: string;
  txid?: string;
  onClose: () => void;
  onNotify: (msg: string) => void;
}) {
  const [amountInput, setAmountInput] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (open) {
      setAmountInput(
        typeof defaultAmount === 'number' && defaultAmount > 0 ? defaultAmount.toFixed(2) : ''
      );
      setCopiedCode(false);
    }
  }, [open, defaultAmount]);

  const parsedAmount = useMemo(() => {
    const normalized = amountInput.replace(',', '.').trim();
    if (!normalized) return undefined;
    const n = Number(normalized);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }, [amountInput]);

  const payload = useMemo(() => {
    if (!open || !pix.key) return '';
    return buildPixPayload({
      pix,
      amount: parsedAmount,
      txid,
      description,
    });
  }, [open, pix, parsedAmount, txid, description]);

  useEffect(() => {
    if (!open || !payload) {
      setQrDataUrl('');
      setQrError('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(payload, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
          setQrError('');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrError('Não foi possível gerar o QR Code agora.');
          setQrDataUrl('');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, payload]);

  async function handleCopyCode() {
    if (!payload) return;
    const ok = await copyToClipboard(payload);
    if (ok) {
      setCopiedCode(true);
      onNotify('Código PIX Copia e Cola copiado!');
      setTimeout(() => setCopiedCode(false), 2200);
    }
  }

  async function handleShareCode() {
    if (!payload) return;
    const lines = [
      description ? `*Pagamento PIX — ${description}*` : '*Pagamento PIX*',
      parsedAmount ? `Valor: *${formatBRL(parsedAmount)}*` : '',
      pix.holderName ? `Titular: ${pix.holderName}${pix.bankName ? ` · ${pix.bankName}` : ''}` : '',
      `Chave (${PIX_TYPE_LABELS[pix.keyType] || 'PIX'}): ${pix.key}`,
      '',
      '*PIX Copia e Cola:*',
      payload,
    ].filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '');

    const res = await shareOrCopyText({
      title: 'Pagamento PIX',
      text: lines.join('\n'),
    });
    if (res === 'shared') {
      onNotify('Compartilhamento aberto.');
    } else if (res === 'copied') {
      onNotify('Texto com PIX Copia e Cola copiado para colar em qualquer app.');
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={description || `Chave ${PIX_TYPE_LABELS[pix.keyType] || 'PIX'}: ${pix.key}`}
      maxWidth="max-w-md"
    >
      {!pix.key ? (
        <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
          Configure primeiro a chave PIX oficial da caixinha em Configurações para gerar QR Codes e
          códigos Copia e Cola.
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Valor no QR Code (R$, opcional)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="Deixe vazio para valor livre"
                className="flex-1 px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              {amountInput && (
                <button
                  type="button"
                  onClick={() => setAmountInput('')}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Livre
                </button>
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {parsedAmount
                ? `Ao ler o QR Code, o banco já preenche ${formatBRL(parsedAmount)}.`
                : 'Sem valor fixo: quem pagar digita o valor no app do banco.'}
            </p>
          </div>

          <div className="flex flex-col items-center justify-center p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR Code PIX"
                className="w-56 h-56 object-contain"
              />
            ) : (
              <div className="w-56 h-56 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                <QrCode className="w-8 h-8 opacity-40" />
                <span>{qrError || 'Gerando QR Code...'}</span>
              </div>
            )}
            <div className="mt-2 text-center text-[11px] text-slate-600">
              <div className="font-medium text-slate-900">
                {pix.holderName || 'Caixinha Fácil'}
                {pix.bankName ? ` · ${pix.bankName}` : ''}
              </div>
              {parsedAmount && (
                <div className="font-mono font-bold text-teal-700 text-sm tabular-nums mt-0.5">
                  {formatBRL(parsedAmount)}
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              PIX Copia e Cola
            </label>
            <textarea
              readOnly
              rows={3}
              value={payload}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full px-3 py-2 text-[11px] font-mono break-all rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
            >
              {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedCode ? 'Código copiado' : 'Copiar código PIX'}
            </button>
            <button
              type="button"
              onClick={handleShareCode}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              Compartilhar
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
