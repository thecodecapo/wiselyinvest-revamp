/*
  Reads the text of a CAMS / KFintech Consolidated Account Statement (CAS).
  Free of DOM and PDF code so `npm test` can check it; cas-pdf.ts turns the PDF into lines.

  Two layouts: the detailed statement (every transaction) and the summary (one row per fund).
  The investor's name, PAN, email, address and folio numbers are never picked up.
*/
export interface Holding { isin: string; name: string; units: number; cost: number; value: number }
/** Money the investor put in (+) or took out (-) on a day. */
export interface Flow { date: number; amount: number }
export interface Statement {
  kind: 'detailed' | 'summary';
  holdings: Holding[];
  flows: Flow[];
  /** True when the flows are the investor's whole history, so a yearly return can be worked out. */
  complete: boolean;
  /** Date of the latest fund price in the statement. */
  asOf: number | null;
  /** False when what we read does not add up to the statement's own figures. */
  reconciled: boolean;
}
export class CasError extends Error {}

const ISIN = '[A-Z]{2}[A-Z0-9]{9}\\d';
const DATE = '\\d{2}-[A-Za-z]{3}-\\d{4}';
const NUM = '\\(?-?[\\d,]*\\.\\d+\\)?';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const num = (s: string) => {
  const n = Number(s.replace(/[(),-]/g, ''));
  return /[(-]/.test(s) ? -n : n;
};
const day = (s: string) => {
  const [d, m, y] = s.split('-');
  return Date.UTC(Number(y), MONTHS.indexOf(m.toLowerCase()), Number(d));
};
const near = (a: number, b: number, share = 0.01) => Math.abs(a - b) <= Math.max(2, Math.abs(b) * share);

export function cleanName(raw: string) {
  return raw
    .replace(/^\s*[A-Z0-9]+\s?-\s?(?=\S)/, '') // the registrar's scheme code
    .replace(/\((?:formerly|erstwhile)[^)]*\)?/gi, '')
    .replace(/\((?:non-)?demat\)/gi, '')
    .replace(/[\s-]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseCas(lines: string[]): Statement {
  const text = lines.join('\n');
  const detailed = /Closing Unit Balance/i.test(text);
  const st = detailed ? parseDetailed(lines) : parseSummary(lines);
  if (st.holdings.length) return st;
  if (/NSDL|CDSL|Demat Account|Depository/i.test(text)) {
    throw new CasError('This looks like a demat statement from NSDL or CDSL. Please use the mutual fund statement (CAS) from CAMS or KFintech.');
  }
  if (!text.trim()) throw new CasError('This PDF has no text we can read. Please use the original PDF from the email, not a scan or photo.');
  throw new CasError('We could not find any mutual funds you hold in this PDF. Please use the Consolidated Account Statement from CAMS or KFintech.');
}

/** The statement's own grand total (cost value, market value), when it prints one. */
function printedTotal(lines: string[]) {
  for (const l of lines) {
    const m = new RegExp(`^(?:Grand )?Total\\s*:?\\s+(${NUM})\\s+(${NUM})$`, 'i').exec(l.trim());
    if (m) return [num(m[1]), num(m[2])];
  }
  return null;
}

function finish(kind: Statement['kind'], all: Holding[], flows: Flow[], complete: boolean, asOf: number | null, lines: string[], ok: boolean): Statement {
  const merged = new Map<string, Holding>(); // the same fund can sit in several folios
  for (const h of all) {
    if (h.units <= 0 && h.value <= 0) continue;
    const m = merged.get(h.isin);
    if (m) { m.units += h.units; m.cost += h.cost; m.value += h.value; } else merged.set(h.isin, { ...h });
  }
  const holdings = [...merged.values()].sort((a, b) => b.value - a.value);
  const total = printedTotal(lines);
  const sum = (k: 'cost' | 'value') => holdings.reduce((t, h) => t + h[k], 0);
  // Either column order: the registrars have changed it over the years.
  const matches = !total || (near(sum('cost'), total[0]) && near(sum('value'), total[1])) || (near(sum('cost'), total[1]) && near(sum('value'), total[0]));
  return { kind, holdings, flows, complete, asOf, reconciled: ok && matches };
}

function parseDetailed(lines: string[]): Statement {
  const all: Holding[] = [];
  const flows: Flow[] = [];
  let cur: (Holding & { nav: number; running: number | null }) | null = null;
  let complete = true, ok = true, internal = 0, internalSize = 0;
  let asOf: number | null = null;
  const txn = new RegExp(`^(${DATE})\\s+(.+?)\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})$`);
  const payout = new RegExp(`^(${DATE})\\s+(.*(?:payout|paid).*?)\\s+(${NUM})$`, 'i');

  lines.forEach((raw, i) => {
    let line = raw.trim();
    if (/ISIN\s*:/.test(line)) {
      // A long fund name can wrap: the ISIN then ends up on, or runs into, the next line.
      if (!new RegExp(`ISIN\\s*:\\s*${ISIN}`).test(line)) line += (lines[i + 1] || '').trim();
      const m = new RegExp(`^(.*?)[\\s-]*\\(?ISIN\\s*:\\s*(${ISIN})`).exec(line);
      if (m) {
        const wrapped = !/^[A-Z0-9]+\s?-\s?\S/.test(m[1]) && /^[A-Z0-9]+\s?-\s?\S/.test((lines[i - 1] || '').trim());
        cur = { isin: m[2], name: cleanName(wrapped ? `${lines[i - 1]} ${m[1]}` : m[1]) || m[2], units: 0, cost: 0, value: 0, nav: 0, running: null };
        all.push(cur);
      }
      return;
    }
    if (!cur) return;

    const open = new RegExp(`Opening Unit Balance\\s*:?\\s*(${NUM})`, 'i').exec(line);
    if (open) { cur.running = num(open[1]); if (cur.running) complete = false; }

    const t = txn.exec(line);
    if (t) {
      const [amount, units, , balance] = t.slice(3).map(num);
      if (cur.running !== null && Math.abs(cur.running + units - balance) > 0.01) { ok = false; complete = false; } // a missed row
      cur.running = balance;
      const what = t[2];
      const isPurchase = /purchase|sip|systematic investment/i.test(what);
      if (/reinvest|bonus/i.test(what)) return;
      if (/switch|stp|lateral|merger|consolidation/i.test(what) || (!isPurchase && /transfer|transmission/i.test(what))) {
        internal += amount; internalSize += Math.abs(amount); // one fund to another, not new money
      } else flows.push({ date: day(t[1]), amount });
      return;
    }
    const p = payout.exec(line);
    if (p && !/reinvest/i.test(p[2])) { flows.push({ date: day(p[1]), amount: -Math.abs(num(p[3])) }); return; }

    const close = new RegExp(`Closing Unit Balance\\s*:?\\s*(${NUM})`, 'i').exec(line);
    if (close) {
      cur.units = num(close[1]);
      if (cur.running !== null && Math.abs(cur.running - cur.units) > 0.01) { ok = false; complete = false; }
    }
    const nav = new RegExp(`NAV on (${DATE})\\s*:?\\s*INR\\s*(${NUM})`, 'i').exec(line);
    if (nav) { cur.nav = num(nav[2]); asOf = Math.max(asOf ?? 0, day(nav[1])); }
    const cost = new RegExp(`Total Cost Value\\s*:?\\s*(?:INR\\s*)?(${NUM})`, 'i').exec(line);
    if (cost) cur.cost = num(cost[1]);
    const value = new RegExp(`(?:Market Value|Valuation) on ${DATE}\\s*:?\\s*INR\\s*(${NUM})`, 'i').exec(line);
    if (value) {
      cur.value = num(value[1]);
      if (cur.units && cur.nav && !near(cur.units * cur.nav, cur.value)) ok = false;
    }
  });
  // Both sides of a switch should cancel out. If they do not, one side is missing from the statement.
  if (Math.abs(internal) > Math.max(100, internalSize * 0.05)) complete = false;
  return finish('detailed', all, flows, complete && flows.length > 0, asOf, lines, ok);
}

function parseSummary(lines: string[]): Statement {
  const all: Holding[] = [];
  let asOf: number | null = null, ok = true;
  // Folio, scheme name, market value; then ISIN, cost value, units, NAV date, NAV, registrar.
  const start = /^(\d[\d/ ]*?)\s+(\S.*?)\s+([\d,]+\.\d{2})$/;
  const row = new RegExp(`(${ISIN})\\s+(${NUM})\\s+(${NUM})\\s+(${DATE})\\s+(${NUM})`);
  let pending: { name: string; value: number } | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    const r = row.exec(line);
    if (r) {
      const units = num(r[3]), nav = num(r[5]);
      const before = line.slice(0, r.index).trim();
      const value = pending?.value || units * nav;
      if (!near(units * nav, value)) ok = false;
      all.push({ isin: r[1], name: cleanName(`${pending?.name ?? ''} ${before}`) || r[1], units, cost: num(r[2]), value });
      asOf = Math.max(asOf ?? 0, day(r[4]));
      pending = null;
      continue;
    }
    const s = start.exec(line);
    if (s) pending = { name: s[2], value: num(s[3]) };
    else if (pending && line && !/^(total|loads|page )/i.test(line)) pending.name += ` ${line}`;
  }
  return finish('summary', all, [], false, asOf, lines, ok);
}
