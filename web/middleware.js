// Compatibility gateway for the old Vercel production project only.
// All new work lives on the GAVAI Pages site. No legacy API accepts requests.
const origin = 'https://gavai-henshin.pages.dev';
const publicRoutes = new Set(['/', '/lab', '/forge', '/vr', '/mirror', '/spatial', '/xrift', '/archive', '/gallery']);
const oldSuit = /^\/(?:s|ar|mirror)\/GAVAI-[A-Z0-9]{4,5}$/;
const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

export function middleware(request) {
  // Preview deployments and local development still run the original app.
  if (process.env.VERCEL_ENV !== 'production') return;

  const path = new URL(request.url).pathname;
  const read = request.method === 'GET' || request.method === 'HEAD';
  // Deliberately retain only immutable Next chunks, never the image proxy or
  // data endpoints. Keep write requests in the same retirement policy.
  if (read && path.startsWith('/_next/static/')) return;

  let decoded = path;
  try { decoded = decodeURIComponent(path); } catch { /* Unrecognized path. */ }
  if (!read || /^\/+api(?:\/|$)/i.test(decoded)) {
    return new Response(request.method === 'HEAD' ? null : JSON.stringify({
      error: 'legacy_api_retired',
      message: '旧サイトの受付は終了しました。SUIT LABをご利用ください。',
      site: origin + '/',
    }), { status: 410, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
  }

  // Whitelist the literal path alone. No Host, forwarded origin, query or
  // legacy user input enters Location. Browsers carry the recipe fragment.
  const known = publicRoutes.has(path) || oldSuit.test(path) ||
    path === '/ar/LOCAL' || path === '/mirror/LOCAL';
  return new Response(null, {
    status: 307,
    headers: { ...headers, Location: origin + (known ? path : '/') },
  });
}
