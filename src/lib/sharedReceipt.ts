const SHARE_CACHE_NAME = 'cf-shared-receipt-v1';
const SHARE_CACHE_KEY = '/__shared-receipt__';

export type SharedReceiptUrlFlag = 'compartilhado' | 'vazio' | 'erro' | null;

export function readSharedReceiptFlagFromUrl(): SharedReceiptUrlFlag {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get('comprovante');
    if (val === 'compartilhado' || val === 'vazio' || val === 'erro') {
      params.delete('comprovante');
      const qs = params.toString();
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export async function consumeSharedReceipt(): Promise<File | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(SHARE_CACHE_NAME);
    const response = await cache.match(SHARE_CACHE_KEY);
    if (!response) return null;

    const blob = await response.blob();
    const rawName = response.headers.get('X-Shared-File-Name') || 'comprovante.jpg';
    let fileName = 'comprovante.jpg';
    try {
      fileName = decodeURIComponent(rawName);
    } catch {
      fileName = rawName;
    }
    const headerType = response.headers.get('Content-Type') || blob.type || '';
    const isPdf = headerType === 'application/pdf' || /\.pdf$/i.test(fileName);
    const mimeType = isPdf
      ? 'application/pdf'
      : headerType && headerType !== 'application/octet-stream'
        ? headerType
        : 'image/jpeg';

    await cache.delete(SHARE_CACHE_KEY);
    if (blob.size === 0) return null;

    return new File([blob], fileName, { type: mimeType });
  } catch {
    return null;
  }
}
