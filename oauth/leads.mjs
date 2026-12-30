// Contact submissions: stores website forms and lets staff read them. Anyone may POST. Reading and deleting
// needs an admin login: a username and password (accounts.mjs), or a GitHub login that this app issued
// for someone with write access to CMS_REPO.
// With DATABASE_URL set, submissions go to that Postgres database. Without it they are held in memory for
// demos: they disappear when the server restarts, so do not collect real enquiries that way.
import crypto from 'node:crypto';
import { isSessionToken, sessionUser } from './accounts.mjs';

const { DATABASE_URL, CMS_REPO = 'thecodecapo/wiselyinvest-revamp', GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_API_URL = 'https://api.github.com' } = process.env;
const MAX_BODY = 10_000; // bytes
const FIELDS = { name: 120, phone: 20, email: 200, city: 80, interest: 80, message: 3000, page: 200, context: 200 };
const LIST_LIMIT = 5000;

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const COLUMNS = Object.keys(FIELDS);

function memoryStore() {
  let rows = [];
  let id = 0;
  return {
    demo: true,
    async add(values) {
      rows.unshift({ id: String(++id), created_at: new Date(), ...Object.fromEntries(COLUMNS.map((c, i) => [c, values[i]])) });
      rows = rows.slice(0, 200);
    },
    async list() { return rows; },
    async remove(leadId) { rows = rows.filter((r) => r.id !== leadId); },
  };
}

function postgresStore() {
  let ready; // one shared pool, created on first use
  const db = () => {
    ready ??= (async () => {
      const { default: pg } = await import('pg');
      const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 3, connectionTimeoutMillis: 15_000 });
      // Hosted databases drop idle connections; without a listener that would crash the CMS login too.
      pool.on('error', (err) => console.error('Database connection lost:', err.message));
      await pool.query(`create table if not exists leads (
        id bigint generated always as identity primary key,
        created_at timestamptz not null default now(),
        ${COLUMNS.map((c) => `${c} text not null default ''`).join(', ')}
      )`);
      return pool;
    })().catch((err) => { ready = undefined; throw err; });
    return ready;
  };
  return {
    demo: false,
    async add(values) { await (await db()).query(`insert into leads (${COLUMNS}) values (${COLUMNS.map((_, i) => `$${i + 1}`)})`, values); },
    async list() { return (await (await db()).query('select * from leads order by id desc limit $1', [LIST_LIMIT])).rows; },
    async remove(leadId) { await (await db()).query('delete from leads where id = $1', [leadId]); },
  };
}

const store = DATABASE_URL ? postgresStore() : memoryStore();

export async function readJson(req, max = MAX_BODY) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new HttpError(413, 'Message is too long.');
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (data && typeof data === 'object') return data;
  } catch { /* handled below */ }
  throw new HttpError(400, 'Invalid request.');
}

// Soft limit per visitor. Generous, because many Indian mobile users share one address.
const hits = new Map(); // key -> timestamps
export const visitorIp = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim();
export function rateLimit(key, max) {
  const now = Date.now();
  if (hits.size > 10_000) hits.clear();
  const recent = (hits.get(key) || []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= max) throw new HttpError(429, 'Too many requests. Please try again later.');
  hits.set(key, [...recent, now]);
}

const allowed = new Map(); // token hash -> expiry
async function requireEditor(req) {
  const token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1];
  if (!token) throw new HttpError(401, 'Please log in.');
  if (isSessionToken(token)) {
    if (sessionUser(token)) return;
    throw new HttpError(401, 'Your login has expired. Please log in again.');
  }
  if (!GITHUB_CLIENT_ID) throw new HttpError(503, 'GitHub login is not set up on the server.');
  const key = crypto.createHash('sha256').update(token).digest('hex');
  if (allowed.get(key) > Date.now()) return;
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'cms-admin-api', 'Content-Type': 'application/json' };
  // Only accept tokens issued by our own OAuth app, not one another app got from the same person.
  const check = await fetch(`${GITHUB_API_URL}/applications/${GITHUB_CLIENT_ID}/token`, {
    method: 'POST',
    headers: { ...headers, Authorization: `Basic ${Buffer.from(`${GITHUB_CLIENT_ID}:${GITHUB_CLIENT_SECRET}`).toString('base64')}` },
    body: JSON.stringify({ access_token: token }),
  });
  if (check.status === 404 || check.status === 422) throw new HttpError(401, 'Your login has expired. Please log in again.');
  if (!check.ok) throw new HttpError(502, 'Could not check your login with GitHub. Please try again.');
  const repo = await fetch(`${GITHUB_API_URL}/repos/${CMS_REPO}`, { headers: { ...headers, Authorization: `Bearer ${token}` } });
  const data = repo.ok ? await repo.json() : {};
  if (!data.permissions?.push) throw new HttpError(403, 'This GitHub account does not have access. Ask the site owner to add it.');
  if (allowed.size > 1000) allowed.clear();
  allowed.set(key, Date.now() + 5 * 60_000);
}

async function route(req, path) {
  if (req.method === 'GET' && path === '/leads/ping') return [200, { ok: true }]; // wakes a sleeping server
  if (req.method === 'POST' && path === '/leads') {
    rateLimit(`lead ${visitorIp(req)}`, 20);
    const data = await readJson(req);
    if (data.company) return [201, { ok: true }]; // honeypot: pretend it worked
    const values = Object.entries(FIELDS).map(([f, max]) => (typeof data[f] === 'string' ? data[f].replaceAll('\0', '').trim().slice(0, max) : ''));
    const [name, phone] = values;
    if (!name || !/^[0-9+ ]{10,20}$/.test(phone)) throw new HttpError(422, 'Please give your name and mobile number.');
    await store.add(values);
    return [201, { ok: true }];
  }
  if (req.method === 'GET' && path === '/leads') {
    await requireEditor(req);
    return [200, { leads: await store.list(), demo: store.demo }];
  }
  const id = /^\/leads\/(\d{1,15})$/.exec(path)?.[1];
  if (req.method === 'DELETE' && id) {
    await requireEditor(req);
    await store.remove(id);
    return [200, { ok: true }];
  }
  throw new HttpError(404, 'Not found.');
}

export async function handleLeads(req, res, path, cors) {
  const headers = { ...cors, 'Content-Type': 'application/json' };
  let status, body;
  try {
    [status, body] = await route(req, path);
  } catch (err) {
    status = err.status || 500;
    body = { error: err.status ? err.message : 'Something went wrong on the server.' };
    if (!err.status) console.error('Submissions error:', err.message); // never log what the visitor typed
  }
  res.writeHead(status, headers).end(JSON.stringify(body));
}
