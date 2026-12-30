// Admin server. Plain Node, so it runs on any host:
//   /auth, /login, /callback  login for the CMS and the submissions page (accounts.mjs, or GitHub)
//   /github/*                 the CMS's access to the content repo (github-proxy.mjs)
//   /leads*                   contact submissions (leads.mjs)
//   /review*                  AI summary for the portfolio review page (review.mjs)
// Settings are listed in the README under "Admin server".
import http from 'node:http';
import crypto from 'node:crypto';
import { hasAccounts, logIn } from './accounts.mjs';
import { handleGitHub } from './github-proxy.mjs';
import { handleLeads, rateLimit, visitorIp } from './leads.mjs';
import { handleReview } from './review.mjs';

const { GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, ALLOWED_ORIGIN = '', PORT = 10000 } = process.env;
const origins = ALLOWED_ORIGIN.split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
const states = new Map(); // state -> expiry

// Hands the result to the page that opened the pop-up, in the format Decap CMS expects.
const page = (status, payload) => `<!doctype html><meta charset="utf-8"><body><script>
(function () {
  var origins = ${JSON.stringify(origins)};
  var msg = 'authorization:github:${status}:' + ${JSON.stringify(JSON.stringify(payload)).replace(/</g, '\\u003c')};
  function receive(e) {
    if (origins.length && origins.indexOf(e.origin) === -1) return;
    window.opener.postMessage(msg, e.origin);
    window.removeEventListener('message', receive);
  }
  window.addEventListener('message', receive);
  window.opener.postMessage('authorizing:github', '*');
})();
</script></body>`;

const loginPage = (scope, error = '') => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Log in | Wisely Invest admin</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#eef8f0;color:#0f1411;font:17px/1.5 system-ui,sans-serif}main{box-sizing:border-box;width:min(380px,92vw);background:#fff;border-radius:10px;padding:28px}h1{font-size:1.5rem;margin:0 0 18px}label{display:block;margin-bottom:14px}input{box-sizing:border-box;width:100%;min-height:48px;margin-top:4px;padding:0 12px;font:inherit;border:1px solid #b9c4bd;border-radius:6px}button{width:100%;min-height:50px;border:0;border-radius:6px;background:#34b552;color:#0f1411;font:600 1rem system-ui,sans-serif;cursor:pointer}p{margin:0 0 14px}.err{color:#a3261b;font-weight:600}a{display:block;margin-top:18px;color:#1c7a34;font-size:.95rem}</style>
<main><h1>Wisely Invest admin</h1>${error && `<p class="err" role="alert">${error}</p>`}
<form method="post" action="/login"><label>Username<input name="username" autocomplete="username" autocapitalize="none" required autofocus></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button>Log in</button></form>
${GITHUB_CLIENT_ID ? `<a href="/auth/github?scope=${encodeURIComponent(scope)}">Log in with GitHub instead</a>` : ''}</main></html>`;

const html = (res, body, status = 200) => res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY' }).end(body);

function corsHeaders(req) {
  const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
  const { origin } = req.headers;
  if (origin && (!origins.length || origins.includes(origin))) {
    Object.assign(headers, {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE',
      'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] || 'Authorization, Content-Type',
      'Access-Control-Expose-Headers': 'Link',
      'Access-Control-Max-Age': '600',
    });
  }
  return headers;
}

async function handle(req, res) {
  const url = new URL(req.url, `https://${req.headers.host}`);
  const path = url.pathname;
  const api = /^\/(leads|github|review)(\/|$)/.exec(path)?.[1];
  if (api) {
    const headers = corsHeaders(req);
    if (req.method === 'OPTIONS') return res.writeHead(204, headers).end();
    if (api === 'review') return handleReview(req, res, path, headers);
    return api === 'leads' ? handleLeads(req, res, path, headers) : handleGitHub(req, res, url, headers);
  }
  const scope = url.searchParams.get('scope') || 'repo';
  if (path === '/auth' && hasAccounts) return html(res, loginPage(scope));
  if (path === '/login' && req.method === 'POST') {
    // Without a known site address the session could be handed to any website that opens this page.
    if (!origins.length) return html(res, loginPage(scope, 'ALLOWED_ORIGIN is not set on the server.'), 503);
    let body = '';
    for await (const chunk of req) { body += chunk; if (body.length > 2000) break; }
    const form = new URLSearchParams(body);
    rateLimit(`login ${visitorIp(req)}`, 20);
    rateLimit(`login as ${(form.get('username') || '').toLowerCase()}`, 10); // addresses can be faked
    const token = await logIn(form.get('username') || '', form.get('password') || '');
    return token ? html(res, page('success', { token, provider: 'github' })) : html(res, loginPage(scope, 'That username or password is not right.'), 401);
  }
  if (path === '/auth' || path === '/auth/github') {
    const state = crypto.randomBytes(16).toString('hex');
    states.set(state, Date.now() + 10 * 60 * 1000);
    const gh = new URL('https://github.com/login/oauth/authorize');
    gh.searchParams.set('client_id', GITHUB_CLIENT_ID);
    gh.searchParams.set('scope', scope);
    gh.searchParams.set('state', state);
    gh.searchParams.set('redirect_uri', `https://${req.headers.host}/callback`);
    return res.writeHead(302, { Location: gh.toString() }).end();
  }
  if (path === '/callback') {
    const state = url.searchParams.get('state');
    const exp = states.get(state);
    states.delete(state);
    if (!exp || exp < Date.now()) throw new Error('Login expired. Close this window and try again.');
    const r = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: GITHUB_CLIENT_ID, client_secret: GITHUB_CLIENT_SECRET, code: url.searchParams.get('code') }),
    });
    const data = await r.json();
    if (!data.access_token) throw new Error(data.error_description || 'GitHub did not return a token.');
    return html(res, page('success', { token: data.access_token, provider: 'github' }));
  }
  return res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
}

http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error(`${req.method} failed:`, err.message);
    if (res.headersSent) return res.end();
    if (err.status === 429) return html(res, loginPage('repo', err.message), 429);
    return html(res, page('error', { message: String(err.message || err) }));
  });
}).listen(PORT, () => console.log(`Admin server listening on ${PORT}`));
