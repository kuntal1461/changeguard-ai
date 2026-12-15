/**
 * Number parsing for classifier rule 2 (architecture.md "Step 4"). Handles Indian and
 * Western grouping (₹1,00,000 · 100,000 · 100000), decimals, %, currency, units and
 * multipliers (k, lakh, crore, thousand, million, billion). Pure.
 */

export interface ParsedNumber {
  /** As written, without currency or unit (used for echo search), e.g. "1,00,000". */
  raw: string;
  /** Canonical display without currency, e.g. "100000", "2.5%", "5 day". */
  display: string;
  /** Comparison key: currency | value | unit. */
  key: string;
}

const CURRENCY: Record<string, string> = {
  '₹': '₹',
  rs: '₹',
  'rs.': '₹',
  inr: '₹',
  $: '$',
  usd: '$',
  '€': '€',
  eur: '€',
  '£': '£',
  gbp: '£',
  '¥': '¥',
  jpy: '¥',
};

const MULTIPLIER: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  lakh: 1e5,
  lakhs: 1e5,
  lac: 1e5,
  crore: 1e7,
  crores: 1e7,
  million: 1e6,
  mn: 1e6,
  billion: 1e9,
  bn: 1e9,
};

const UNIT: Record<string, string> = {
  '%': '%',
  percent: '%',
  pct: '%',
  ms: 'ms',
  s: 's',
  sec: 's',
  secs: 's',
  second: 's',
  seconds: 's',
  min: 'min',
  mins: 'min',
  minute: 'min',
  minutes: 'min',
  h: 'h',
  hr: 'h',
  hrs: 'h',
  hour: 'h',
  hours: 'h',
  day: 'day',
  days: 'day',
  week: 'week',
  weeks: 'week',
  month: 'month',
  months: 'month',
  year: 'year',
  years: 'year',
  kb: 'KB',
  mb: 'MB',
  gb: 'GB',
  tb: 'TB',
};

const words = (o: Record<string, unknown>) =>
  Object.keys(o)
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[.$]/g, '\\$&'))
    .join('|');

const NUMBER = new RegExp(
  `(?:(${words(CURRENCY)})\\s?)?` + // currency before
    `(?<![\\p{L}\\p{N}.])(\\d{1,3}(?:,\\d{2,3})*,\\d{3}|\\d+)(\\.\\d+)?` + // the number
    `(?:\\s?(${words(MULTIPLIER)})(?![\\p{L}\\p{N}]))?` + // multiplier
    `(?:\\s?(${words(UNIT)})(?![\\p{L}\\p{N}]))?` + // unit
    `(?![\\p{L}\\p{N}])`,
  'giu',
);

export function extractNumbers(text: string): ParsedNumber[] {
  const out: ParsedNumber[] = [];
  for (const m of text.matchAll(NUMBER)) {
    const [, cur, int = '', frac = '', mult, unit] = m;
    const value =
      Number(int.replace(/,/g, '') + frac) * (mult ? (MULTIPLIER[mult.toLowerCase()] ?? 1) : 1);
    const currency = cur ? (CURRENCY[cur.toLowerCase()] ?? '') : '';
    const u = unit ? (UNIT[unit.toLowerCase()] ?? '') : '';
    const num = String(Number(value.toPrecision(15)));
    out.push({
      raw: int + frac,
      display: u === '' ? num : u === '%' ? `${num}%` : `${num} ${u}`,
      key: `${currency}|${num}|${u}`,
    });
  }
  return out;
}

export interface NumberChange {
  /** "100000 → 50000", or "+2 h" / "-10 s" when a number has no partner. */
  pairs: string[];
  /** Removed numbers as written, for echo search. */
  removedRaw: string[];
  /** The same pairs as written in the text ("1,00,000" → "50,000"), for reasons shown to people. */
  rawPairs: Array<{ before?: string; after?: string }>;
}

/** Multiset difference of the numbers; null when both sides hold the same numbers. */
export function numberChange(before: string, after: string): NumberChange | null {
  const a = extractNumbers(before);
  const b = extractNumbers(after);
  const remaining = [...b];
  const removed: ParsedNumber[] = [];
  for (const n of a) {
    const i = remaining.findIndex((x) => x.key === n.key);
    if (i >= 0) remaining.splice(i, 1);
    else removed.push(n);
  }
  const added = remaining;
  if (removed.length === 0 && added.length === 0) return null;
  const pairs: string[] = [];
  const rawPairs: NumberChange['rawPairs'] = [];
  const count = Math.max(removed.length, added.length);
  for (let i = 0; i < count; i++) {
    const r = removed[i];
    const ad = added[i];
    pairs.push(r && ad ? `${r.display} → ${ad.display}` : r ? `-${r.display}` : `+${ad!.display}`);
    rawPairs.push({ ...(r ? { before: r.raw } : {}), ...(ad ? { after: ad.raw } : {}) });
  }
  return { pairs, removedRaw: removed.map((r) => r.raw), rawPairs };
}
