import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { casLines } from '../src/lib/cas-pdf.ts';
import { CasError, parseCas } from '../src/lib/cas.ts';
import { buildReview, classify, notes, summaryRequest, xirr } from '../src/lib/review.ts';

const pdf = () => new Uint8Array(readFileSync('public/files/sample-cas.pdf'));
const isCas = (re: RegExp) => (e: unknown) => e instanceof CasError && re.test(e.message);
const d = (y: number, m = 0) => Date.UTC(y, m, 1);

test('reads a password-protected detailed statement', async () => {
  const st = parseCas(await casLines(pdf(), 'ABCDE1234F'));
  assert.equal(st.kind, 'detailed');
  assert.equal(st.reconciled, true);
  assert.equal(st.complete, true);
  assert.equal(st.holdings.length, 6);
  assert.equal(st.flows.length, 60 + 48 + 60 + 36 + 48 + 36 + 1);
  assert.equal(st.holdings.reduce((t, h) => t + h.cost, 0), 600000 - 9000 + 240000 + 480000 + 216000 + 192000 + 72000);
  assert.ok(st.holdings.some((h) => h.name === 'Demo Flexi Cap Fund with a Deliberately Long Scheme Name to Wrap Regular Plan - Growth'));
  const r = buildReview(st);
  assert.ok(r.xirr! > 8 && r.xirr! < 18, String(r.xirr));
  const a = { risk: 'Conservative', horizon: 'Under 3 years', goal: 'Retirement' };
  assert.ok(notes(r, a).some((n) => /2 funds of the same type/.test(n.title)));
  assert.doesNotMatch(JSON.stringify(summaryRequest(r, a)), /ABCDE1234F|Sample Investor|example\.com|1000\d|"value"|"cost"/);
});

test('explains wrong passwords and wrong files', async () => {
  await assert.rejects(casLines(pdf(), 'nope'), isCas(/password/));
  await assert.rejects(casLines(new TextEncoder().encode('hello'), ''), isCas(/not a PDF/));
  assert.throws(() => parseCas(['NSDL Consolidated Account Statement', 'Demat Account']), isCas(/demat/));
  assert.throws(() => parseCas([]), isCas(/scan/));
  assert.throws(() => parseCas(['Electricity bill']), isCas(/could not find/));
});

const fund = (rows: string[], close: string) => ['X1-Demo Mid Cap Fund - ISIN: INF000D01037(Advisor: X)', ...rows, `Closing Unit Balance: ${close}`, 'NAV on 01-Jan-2024: INR 20.0000', 'Total Cost Value: 1,000.00', 'Valuation on 01-Jan-2024: INR 2,000.00'];

test('gives no yearly return when the history is not complete', () => {
  const buy = '01-Jan-2020 Purchase 1,000.00 100.000 10.0000 100.000';
  assert.equal(parseCas(fund(['Opening Unit Balance: 0.000', buy], '100.000')).complete, true);
  assert.equal(parseCas(fund(['Opening Unit Balance: 50.000', '01-Jan-2020 Purchase 500.00 50.000 10.0000 100.000'], '100.000')).complete, false);
  const missed = parseCas(fund(['Opening Unit Balance: 0.000', '01-Jan-2020 Purchase 900.00 90.000 10.0000 90.000'], '100.000'));
  assert.deepEqual([missed.complete, missed.reconciled], [false, false]);
  assert.equal(parseCas(fund(['Opening Unit Balance: 0.000', '01-Jan-2020 Switch In 1,000.00 100.000 10.0000 100.000'], '100.000')).complete, false);
});

test('counts payouts as money out, and ignores reinvestment', () => {
  const st = parseCas(fund(['Opening Unit Balance: 0.000', '01-Jan-2020 Purchase 900.00 90.000 10.0000 90.000', '01-Feb-2020 IDCW Payout @ Rs 0.50 per unit 45.00', '01-Mar-2020 IDCW Reinvestment 100.00 10.000 10.0000 100.000'], '100.000'));
  assert.deepEqual(st.flows.map((f) => f.amount), [900, -45]);
});

test('reads the summary statement', () => {
  const st = parseCas(['12345/67 AB1 - Demo Large Cap Fund - Regular 1,500.00', 'Growth (Non-Demat)', 'INF000D01011 1,000.00 100.000 30-Nov-2026 15.0000 CAMS', '99 ZZ - Demo Liquid Fund 200.00', 'INF000D01052 190.00 10.000 30-Nov-2026 20.0000 KFINTECH', 'Total 1,190.00 1,700.00']);
  assert.deepEqual(st.holdings.map((h) => [h.name, h.cost, h.value]), [['Demo Large Cap Fund - Regular Growth', 1000, 1500], ['Demo Liquid Fund', 190, 200]]);
  assert.deepEqual([st.kind, st.reconciled, st.complete], ['summary', true, false]);
});

test('yearly return', () => {
  assert.ok(Math.abs(xirr([{ date: d(2020), amount: 100 }], 121, d(2022))! - 10) < 0.05);
  assert.equal(xirr([{ date: d(2024), amount: 100 }], 110, d(2024, 6)), null);
});

test('sorts funds by name', () => {
  const cases: [string, string][] = [
    ['HDFC Large and Mid Cap Fund', 'Large and mid cap'], ['Axis Bluechip Fund', 'Large cap'], ['ICICI Prudential Equity & Debt Fund', 'Hybrid'],
    ['Nippon India Nifty Midcap 150 Index Fund', 'Index'], ['Bandhan Banking & PSU Debt Fund', 'Debt'], ['SBI Banking & Financial Services Fund', 'Sector and theme'],
    ['Kotak Gold Fund', 'Gold and silver'], ['HDFC Mid-Cap Opportunities Fund', 'Mid cap'], ['HDFC Balanced Advantage Fund', 'Hybrid'], ['Some Fund', 'Not sorted'],
  ];
  for (const [name, want] of cases) assert.equal(classify(name).category, want, name);
});
