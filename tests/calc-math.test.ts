import test from 'node:test';
import assert from 'node:assert/strict';
import { sip, grow, sipFor, goal, retirement, swp, lumpsumVsSip } from '../src/lib/calc-math.ts';

const near = (a: number, b: number, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('SIP matches the annuity-due formula', () => {
  const r = 0.01, n = 120;
  near(sip(10000, 12, 10).value, 10000 * ((Math.pow(1 + r, n) - 1) / r) * (1 + r));
  assert.equal(sip(10000, 12, 10).invested, 1200000);
});

test('step-up raises the instalment every 12 months', () => {
  near(sip(1000, 12, 3, 10).invested, 12 * (1000 + 1100 + 1210));
});

test('lump sum compounds yearly', () => near(grow(100000, 12, 10), 310585));

test('the SIP a goal asks for reaches the goal', () => {
  for (const step of [0, 10]) near(sip(sipFor(5e6, 12, 15, step), 12, 15, step).value, 5e6);
  const g = goal(2000000, 13, 8, 11, 200000);
  near(sip(g.sip, 11, 13).value + g.savings, g.cost);
  near(grow(g.lumpsum + 200000, 11, 13), g.cost);
});

test('savings that already cover the goal need no SIP', () => {
  const g = goal(100000, 10, 6, 12, 500000);
  assert.equal(g.sip, 0);
  assert.equal(g.lumpsum, 0);
});

test('the retirement corpus pays rising expenses and ends at zero', () => {
  const v = { now: 35, retire: 60, until: 85, expense: 50000, inflation: 6, pre: 12, post: 7, saved: 500000 };
  const res = retirement(v);
  let left = res.corpus;
  for (let i = 0; i < 25 * 12; i++)
    left = (left - res.monthly * Math.pow(1.06, Math.floor(i / 12))) * (1 + 0.07 / 12);
  near(left, 0, 5);
  near(sip(res.sip, 12, 25).value + res.savings, res.corpus);
});

test('SWP leaves the right balance, and stops when the money runs out', () => {
  const ok = swp(1000000, 5000, 6, 10);
  near(ok.left, 1000000 * Math.pow(1.005, 120) - 5000 * ((Math.pow(1.005, 120) - 1) / 0.005));
  assert.equal(ok.ranOut, false);
  const out = swp(100000, 10000, 0, 2);
  assert.deepEqual([out.lasted, out.left, out.withdrawn, out.ranOut], [10, 0, 100000, true]);
});

test('a lump sum always ends at or above the same money spread out', () => {
  const v = lumpsumVsSip(1200000, 12, 12, 10);
  near(v.lumpsum, grow(1200000, 12, 10));
  assert.ok(v.spread < v.lumpsum && v.spread > 1200000);
  assert.equal(lumpsumVsSip(1200000, 60, 12, 1).months, 12);
});
