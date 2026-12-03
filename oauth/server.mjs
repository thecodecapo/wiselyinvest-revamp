// Minimal GitHub OAuth handler for Decap CMS (no dependencies).
// Env: GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, ALLOWED_ORIGIN (e.g. https://www.wiselyinvest.com)
import http from 'node:http';
import crypto from 'node:crypto';

const { GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, ALLOWED_ORIGIN = '', PORT = 10000 } = process.env;
const origins = ALLOWED_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
const states = new Map(); // state -> expiry

const page = (status, payload) => `<!doctype html><meta charset="utf-8"><body><script>
(function () {
  var origins = ${JSON.stringify(origins)};
  var msg = 'authorization:github:${status}:' + ${JSON.stringify(JSON.stringify(payload))};
  function receive(e) {
    if (origins.length && origins.indexOf(e.origin) === -1) return;
    window.opener.postMessage(msg, e.origin);
    window.removeEventListener('message', receive);
  }
  window.addEventListener('message', receive);
  window.opener.postMessage('authorizing:github', '*');
})();
</script></body>`;

http.createServer(async (req, res) => {
  const url = new URL(req.url, `https://${req.headers.host}`);
  try {
    if (url.pathname === '/auth') {
      const state = crypto.randomBytes(16).toString('hex');
      states.set(state, Date.now() + 10 * 60 * 1000);
      const gh = new URL('https://github.com/login/oauth/authorize');
      gh.searchParams.set('client_id', GITHUB_CLIENT_ID);
      gh.searchParams.set('scope', url.searchParams.get('scope') || 'repo');
      gh.searchParams.set('state', state);
      gh.searchParams.set('redirect_uri', `https://${req.headers.host}/callback`);
      res.writeHead(302, { Location: gh.toString() }).end();
      return;
    }
    if (url.pathname === '/callback') {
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
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(page('success', { token: data.access_token, provider: 'github' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
  } catch (err) {
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(page('error', { message: String(err.message || err) }));
  }
}).listen(PORT, () => console.log(`Decap OAuth listening on ${PORT}`));
