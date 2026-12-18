/**
 * Numbers and dates in the report language (EN for now): 1,284 · 31 Dec 2026.
 * Dates are read from their YYYY-MM-DD part, never through a Date in UTC, so
 * a timestamp shows the calendar day it states.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmtInt(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function fmtPct(part: number, whole: number): string {
  if (!whole) return '0';
  const p = (part / whole) * 100;
  if (p > 0 && p < 1) return '<1';
  return String(Math.round(p));
}

export function fmtDate(s: string | undefined): string | undefined {
  if (!s) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return s;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : s;
}

/** Date and, when the timestamp has one that isn't midnight, the time as written (UTC offset kept). */
export function fmtTimestamp(s: string | undefined): string | undefined {
  if (!s) return undefined;
  const d = fmtDate(s);
  const t = /T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?/.exec(s);
  if (!t || (t[1] === '00:00' && (!t[2] || t[2] === 'Z'))) return d;
  return `${d}, ${t[1]}${t[2] === 'Z' ? ' UTC' : t[2] ? ` ${t[2]}` : ''}`;
}

export function plural(n: number, one: string, many = one + 's'): string {
  return `${fmtInt(n)} ${n === 1 ? one : many}`;
}

export function fmtBytes(n: number | undefined): string | undefined {
  if (n === undefined) return undefined;
  if (n < 1024) return `${n} bytes`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Truncates a hash in the middle (9f3a…c21e), never a path. */
export function midTrunc(s: string, keep = 8): string {
  return s.length <= keep * 2 + 1 ? s : `${s.slice(0, keep)}…${s.slice(-keep)}`;
}
