import { Caixinha, LedgerEntry, OfficialPix, PixKeyType } from '../types';
import {
  copyToClipboard,
  formatBRL,
  formatCaixinhaLabel,
  formatDateBR,
  getLedgerTypeLabel,
  isEntryOverdue,
  calculateLateInterest,
  MinInterestEntryState,
  PIX_TYPE_LABELS,
} from './finance';

function stripAccentsAndUpper(value: string, maxLen: number): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 .\-/]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .slice(0, maxLen);
}

function sanitizeTxid(value?: string): string {
  if (!value) return '***';
  const clean = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 25);
  return clean || '***';
}

function emvField(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function normalizePixKeyForBrCode(key: string, keyType: PixKeyType): string {
  const trimmed = key.trim();
  if (!trimmed) return '';
  if (keyType === 'cpf') {
    return trimmed.replace(/\D/g, '');
  }
  if (keyType === 'phone') {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length === 10 || digits.length === 11) {
      return `+55${digits}`;
    }
    if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
      return `+${digits}`;
    }
    return trimmed.startsWith('+') ? `+${digits}` : digits;
  }
  if (keyType === 'email') {
    return trimmed.toLowerCase();
  }
  if (keyType === 'random') {
    return trimmed.toLowerCase();
  }
  return trimmed;
}

export function buildPixPayload({
  pix,
  amount,
  txid,
  city = 'BRASIL',
  description,
}: {
  pix: OfficialPix;
  amount?: number;
  txid?: string;
  city?: string;
  description?: string;
}): string {
  const normalizedKey = normalizePixKeyForBrCode(pix.key, pix.keyType);
  if (!normalizedKey) return '';

  const merchantName = stripAccentsAndUpper(pix.holderName || 'CAIXINHA FACIL', 25) || 'CAIXINHA FACIL';
  const merchantCity = stripAccentsAndUpper(city || 'BRASIL', 15) || 'BRASIL';
  const cleanTxid = sanitizeTxid(txid);

  let guiAndKey = emvField('00', 'br.gov.bcb.pix') + emvField('01', normalizedKey);
  if (description) {
    // Max length inside tag 26 to stay well under EMV 99-char limit
    const maxDescLen = Math.max(0, 95 - guiAndKey.length - 4);
    const cleanDesc = stripAccentsAndUpper(description, Math.min(40, maxDescLen));
    if (cleanDesc) {
      guiAndKey += emvField('02', cleanDesc);
    }
  }

  let body = '';
  body += emvField('00', '01'); // Payload Format Indicator
  body += emvField('26', guiAndKey); // Merchant Account Information (PIX)
  body += emvField('52', '0000'); // Merchant Category Code
  body += emvField('53', '986'); // Currency BRL

  if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
    body += emvField('54', amount.toFixed(2));
  }

  body += emvField('58', 'BR'); // Country Code
  body += emvField('59', merchantName); // Merchant Name
  body += emvField('60', merchantCity); // Merchant City
  body += emvField('62', emvField('05', cleanTxid)); // Additional Data Field Template

  const payloadWithoutCrc = `${body}6304`;
  return `${payloadWithoutCrc}${crc16Ccitt(payloadWithoutCrc)}`;
}

export function canShareNative(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export async function shareOrCopyText({
  title,
  text,
}: {
  title?: string;
  text: string;
}): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (canShareNative()) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fallback para copiar quando o navegador/iframe bloqueia o share
    }
  }
  const ok = await copyToClipboard(text);
  return ok ? 'copied' : 'failed';
}

export function buildInviteUrl(caixinhaId: string): string {
  if (typeof window === 'undefined') return `?convite=${encodeURIComponent(caixinhaId)}`;
  return `${window.location.origin}${window.location.pathname}?convite=${encodeURIComponent(caixinhaId)}`;
}

