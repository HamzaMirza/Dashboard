const COOKIE_NAME = 'hm_dash_session';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualStr(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

async function computeSessionMac(secret, payload) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return toHex(sig);
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

async function isAuthorizedRequest(request, secret) {
  const auth = request.headers.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer && timingSafeEqualStr(bearer, secret)) {
      return true;
    }
  }

  const cookies = parseCookies(request.headers.get('Cookie'));
  const sessionVal = cookies[COOKIE_NAME];
  if (!sessionVal || !/^\d+\.[0-9a-f]{64}$/.test(sessionVal)) return false;

  const [expStr, sig] = sessionVal.split('.');
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = await computeSessionMac(secret, `v1:${expStr}`);
  return timingSafeEqualStr(sig, expected);
}

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderLoginHtml(errorMsg = '') {
  const errBlock = errorMsg
    ? `<div class="err" role="alert">${escHtml(errorMsg)}</div>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Owner Sign In — HamzaMirza Dashboards</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; display: grid; place-items: center;
      background: #0b0f17; color: #f3f4f6;
      font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      padding: 20px;
    }
    .card {
      width: 100%; max-width: 420px; background: #111827;
      border: 1px solid #263147; border-radius: 16px; padding: 28px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.45);
    }
    .badge {
      display: inline-block; font-family: ui-monospace, monospace; font-size: 11px;
      color: #60a5fa; border: 1px solid #2563eb; border-radius: 999px;
      padding: 3px 10px; margin-bottom: 12px;
    }
    h1 { margin: 0 0 6px; font-size: 20px; }
    p { margin: 0 0 20px; font-size: 13px; color: #9ca3af; line-height: 1.5; }
    label { display: block; font-size: 12px; font-weight: 600; margin-bottom: 6px; color: #cbd5e1; }
    input {
      width: 100%; padding: 11px 12px; border-radius: 10px;
      border: 1px solid #334155; background: #0b0f17; color: #f8fafc;
      font-family: ui-monospace, monospace; font-size: 13px; margin-bottom: 14px;
    }
    input:focus { outline: 2px solid #2563eb; border-color: #2563eb; }
    button {
      width: 100%; padding: 11px 14px; border: 0; border-radius: 10px;
      background: #2563eb; color: #fff; font-weight: 600; font-size: 14px; cursor: pointer;
    }
    button:hover { background: #1d4ed8; }
    .err {
      background: rgba(220,38,38,0.14); border: 1px solid #dc2626;
      color: #fca5a5; font-size: 12px; padding: 10px 12px;
      border-radius: 10px; margin-bottom: 14px;
    }
  </style>
</head>
<body>
  <main class="card">
    <span class="badge">OWNER-ONLY ACCESS</span>
    <h1>HamzaMirza Dashboards</h1>
    <p>Enter your private access token to view project progress dashboards.</p>
    ${errBlock}
    <form method="POST" action="/api/login">
      <label for="token">Access Token</label>
      <input id="token" name="token" type="password" autocomplete="current-password" required placeholder="Paste your 64-char access token" />
      <button type="submit">Unlock Dashboard</button>
    </form>
  </main>
</body>
</html>`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const secret = (env.DASHBOARD_AUTH_TOKEN || '').trim();

    if (!secret) {
      return new Response(
        '503 Service Unavailable — DASHBOARD_AUTH_TOKEN secret is not configured in Cloudflare Workers. Configure it under Settings -> Variables and Secrets (see README.md).',
        {
          status: 503,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow',
          },
        },
      );
    }

    const isHttps = url.protocol === 'https:';
    const secureFlag = isHttps ? '; Secure' : '';

    if (url.pathname === '/api/logout' && request.method === 'POST') {
      return new Response(null, {
        status: 303,
        headers: {
          Location: '/',
          'Set-Cookie': `${COOKIE_NAME}=; HttpOnly${secureFlag}; SameSite=Strict; Path=/; Max-Age=0`,
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      });
    }

    if (url.pathname === '/api/login' && request.method === 'POST') {
      let submitted = '';
      const ct = request.headers.get('Content-Type') || '';
      if (ct.includes('application/json')) {
        try {
          const body = await request.json();
          submitted = typeof body?.token === 'string' ? body.token.trim() : '';
        } catch {
          submitted = '';
        }
      } else {
        try {
          const form = await request.formData();
          submitted = String(form.get('token') || '').trim();
        } catch {
          submitted = '';
        }
      }

      if (!submitted || !timingSafeEqualStr(submitted, secret)) {
        return new Response(renderLoginHtml('Invalid access token. Access denied.'), {
          status: 401,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow',
          },
        });
      }

      const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC;
      const sig = await computeSessionMac(secret, `v1:${exp}`);
      const cookieVal = `${exp}.${sig}`;
      const redirectTo = url.searchParams.get('next') || '';
      let safeRedirect = '/iaas/';
      if (redirectTo.startsWith('/') && !redirectTo.startsWith('//') && !redirectTo.includes('\\')) {
        try {
          const parsed = new URL(redirectTo, url.origin);
          if (parsed.origin === url.origin) {
            safeRedirect = parsed.pathname + parsed.search;
          }
        } catch {
          safeRedirect = '/iaas/';
        }
      }

      return new Response(null, {
        status: 303,
        headers: {
          Location: safeRedirect,
          'Set-Cookie': `${COOKIE_NAME}=${encodeURIComponent(cookieVal)}; HttpOnly${secureFlag}; SameSite=Strict; Path=/; Max-Age=${SESSION_MAX_AGE_SEC}`,
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      });
    }

    const authed = await isAuthorizedRequest(request, secret);
    if (!authed) {
      return new Response(renderLoginHtml(), {
        status: 401,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      });
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);
    headers.set('Cache-Control', 'private, no-store');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  },
};
