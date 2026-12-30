/*
  Works out the portfolio review from a parsed statement. Facts only: Wisely Invest is a distributor,
  so nothing here rates a fund or suggests buying, selling or switching. See README > Portfolio review.
*/
import type { Flow, Statement } from './cas.ts';

export interface Answers { risk: string; horizon: string; goal: string }
export const questions: { id: keyof Answers; question: string; options: string[] }[] = [
  { id: 'risk', question: 'How do you feel about ups and downs?', options: ['Conservative', 'Moderate', 'Aggressive', 'Very aggressive'] },
  { id: 'horizon', question: 'When will you need most of this money?', options: ['Under 3 years', '3 to 5 years', '5 to 10 years', 'After 10 years'] },
  { id: 'goal', question: 'What is it mainly for?', options: ['Growing wealth', 'Retirement', "Child's future", 'Regular income'] },
];

type Asset = 'Equity' | 'Debt' | 'Hybrid' | 'Gold and silver' | 'Other';
// First match wins, so the narrower names come first.
const RULES: [RegExp, string, Asset][] = [
  [/\b(liquid|overnight|money market)\b/, 'Liquid and overnight', 'Debt'],
  [/\b(gold|silver)\b/, 'Gold and silver', 'Gold and silver'],
  [/\b(hybrid|balanced|equity (&|and) debt|equity savings?|arbitrage|asset allocat\w*|multi[ -]asset|dynamic asset)\b/, 'Hybrid', 'Hybrid'],
  [/\b(debt|bonds?|gilt|g-?sec|duration|credit|short term|ultra short|floater|floating|income fund|savings fund|treasury|psu bond|sdl|fmp|fixed (maturity|term))\b/, 'Debt', 'Debt'],
  [/\b(nasdaq|s&p 500|us equity|u\.?s\.?|global|international|overseas|china|world)\b/, 'International', 'Equity'],
  [/\b(index|etf|nifty|sensex)\b/, 'Index', 'Equity'],
  [/\b(elss|tax ?saver)\b/, 'ELSS', 'Equity'],
  [/\blarge (&|and) mid ?cap\b/, 'Large and mid cap', 'Equity'],
  [/\b(large ?cap|blue ?chip|top 100)\b/, 'Large cap', 'Equity'],
  [/\bmid ?cap\b/, 'Mid cap', 'Equity'],
  [/\bsmall ?cap\b/, 'Small cap', 'Equity'],
  [/\b(flexi ?cap|multi ?cap)\b/, 'Flexi and multi cap', 'Equity'],
  [/\b(focused|value|contra|dividend yield)\b/, 'Focused, value and contra', 'Equity'],
  [/\b(sectoral|thematic|infrastructure|banking|financial services|technology|digital|pharma|healthcare|energy|consumption|fmcg|manufacturing|defence|psu|innovation|esg|business cycle)\b/, 'Sector and theme', 'Equity'],
  [/\b(equity|growth fund|opportunities)\b/, 'Other equity', 'Equity'],
];
export function classify(name: string): { category: string; asset: Asset } {
  const n = name.toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ');
  const hit = RULES.find(([re]) => re.test(n));
  return hit ? { category: hit[1], asset: hit[2] } : { category: 'Not sorted', asset: 'Other' };
}

/** Yearly return on dated flows, valued at `value` on `asOf`. Null when there is no sensible answer. */
export function xirr(flows: Flow[], value: number, asOf: number): number | null {
  if (!flows.length) return null;
  const start = Math.min(...flows.map((f) => f.date));
  const years = (d: number) => (d - start) / (365 * 86_400_000);
  if (years(asOf) < 1) return null; // a yearly rate would exaggerate a short period
  const all = [...flows.map((f) => ({ t: years(f.date), a: -f.amount })), { t: years(asOf), a: value }];
  const npv = (r: number) => all.reduce((s, f) => s + f.a / Math.pow(1 + r, f.t), 0);
  let lo = -0.99, hi = 10;
  if (!(npv(lo) > 0 && npv(hi) < 0)) return null;
  for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (npv(mid) > 0) lo = mid; else hi = mid; }
  return lo * 100;
}

