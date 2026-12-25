// Cloudflare Pages Function: forward only to the operator-configured HTTPS API origin.
// No user-controlled destination, no shared caching of authenticated content.
export async function onRequest({ request, env }) {
  const json = (error, status) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
  let origin;
  try {
    origin = new URL(env.GHOSTQA_API_ORIGIN);
    if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw new Error('invalid');
    if (origin.origin === new URL(request.url).origin) throw new Error('loop');
  } catch { return json('GhostQA API is not configured. Contact the deployment administrator.', 503); }
  const incoming = new URL(request.url);
  if (!incoming.pathname.startsWith('/api/v1/')) return json('Endpoint not found', 404);
  const target = new URL(origin.origin);
  target.pathname = incoming.pathname;
  target.search = incoming.search;
  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.delete('x-forwarded-host');
  headers.delete('x-forwarded-for');
  try {
    const response = await fetch(target, { method: request.method, headers, body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body, redirect: 'manual', cache: 'no-store' });
    if (response.status >= 300 && response.status < 400) return json('Unexpected API redirect', 502);
    const out = new Headers(response.headers);
    out.set('Cache-Control','private, no-store');
    return new Response(response.body, { status: response.status, headers: out });
  } catch { return json('GhostQA API is unavailable. Please try again shortly.', 502); }
}