export function formatOfficialPixBlock(pix: OfficialPix, amount?: number, txLabel?: string): string {
  if (!pix.key) return '';
  const typeLabel = PIX_TYPE_LABELS[pix.keyType] || 'PIX';
  const lines = [
    `*PIX oficial (${typeLabel}):* ${pix.key}`,
    pix.holderName ? `Titular: ${pix.holderName}${pix.bankName ? ` · ${pix.bankName}` : ''}` : '',
  ].filter(Boolean);

  const brcode = buildPixPayload({
    pix,
    amount,
    txid: txLabel,
  });
  if (brcode) {
    lines.push('', '*PIX Copia e Cola:*', brcode);
  }
  return lines.join('\n');
}

export function buildReminderMessage({
  caixinha,
  entry,
}: {
  caixinha: Caixinha;
  entry: LedgerEntry;
}): string {
  const firstName = (entry.memberName || '').split(' ')[0] || 'Participante';
  const remaining = Math.max(0, entry.expectedAmount - entry.paidAmount);
  const amount = remaining > 0 ? remaining : entry.expectedAmount;
  const pixBlock = formatOfficialPixBlock(
    caixinha.officialPix,
    amount,
    entry.id.slice(0, 20)
  );

  return [
    `Olá, ${firstName}! Tudo bem?`,
    '',
    `Passando para lembrar do vencimento na caixinha *${caixinha.name} (${caixinha.year})*:`,
    `• Item: ${entry.label}`,
    `• Valor: *${formatBRL(amount)}*`,
    `• Vencimento: ${formatDateBR(entry.dueDate)}`,
    ...(pixBlock ? ['', pixBlock] : []),
    '',
    'Após o pagamento, lembre de enviar o comprovante pelo aplicativo. Qualquer dúvida estou à disposição!',
  ].join('\n');
}

export function buildOverdueMessage({
  caixinha,
  entry,
}: {
  caixinha: Caixinha;
  entry: LedgerEntry;
}): string {
  const firstName = (entry.memberName || '').split(' ')[0] || 'Participante';
  const late =
    entry.type === 'installment'
      ? calculateLateInterest(entry.expectedAmount, entry.dueDate, caixinha.rules.lateInterestRate)
      : null;
  const totalDue = late?.isLate
    ? Number(late.totalDue.toFixed(2))
    : Math.max(0, entry.expectedAmount - entry.paidAmount) || entry.expectedAmount;

  const pixBlock = formatOfficialPixBlock(
    caixinha.officialPix,
    totalDue,
    entry.id.slice(0, 20)
  );

  return [
    `Olá, ${firstName}! Tudo bem?`,
    '',
    `Identificamos uma pendência em aberto na caixinha *${caixinha.name} (${caixinha.year})*:`,
    `• Item: ${entry.label}`,
    `• Vencimento original: ${formatDateBR(entry.dueDate)}`,
    `• Valor original: ${formatBRL(entry.expectedAmount)}`,
    ...(late?.isLate
      ? [
          `• Juros de atraso (${late.monthsLate} ${late.monthsLate === 1 ? 'mês' : 'meses'}): ${formatBRL(late.interest)}`,
          `• *Total atualizado: ${formatBRL(totalDue)}*`,
        ]
      : [`• *Total em aberto: ${formatBRL(totalDue)}*`]),
    ...(pixBlock ? ['', pixBlock] : []),
    '',
    'Assim que realizar o pagamento, envie o comprovante pelo app para darmos baixa. Obrigado!',
  ].join('\n');
}

export function buildPaymentConfirmationMessage({
  caixinha,
  entry,
}: {
  caixinha: Caixinha;
  entry: LedgerEntry;
}): string {
  const firstName = (entry.memberName || '').split(' ')[0] || 'Participante';
  const paidVal = entry.paidAmount > 0 ? entry.paidAmount : entry.expectedAmount;
  return [
    `Olá, ${firstName}!`,
    '',
    `Confirmamos o recebimento do seu pagamento na caixinha *${caixinha.name} (${caixinha.year})*:`,
    `• Item: ${entry.label} (${getLedgerTypeLabel(entry.type)})`,
    `• Valor confirmado: *${formatBRL(paidVal)}*`,
    entry.paidDate ? `• Data da baixa: ${formatDateBR(entry.paidDate)}` : '',
    '',
    'Seu extrato no aplicativo já está atualizado. Obrigado por manter em dia!',
  ]
    .filter((line, i, arr) => line !== '' || arr[i - 1] !== '')
    .join('\n');
}

