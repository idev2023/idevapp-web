/**
 * iDevApp short links: idevapp.me/s/<code> -> long URL, stored in Workers KV.
 *
 *   GET  /s/<code>            redirect (302) to the saved URL, or to the tool page when the code is unknown
 *   POST /api/short-link      {"url": "...", "code": "optional-custom-code"} -> {"short": "...", "code": "..."}
 *
 * The site itself stays static; this Worker only answers on the routes in wrangler.jsonc.
 * Environment:
 *   LINKS          KV namespace (required)
 *   CREATE_KEY     secret (optional). When set, creating a link needs the header "X-Create-Key: <value>",
 *                  so only you can make links. When not set, anyone can, limited by DAILY_LIMIT per IP.
 *   DAILY_LIMIT    links per IP per day when CREATE_KEY is not set (default 30)
 */

const CODE_RE = /^[A-Za-z0-9_-]{3,40}$/;
const ALPHABET = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/l/I
const RESERVED = new Set(['api', 'admin', 'tools', 'new', 'create', 's', 'en', 'www', 'static', 'assets']);
const MAX_URL = 2048;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function randomCode(len = 6) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return s;
}

/** Returns a normalised http(s) URL string, or an error message. */
export function checkUrl(raw, host) {
  if (typeof raw !== 'string') return { err: 'invalid_url' };
  let s = raw.trim();
  if (!s) return { err: 'invalid_url' };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  if (s.length > MAX_URL) return { err: 'url_too_long' };
  let u;
  try { u = new URL(s); } catch { return { err: 'invalid_url' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { err: 'invalid_url' };
  if (u.username || u.password) return { err: 'invalid_url' };
  const h = u.hostname.toLowerCase();
  if (!h.includes('.') || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') ||
      /^(\d+\.){3}\d+$/.test(h) || h.startsWith('[')) return { err: 'invalid_url' };
  // no short links to short links on this domain (redirect loops)
  if ((h === host || h === 'www.' + host) && u.pathname.startsWith('/s/')) return { err: 'loop' };
  return { url: u.toString() };
}

async function create(request, env, host) {
  if (env.CREATE_KEY && request.headers.get('x-create-key') !== env.CREATE_KEY) return json({ error: 'key_required' }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const checked = checkUrl(body && body.url, host);
  if (checked.err) return json({ error: checked.err }, 400);

  let code = typeof body.code === 'string' ? body.code.trim() : '';
  if (code) {
    if (!CODE_RE.test(code) || RESERVED.has(code.toLowerCase())) return json({ error: 'invalid_code' }, 400);
    if (await env.LINKS.get('l:' + code)) return json({ error: 'code_taken' }, 409);
  } else {
    for (let i = 0; i < 6 && !code; i++) {
      const c = randomCode(i < 3 ? 6 : 8);
      if (!(await env.LINKS.get('l:' + c))) code = c;
    }
    if (!code) return json({ error: 'try_again' }, 503);
  }

  if (!env.CREATE_KEY) {
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    const rlKey = `rl:${new Date().toISOString().slice(0, 10)}:${ip}`;
    const used = parseInt((await env.LINKS.get(rlKey)) || '0', 10);
    if (used >= parseInt(env.DAILY_LIMIT || '30', 10)) return json({ error: 'rate_limited' }, 429);
    await env.LINKS.put(rlKey, String(used + 1), { expirationTtl: 60 * 60 * 26 });
  }

  await env.LINKS.put('l:' + code, checked.url, {
    metadata: { created: new Date().toISOString() },
  });
  return json({ short: `https://${host}/s/${code}`, code, url: checked.url }, 201);
}

async function follow(code, env, host) {
  const target = CODE_RE.test(code) ? await env.LINKS.get('l:' + code, { cacheTtl: 300 }) : null;
  if (!target) {
    return Response.redirect(`https://${host}/tools/short-link/?notfound=${encodeURIComponent(code)}`, 302);
  }
  return new Response(null, {
    status: 302,
    headers: { location: target, 'cache-control': 'private, max-age=0', 'x-robots-tag': 'noindex' },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname.replace(/^www\./, '');
    if (url.pathname === '/api/short-link') {
      if (request.method === 'POST') return create(request, env, host);
      return json({ error: 'method_not_allowed' }, 405);
    }
    const m = url.pathname.match(/^\/s\/([^/]+)\/?$/);
    if (m && (request.method === 'GET' || request.method === 'HEAD')) return follow(decodeURIComponent(m[1]), env, host);
    if (url.pathname === '/s' || url.pathname === '/s/') return Response.redirect(`https://${host}/tools/short-link/`, 302);
    return new Response('Not found', { status: 404 });
  },
};
