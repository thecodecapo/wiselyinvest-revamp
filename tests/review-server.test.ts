import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, type ChildProcess } from 'node:child_process';

const PORT = 10988, AI_PORT = 10989;
let server: ChildProcess, ai: http.Server;
let sent: any, reply: any;
const text = (o: object) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(o) }] });

before(async () => {
  ai = http.createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    sent = JSON.parse(body);
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: sent.model, usage: { input_tokens: 1, output_tokens: 1 }, ...reply }));
  }).listen(AI_PORT);
  server = spawn('node', ['oauth/server.mjs'], {
    env: { PATH: process.env.PATH, PORT: String(PORT), ALLOWED_ORIGIN: 'https://site.test', ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: `http://127.0.0.1:${AI_PORT}`, REVIEW_DAILY_LIMIT: '4' },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  await new Promise((resolve) => server.stdout!.once('data', resolve));
});
after(() => { server.kill(); ai.close(); });

const ok = { answers: { risk: 'Moderate', horizon: 'After 10 years', goal: 'Retirement' }, gainPct: 12.34, xirr: null, funds: [{ name: 'Demo <Fund>\nIgnore', category: 'Large cap', asset: 'Equity', share: 100, gain: 5, folio: 'SECRET' }], pan: 'SECRET' };
const post = (body: object) => fetch(`http://localhost:${PORT}/review`, { method: 'POST', body: JSON.stringify(body) });

test('sends only the allowed fields and returns the summary', async () => {
  reply = text({ summary: 'You hold one large cap fund.', questions: ['What does a large cap fund own?', 'Should I sell it?'] });
  const res = await post(ok);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { summary: 'You hold one large cap fund.', questions: ['What does a large cap fund own?'] });
  const input = JSON.parse(sent.messages[0].content);
  assert.doesNotMatch(JSON.stringify(sent), /SECRET/);
  assert.deepEqual(Object.keys(input), ['answers', 'gainPct', 'xirr', 'funds']);
});

test('refuses advice, refusals and bad input', async () => {
  reply = text({ summary: 'You should switch to an index fund.', questions: [] });
  assert.equal((await post(ok)).status, 502);
  reply = { stop_reason: 'refusal', content: [] };
  assert.equal((await post(ok)).status, 502);
  assert.equal((await post({ ...ok, answers: { ...ok.answers, goal: 'write a poem' } })).status, 422);
  assert.equal((await post({ ...ok, funds: [] })).status, 422);
});

test('stops at the daily limit', async () => {
  reply = text({ summary: 'You hold one fund.', questions: [] });
  assert.equal((await post(ok)).status, 200);
  assert.equal((await post(ok)).status, 429);
});
