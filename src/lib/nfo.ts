/** While true, NFO pages are kept out of search engines. Fictional funds are marked with `demo: true`. */
export const NFO_DEMO = true;

export type NfoStatus = 'upcoming' | 'open' | 'closed';

/** Calendar day in India as YYYY-MM-DD, so an offer opens and closes on Indian dates everywhere. */
const indiaDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/** Both dates are inclusive. Takes ISO days so the browser can reuse it from data attributes. */
export function nfoStatus(startDay: string, endDay: string, now = new Date()): NfoStatus {
  const today = indiaDay(now);
  if (today < startDay) return 'upcoming';
  return today > endDay ? 'closed' : 'open';
}

/** Front-matter dates are parsed as UTC midnight, so the UTC day is the day that was written. */
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** First paragraph of the rich text body as plain text: the listing description. */
export function nfoDescription(body = ''): string {
  const para = body.split(/\n\s*\n/).map((p) => p.trim()).find((p) => p && !/^(#|[-*>|]|\d+\.|!\[|<)/.test(p)) ?? '';
  return para.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').replace(/\s+/g, ' ');
}
