// Timeframes. Deriv serves candles for a fixed set of granularities ("native"); every other timeframe is
// built here from a native one, so 45m, 3H, 6H, 12H, 2D, 3D, 1W and 1M behave like any other timeframe.
export interface Bar { t: number; o: number; h: number; l: number; c: number }   // t = open time, seconds UTC
export interface Tf { id: number; label: string; group: string; base?: number; kind?: 'week' | 'month' }

const M = 60, H = 3600, D = 86400;
export const TFS: Tf[] = [
  { id: M, label: '1m', group: 'Minutes' }, { id: 2 * M, label: '2m', group: 'Minutes' }, { id: 3 * M, label: '3m', group: 'Minutes' },
  { id: 5 * M, label: '5m', group: 'Minutes' }, { id: 10 * M, label: '10m', group: 'Minutes' }, { id: 15 * M, label: '15m', group: 'Minutes' },
  { id: 30 * M, label: '30m', group: 'Minutes' }, { id: 45 * M, label: '45m', group: 'Minutes', base: 15 * M },
  { id: H, label: '1H', group: 'Hours' }, { id: 2 * H, label: '2H', group: 'Hours' }, { id: 3 * H, label: '3H', group: 'Hours', base: H },
  { id: 4 * H, label: '4H', group: 'Hours' }, { id: 6 * H, label: '6H', group: 'Hours', base: 2 * H }, { id: 8 * H, label: '8H', group: 'Hours' },
  { id: 12 * H, label: '12H', group: 'Hours', base: 4 * H },
  { id: D, label: '1D', group: 'Days' }, { id: 2 * D, label: '2D', group: 'Days', base: D }, { id: 3 * D, label: '3D', group: 'Days', base: D },
  { id: 7 * D, label: '1W', group: 'Weeks & months', base: D, kind: 'week' },
  { id: 30 * D, label: '1M', group: 'Weeks & months', base: D, kind: 'month' },
];
export const tfById = (id: number) => TFS.find((t) => t.id === id) ?? TFS[8];
export const baseGran = (tf: Tf) => tf.base ?? tf.id;

const MONDAY = 4 * D;   // 1970-01-05 was the first Monday after the epoch (a Thursday)
export function bucketStart(t: number, tf: Tf): number {
  if (tf.kind === 'month') { const d = new Date(t * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000; }
  if (tf.kind === 'week') return Math.floor((t - MONDAY) / (7 * D)) * 7 * D + MONDAY;
  return Math.floor(t / tf.id) * tf.id;
}
// open time of the next bar = close time of the bar that opened at `t`
export function barEnd(t: number, tf: Tf): number {
  const s = bucketStart(t, tf);
  if (tf.kind === 'month') { const d = new Date(s * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000; }
  return s + (tf.kind === 'week' ? 7 * D : tf.id);
}

export function aggregate(src: Bar[], tf: Tf): Bar[] {
  if (!tf.base) return src;
  const out: Bar[] = [];
  for (const b of src) {
    const t = bucketStart(b.t, tf), last = out[out.length - 1];
    if (last && last.t === t) { last.h = Math.max(last.h, b.h); last.l = Math.min(last.l, b.l); last.c = b.c; }
    else out.push({ t, o: b.o, h: b.h, l: b.l, c: b.c });
  }
  return out;
}

export function heikinAshi(src: Bar[]): Bar[] {
  const out: Bar[] = [];
  for (let i = 0; i < src.length; i++) out.push(haNext(out[i - 1], src[i]));
  return out;
}
export function haNext(prev: Bar | undefined, b: Bar): Bar {
  const c = (b.o + b.h + b.l + b.c) / 4, o = prev ? (prev.o + prev.c) / 2 : (b.o + b.c) / 2;
  return { t: b.t, o, h: Math.max(b.h, o, c), l: Math.min(b.l, o, c), c };
}

export function lowerBound(a: Bar[], t: number): number {
  let lo = 0, hi = a.length;
  while (lo < hi) { const md = (lo + hi) >> 1; if (a[md].t < t) lo = md + 1; else hi = md; }
  return lo;
}
// how many bars of `a` had closed by time `upto`
export const countClosed = (a: Bar[], tf: Tf, upto: number) => { let i = lowerBound(a, upto); while (i > 0 && barEnd(a[i - 1].t, tf) > upto) i--; return i; };

export function mergeBars(a: Bar[], b: Bar[]): Bar[] {
  const m = new Map<number, Bar>();
  for (const x of a) m.set(x.t, x);
  for (const x of b) m.set(x.t, x);
  return [...m.values()].sort((x, y) => x.t - y.t);
}
