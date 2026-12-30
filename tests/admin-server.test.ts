import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';

const PORT = 10987;
const base = `http://localhost:${PORT}`;
const origin = 'https://site.test';
const password = 'correct horse';
let server: ChildProcess;

before(async () => {
  const out = execFileSync('node', ['oauth/add-user.mjs', 'demo', password], { encoding: 'utf8' });
  const entry = /demo:\w+:\w+/.exec(out)![0];
  server = spawn('node', ['oauth/server.mjs'], {
    env: { PATH: process.env.PATH, PORT: String(PORT), ADMIN_USERS: entry, SESSION_SECRET: 's', ALLOWED_ORIGIN: origin, CMS_REPO: 'o/r' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((resolve) => server.stdout!.once('data', resolve));
});
after(() => { server.kill(); });

const logIn = (username: string, pass: string) => fetch(`${base}/login`, { method: 'POST', body: new URLSearchParams({ username, password: pass }) });
const session = async () => /wi\.[\w-]+\.[\w-]+/.exec(await (await logIn('demo', password)).text())![0];
const send = (body: object) => fetch(`${base}/leads`, { method: 'POST', headers: { Origin: origin }, body: JSON.stringify(body) });
const as = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

test('login accepts the right password only', async () => {
  assert.equal((await logIn('demo', 'wrong')).status, 401);
  assert.equal((await logIn('nobody', password)).status, 401);
  assert.equal((await logIn('Demo', password)).status, 200);
});

test('submissions can be sent by anyone but read only after login', async () => {
  assert.equal((await send({ name: 'Asha <b>', phone: '+91 90000 00000', interest: 'Start a SIP' })).status, 201);
  assert.equal((await send({ name: 'No phone' })).status, 422);
  assert.equal((await send({ name: 'Bot', phone: '9000000000', company: 'x' })).status, 201);
  assert.equal((await fetch(`${base}/leads`)).status, 401);
  const token = await session();
  assert.equal((await fetch(`${base}/leads`, as(`${token}x`))).status, 401);
  const { leads, demo } = await (await fetch(`${base}/leads`, as(token))).json();
  assert.equal(demo, true);
  assert.deepEqual(leads.map((l: { name: string }) => l.name), ['Asha <b>']);
  assert.equal((await fetch(`${base}/leads/${leads[0].id}`, { method: 'DELETE' })).status, 401);
  await fetch(`${base}/leads/${leads[0].id}`, { method: 'DELETE', ...as(token) });
  assert.equal((await (await fetch(`${base}/leads`, as(token))).json()).leads.length, 0);
});

test('the GitHub proxy reaches one repo only, and only after login', async () => {
  const token = await session();
  assert.equal((await fetch(`${base}/github/repos/o/r`)).status, 401);
  assert.equal((await (await fetch(`${base}/github/user`, as(token))).json()).login, 'demo');
  for (const path of ['/repos/o/other', '/user/repos', '/repos/o/r/%2e%2e/other', '/repos/o/r/x%2F..%2F..%2Fother', '/repos/o/r2']) {
    assert.equal((await fetch(`${base}/github${path}`, as(token))).status, 403, path);
  }
  assert.equal((await fetch(`${base}/github/repos/o/r`, as(token))).status, 503); // no CMS_GITHUB_TOKEN here
});

test('other websites get no cross-origin access', async () => {
  const res = await fetch(`${base}/leads/ping`, { headers: { Origin: 'https://evil.test' } });
  assert.equal(res.headers.get('access-control-allow-origin'), null);
});