export function buildGroupPendingSummaryMessage({
  caixinha,
  entries,
  filterLabel,
  minInterestMap,
}: {
  caixinha: Caixinha;
  entries: LedgerEntry[];
  filterLabel?: string;
  minInterestMap?: Map<string, MinInterestEntryState>;
}): string {
  const openEntries = entries.filter((e) => {
    if (e.status === 'paid' || e.status === 'in_review' || e.status === 'waived') return false;
    if (minInterestMap?.get(e.id)?.locked) return false;
    return true;
  });
  if (openEntries.length === 0) {
    return [
      `*${caixinha.name} (${caixinha.year})*`,
      filterLabel ? `Filtro: ${filterLabel}` : '',
      '',
      'Nenhuma pendência em aberto neste filtro! Parabéns a todos por manterem a caixinha em dia!',
    ]
      .filter(Boolean)
      .join('\n');
  }

  const byMember = new Map<string, { name: string; count: number; total: number; overdueCount: number }>();
  let grandTotal = 0;

  for (const e of openEntries) {
    const miState = minInterestMap?.get(e.id);
    const overdue = isEntryOverdue(e, undefined, miState);
    const late =
      overdue && e.type === 'installment'
        ? calculateLateInterest(e.expectedAmount, e.dueDate, caixinha.rules.lateInterestRate)
        : null;
    const due = late?.isLate
      ? late.totalDue
      : miState && miState.state === 'partial_offset'
        ? miState.effectiveRemaining
        : Math.max(0, e.expectedAmount - e.paidAmount) || e.expectedAmount;
    grandTotal += due;

    const current = byMember.get(e.memberId) || {
      name: e.memberName,
      count: 0,
      total: 0,
      overdueCount: 0,
    };
    current.count += 1;
    current.total += due;
    if (overdue) current.overdueCount += 1;
    byMember.set(e.memberId, current);
  }

  const rows = Array.from(byMember.values()).sort((a, b) => a.name.localeCompare(b.name));
  const pixBlock = caixinha.officialPix.key
    ? `\n*PIX oficial (${PIX_TYPE_LABELS[caixinha.officialPix.keyType] || 'PIX'}):* ${caixinha.officialPix.key}${
        caixinha.officialPix.holderName ? `\nTitular: ${caixinha.officialPix.holderName}` : ''
      }`
    : '';

  return [
    `*Resumo de pendências — ${caixinha.name} (${caixinha.year})*`,
    ...(filterLabel ? [`Recorte: ${filterLabel}`] : []),
    '',
    ...rows.map(
      (r) =>
        `• ${r.name}: ${r.count} ${r.count === 1 ? 'item' : 'itens'} (${formatBRL(r.total)})${
          r.overdueCount > 0 ? ` — ${r.overdueCount} atrasado${r.overdueCount === 1 ? '' : 's'}` : ''
        }`
    ),
    '',
    `*Total em aberto:* ${formatBRL(grandTotal)}`,
    ...(pixBlock ? [pixBlock] : []),
    '',
    'Quem já pagou, por favor envie o comprovante pelo aplicativo para darmos baixa.',
  ].join('\n');
}

export function buildInviteMessage({
  caixinha,
  inviteUrl,
}: {
  caixinha: Caixinha;
  inviteUrl: string;
}): string {
  const label = formatCaixinhaLabel(caixinha.name, caixinha.year, caixinha.id);
  return [
    `Você foi convidado(a) para participar da caixinha *${label}*!`,
    '',
    'Clique no link abaixo para fazer seu login e enviar seu pré-cadastro já direcionado para esta caixinha:',
    inviteUrl,
    '',
    'No cadastro, já deixe seu telefone e chaves PIX preenchidos para facilitar a aprovação.',
  ].join('\n');
}

export function buildNoticeShareMessage({
  caixinha,
  text,
}: {
  caixinha: Caixinha;
  text: string;
}): string {
  return [
    `*Aviso — ${caixinha.name} (${caixinha.year})*`,
    '',
    text.trim(),
  ].join('\n');
}
