/*
  Calculator maths, kept free of DOM code so `npm test` can check it.

  Conventions (the ones most public Indian calculators use, so figures match when clients compare):
  - SIP and SWP: annual return / 12 per month. SIP instalments go in at the start of the month,
    SWP withdrawals come out at the end.
  - Lump sums and inflation: compounded once a year.
*/

/** Value and total invested for a monthly SIP that steps up by `step`% every 12 months. */
export function sip(monthly: number, rate: number, years: number, step = 0) {
  const r = rate / 100 / 12;
  let value = 0, invested = 0, m = monthly;
  for (let i = 0; i < years * 12; i++) {
    if (i > 0 && i % 12 === 0) m *= 1 + step / 100;
    value = (value + m) * (1 + r);
    invested += m;
  }
  return { value, invested };
}

/** Grow an amount (a lump sum, or a cost under inflation) once a year. */
export const grow = (amount: number, rate: number, years: number) =>
  amount * Math.pow(1 + rate / 100, years);

/** First-year monthly SIP that reaches `target`, with an optional yearly step-up. */
export const sipFor = (target: number, rate: number, years: number, step = 0) =>
  Math.max(0, target) / sip(1, rate, years, step).value;

/** What a goal will cost, what savings cover, and the SIP or lump sum that closes the gap. */
export function goal(costToday: number, years: number, inflation: number, rate: number, saved: number) {
  const cost = grow(costToday, inflation, years);
  const savings = grow(saved, rate, years);
  const gap = Math.max(0, cost - savings);
  return {
    cost, savings, gap,
    sip: sipFor(gap, rate, years),
    stepSip: sipFor(gap, rate, years, 10),
    lumpsum: gap / grow(1, rate, years),
  };
}

/** Corpus that pays monthly expenses from retirement to `until`, expenses rising with inflation each year. */
export function retirement(v: { now: number; retire: number; until: number; expense: number; inflation: number; pre: number; post: number; saved: number }) {
  const years = v.retire - v.now;
  const monthly = grow(v.expense, v.inflation, years);
  const r = v.post / 100 / 12;
  let corpus = 0;
  for (let i = 0; i < (v.until - v.retire) * 12; i++)
    corpus += grow(monthly, v.inflation, Math.floor(i / 12)) / Math.pow(1 + r, i);
  const savings = grow(v.saved, v.pre, years);
  const gap = Math.max(0, corpus - savings);
  return { years, monthly, corpus, savings, sip: sipFor(gap, v.pre, years), stepSip: sipFor(gap, v.pre, years, 10) };
}

/** Withdraw a fixed amount every month. `lasted` is the number of full withdrawals paid. */
export function swp(corpus: number, withdrawal: number, rate: number, years: number) {
  const r = rate / 100 / 12;
  let left = corpus, withdrawn = 0, lasted = 0;
  for (let i = 0; i < years * 12; i++) {
    left *= 1 + r;
    const paid = Math.min(withdrawal, left);
    left -= paid;
    withdrawn += paid;
    if (paid < withdrawal) break;
    lasted++;
  }
  return { left, withdrawn, lasted, ranOut: lasted < years * 12 };
}

/** The same total invested today, or spread over `months` instalments (uninvested cash earns nothing). */
export function lumpsumVsSip(total: number, months: number, rate: number, years: number) {
  // Yearly return converted to its monthly equivalent, so the lump sum matches the lumpsum calculator.
  const g = Math.pow(1 + rate / 100, 1 / 12), n = years * 12;
  const m = Math.min(months, n);
  let spread = 0;
  for (let i = 0; i < m; i++) spread = (spread + total / m) * g;
  return { lumpsum: grow(total, rate, years), spread: spread * Math.pow(g, n - m), months: m };
}
