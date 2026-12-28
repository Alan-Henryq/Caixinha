const SHARE_CACHE_NAME = 'cf-shared-receipt-v1';
const SHARE_CACHE_KEY = '/__shared-receipt__';

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'POST') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin || url.pathname !== '/share-receipt') {
    return;
  }

  event.respondWith(
    (async () => {
      try {
        const formData = await request.formData();
        const files = formData.getAll('receipt');
        const file = files.find((item) => item && typeof item === 'object' && 'arrayBuffer' in item && item.size > 0);

        if (!file) {
          return Response.redirect('/?comprovante=vazio', 303);
        }

        const buffer = await file.arrayBuffer();
        const contentType = file.type || 'application/octet-stream';
        const fileName = file.name || 'comprovante';

        const cache = await caches.open(SHARE_CACHE_NAME);
        const headers = new Headers({
          'Content-Type': contentType,
          'X-Shared-File-Name': encodeURIComponent(fileName),
          'X-Shared-Timestamp': String(Date.now()),
        });

        await cache.put(SHARE_CACHE_KEY, new Response(buffer, { headers }));
        return Response.redirect('/?comprovante=compartilhado', 303);
      } catch {
        return Response.redirect('/?comprovante=erro', 303);
      }
    })()
  );
});