const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);

export function buildReview(st: Statement) {
  const value = st.holdings.reduce((t, h) => t + h.value, 0);
  const cost = st.holdings.reduce((t, h) => t + h.cost, 0);
  const funds = st.holdings.map((h) => ({
    name: h.name, ...classify(h.name), cost: h.cost, value: h.value,
    share: share(h.value, value), gain: h.cost > 0 ? share(h.value - h.cost, h.cost) : null,
  }));
  const group = (key: 'asset' | 'category') => {
    const m = new Map<string, { name: string; value: number; funds: string[] }>();
    for (const f of funds) {
      const g = m.get(f[key]) ?? { name: f[key], value: 0, funds: [] };
      g.value += f.value; g.funds.push(f.name); m.set(f[key], g);
    }
    return [...m.values()].sort((a, b) => b.value - a.value).map((g) => ({ ...g, share: share(g.value, value) }));
  };
  return {
    value, cost, gain: value - cost, gainPct: cost > 0 ? share(value - cost, cost) : null,
    xirr: st.complete && st.asOf ? xirr(st.flows, value, st.asOf) : null,
    asOf: st.asOf, kind: st.kind, reconciled: st.reconciled,
    funds, assets: group('asset'), categories: group('category'),
  };
}
export type Review = ReturnType<typeof buildReview>;
export interface Note { title: string; detail: string }

/** Plain statements of fact about the portfolio, shown with or without the AI summary. */
export function notes(r: Review, a: Answers): Note[] {
  const out: Note[] = [];
  const of = (name: Asset) => r.assets.find((g) => g.name === name)?.share ?? 0;
  const equity = of('Equity');
  if (a.horizon === 'Under 3 years' && equity >= 40) out.push({ title: 'Money you need soon is in equity', detail: `You need most of this within 3 years, and ${equity}% of it is in equity funds. Equity can fall sharply over short periods.` });
  if (a.risk === 'Conservative' && equity >= 50) out.push({ title: 'More equity than you may expect', detail: `You chose Conservative, and ${equity}% is in equity funds, which move up and down the most.` });
  if (/Aggressive|aggressive/.test(a.risk) && equity < 40) out.push({ title: 'Less equity than you may expect', detail: `You chose ${a.risk}, and ${equity}% is in equity funds.` });
  const top = r.funds[0];
  if (r.funds.length > 1 && top.share >= 25) out.push({ title: 'One fund holds a large share', detail: `${top.name} is ${top.share}% of your total, so its ups and downs affect you the most.` });
  for (const c of r.categories.filter((g) => g.funds.length > 1 && !['Not sorted', 'Other equity'].includes(g.name)).slice(0, 2)) {
    out.push({ title: `${c.funds.length} funds of the same type`, detail: `${c.funds.length} of your funds are ${c.name} funds, together ${c.share}% of your total. Funds of the same type often own many of the same companies or bonds.` });
  }
  if (r.funds.length >= 10) out.push({ title: `You hold ${r.funds.length} funds`, detail: 'More funds means more statements and more to keep track of.' });
  if (!out.length) out.push({ title: 'Nothing unusual stands out', detail: `Your money is spread over ${r.funds.length} ${r.funds.length === 1 ? 'fund' : 'funds'} and ${r.categories.length} ${r.categories.length === 1 ? 'type' : 'types'} of fund.` });
  return out;
}

/** All that is sent to the server for the AI summary: no name, PAN, folio, contact detail or rupee amount. */
export const summaryRequest = (r: Review, a: Answers) => ({
  answers: a, gainPct: r.gainPct, xirr: r.xirr === null ? null : Math.round(r.xirr * 10) / 10,
  funds: r.funds.slice(0, 60).map(({ name, category, asset, share, gain }) => ({ name: name.slice(0, 120), category, asset, share, gain })),
});
