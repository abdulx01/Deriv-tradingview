// Time display in the user's chosen time zone ('UTC', 'local' or an IANA name). Bars stay in UTC seconds.
const cache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = tz + JSON.stringify(opts);
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', { hourCycle: 'h23', ...opts, ...(tz === 'local' ? {} : { timeZone: tz }) });
    cache.set(key, f);
  }
  return f;
}

export const fmtDateTime = (t: number, tz: string) =>
  fmt(tz, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(t * 1000).replace(',', '');
export const fmtClock = (ms: number, tz: string) => fmt(tz, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(ms);

// tickMarkType from lightweight-charts: 0 year, 1 month, 2 day of month, 3 time, 4 time with seconds
export function tickLabel(t: number, type: number, tz: string): string {
  const ms = t * 1000;
  if (type === 0) return fmt(tz, { year: 'numeric' }).format(ms);
  if (type === 1) return fmt(tz, { month: 'short' }).format(ms);
  if (type === 2) return fmt(tz, { day: 'numeric' }).format(ms);
  return fmt(tz, { hour: '2-digit', minute: '2-digit', ...(type === 4 ? { second: '2-digit' } : {}) }).format(ms);
}

export function fmtDuration(s: number): string {
  s = Math.max(0, Math.floor(s));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return d ? `${d}d ${p(h)}:${p(m)}` : h ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
}

export const tzLabel = (tz: string) => (tz === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : tz);
