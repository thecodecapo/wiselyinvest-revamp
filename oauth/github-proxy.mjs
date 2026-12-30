// The CMS talks to GitHub through here (backend.api_root in public/admin/config.yml).
// People with a username and password act with the server's CMS_GITHUB_TOKEN, which never reaches the browser.
// People who logged in with GitHub keep using their own token. Only CMS_REPO can be reached.
import { isSessionToken, sessionUser } from './accounts.mjs';

const { CMS_REPO = 'thecodecapo/wiselyinvest-revamp', CMS_GITHUB_TOKEN, GITHUB_API_URL = 'https://api.github.com' } = process.env;
const MAX_BODY = 40_000_000; // a 25 MB presentation grows by a third when encoded

function isAllowed(path) {
  let plain;
  try { plain = decodeURIComponent(path); } catch { return false; } // the CMS sends file paths with %2F
  if (/[\\%]/.test(plain) || plain.split('/').some((part) => part === '.' || part === '..')) return false;
  return path === '/user' || /^\/users\/[\w-]+$/.test(path) || path === `/repos/${CMS_REPO}` || path.startsWith(`/repos/${CMS_REPO}/`);
}

export async function handleGitHub(req, res, url, headers) {
  const reply = (status, message) => res.writeHead(status, { ...headers, 'Content-Type': 'application/json' }).end(JSON.stringify({ message }));
  const path = url.pathname.slice('/github'.length);
  if (!isAllowed(path)) return reply(403, 'Not allowed.');
  let token = /^(?:token|Bearer) (\S+)$/i.exec(req.headers.authorization || '')?.[1];
  if (!token) return reply(401, 'Please log in.');
  if (isSessionToken(token)) {
    const user = sessionUser(token);
    if (!user) return reply(401, 'Your login has expired. Please log in again.');
    if (path === '/user') return res.writeHead(200, { ...headers, 'Content-Type': 'application/json' }).end(JSON.stringify({ id: 0, login: user, name: user, avatar_url: '' }));
    if (!CMS_GITHUB_TOKEN) return reply(503, 'Editing is not set up for this login yet (CMS_GITHUB_TOKEN is missing on the server).');
    token = CMS_GITHUB_TOKEN;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) return reply(413, 'The file is too large.');
    chunks.push(chunk);
  }
  const upstream = await fetch(`${GITHUB_API_URL}${path}${url.search}`, {
    method: req.method,
    headers: {
      Authorization: `Bearer ${token}`,
      'User-Agent': 'cms-admin-api',
      Accept: req.headers.accept || 'application/vnd.github+json',
      ...(req.headers['content-type'] ? { 'Content-Type': req.headers['content-type'] } : {}),
    },
    body: size ? Buffer.concat(chunks) : undefined,
  });
  const out = { ...headers, 'Content-Type': upstream.headers.get('content-type') || 'application/json' };
  // Paging links must come back through here, or the browser would call GitHub with a login it does not know.
  const link = upstream.headers.get('link');
  if (link) out.Link = link.replaceAll(GITHUB_API_URL, `https://${req.headers.host}/github`).replace(/\/repositories\/\d+\//g, `/repos/${CMS_REPO}/`);
  res.writeHead(upstream.status, out).end(Buffer.from(await upstream.arrayBuffer()));
}
