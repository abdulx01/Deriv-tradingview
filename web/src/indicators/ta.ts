// Technical-analysis math over plain number arrays. NaN marks "no value yet" (warm-up) and is skipped,
// so functions can be chained (e.g. sma of an ema). Formulas follow the common TradingView definitions.

export type Arr = number[];
const nans = (n: number): Arr => new Array<number>(n).fill(NaN);
const ok = (v: number) => !Number.isNaN(v);

export function sma(src: Arr, len: number): Arr {
  const out = nans(src.length);
  let sum = 0, bad = 0;
  for (let i = 0; i < src.length; i++) {
    if (ok(src[i])) sum += src[i]; else bad++;
    if (i >= len) { if (ok(src[i - len])) sum -= src[i - len]; else bad--; }
    if (i >= len - 1 && bad === 0) out[i] = sum / len;
  }
  return out;
}

// exponential average with smoothing alpha, seeded with the SMA of its first `len` values
function smooth(src: Arr, len: number, alpha: number): Arr {
  const out = nans(src.length);
  let prev = NaN, seen = 0, sum = 0;
  for (let i = 0; i < src.length; i++) {
    const v = src[i];
    if (!ok(v)) { out[i] = prev; continue; }
    if (seen < len) { sum += v; seen++; if (seen === len) prev = sum / len; out[i] = prev; continue; }
    prev = alpha * v + (1 - alpha) * prev;
    out[i] = prev;
  }
  return out;
}
export const ema = (src: Arr, len: number) => smooth(src, len, 2 / (len + 1));
export const rma = (src: Arr, len: number) => smooth(src, len, 1 / len);   // Wilder's smoothing

export function wma(src: Arr, len: number): Arr {
  const out = nans(src.length), den = (len * (len + 1)) / 2;
  for (let i = len - 1; i < src.length; i++) {
    let s = 0;
    for (let k = 0; k < len; k++) s += src[i - k] * (len - k);
    out[i] = s / den;                       // NaN in the window propagates, as it should
  }
  return out;
}
export function hma(src: Arr, len: number): Arr {
  const half = wma(src, Math.max(1, Math.floor(len / 2))), full = wma(src, len);
  return wma(half.map((v, i) => 2 * v - full[i]), Math.max(1, Math.round(Math.sqrt(len))));
}
export function dema(src: Arr, len: number): Arr {
  const e1 = ema(src, len), e2 = ema(e1, len);
  return e1.map((v, i) => 2 * v - e2[i]);
}
export function tema(src: Arr, len: number): Arr {
  const e1 = ema(src, len), e2 = ema(e1, len), e3 = ema(e2, len);
  return e1.map((v, i) => 3 * v - 3 * e2[i] + e3[i]);
}

function windowed(src: Arr, len: number, f: (w: Arr) => number): Arr {
  const out = nans(src.length);
  for (let i = len - 1; i < src.length; i++) {
    const w = src.slice(i - len + 1, i + 1);
    if (w.every(ok)) out[i] = f(w);
  }
  return out;
}
export const highest = (src: Arr, len: number) => windowed(src, len, (w) => Math.max(...w));
export const lowest = (src: Arr, len: number) => windowed(src, len, (w) => Math.min(...w));
export function stdev(src: Arr, len: number): Arr {       // population standard deviation, like ta.stdev
  return windowed(src, len, (w) => {
    const m = w.reduce((a, b) => a + b, 0) / len;
    return Math.sqrt(w.reduce((a, b) => a + (b - m) * (b - m), 0) / len);
  });
}

export function change(src: Arr, len = 1): Arr {
  return src.map((v, i) => (i >= len ? v - src[i - len] : NaN));
}
export function tr(h: Arr, l: Arr, c: Arr): Arr {
  return h.map((hi, i) => (i === 0 ? hi - l[i] : Math.max(hi - l[i], Math.abs(hi - c[i - 1]), Math.abs(l[i] - c[i - 1]))));
}
export const atr = (h: Arr, l: Arr, c: Arr, len: number) => rma(tr(h, l, c), len);

export function rsi(src: Arr, len: number): Arr {
  const ch = change(src);
  const up = rma(ch.map((v) => (ok(v) ? Math.max(v, 0) : NaN)), len);
  const dn = rma(ch.map((v) => (ok(v) ? Math.max(-v, 0) : NaN)), len);
  return up.map((u, i) => (!ok(u) || !ok(dn[i]) ? NaN : dn[i] === 0 ? 100 : u === 0 ? 0 : 100 - 100 / (1 + u / dn[i])));
}

export function macd(src: Arr, fast: number, slow: number, signal: number) {
  const f = ema(src, fast), s = ema(src, slow);
  const line = f.map((v, i) => v - s[i]);
  const sig = ema(line, signal);
  return { macd: line, signal: sig, hist: line.map((v, i) => v - sig[i]) };
}

export function stochRaw(src: Arr, h: Arr, l: Arr, len: number): Arr {
  const hh = highest(h, len), ll = lowest(l, len);
  return src.map((v, i) => (hh[i] === ll[i] ? NaN : (100 * (v - ll[i])) / (hh[i] - ll[i])));
}

export function cci(h: Arr, l: Arr, c: Arr, len: number): Arr {
  const tp = h.map((v, i) => (v + l[i] + c[i]) / 3), ma = sma(tp, len);
  return tp.map((v, i) => {
    if (i < len - 1 || !ok(ma[i])) return NaN;
    let md = 0;
    for (let k = 0; k < len; k++) md += Math.abs(tp[i - k] - ma[i]);
    md /= len;
    return md === 0 ? 0 : (v - ma[i]) / (0.015 * md);
  });
}

export function dmi(h: Arr, l: Arr, c: Arr, len: number, adxLen: number) {
  const n = h.length, pdm = nans(n), mdm = nans(n);
  for (let i = 1; i < n; i++) {
    const up = h[i] - h[i - 1], dn = l[i - 1] - l[i];
    pdm[i] = up > dn && up > 0 ? up : 0;
    mdm[i] = dn > up && dn > 0 ? dn : 0;
  }
  const trs = rma(tr(h, l, c).map((v, i) => (i === 0 ? NaN : v)), len);
  const plus = rma(pdm, len).map((v, i) => (100 * v) / trs[i]);
  const minus = rma(mdm, len).map((v, i) => (100 * v) / trs[i]);
  const dx = plus.map((p, i) => (p + minus[i] === 0 ? 0 : (100 * Math.abs(p - minus[i])) / (p + minus[i])));
  return { plus, minus, adx: rma(dx, adxLen) };
}

// Supertrend: returns the active band; `dir` 1 = up-trend (line below price), -1 = down-trend
export function supertrend(h: Arr, l: Arr, c: Arr, factor: number, len: number) {
  const a = atr(h, l, c, len), n = c.length, line = nans(n), dir = nans(n);
  let upPrev = NaN, dnPrev = NaN, d = 1;
  for (let i = 1; i < n; i++) {
    if (!ok(a[i])) continue;
    const mid = (h[i] + l[i]) / 2, pc = c[i - 1];
    let up = mid - factor * a[i], dn = mid + factor * a[i];
    if (ok(upPrev) && pc > upPrev) up = Math.max(up, upPrev);
    if (ok(dnPrev) && pc < dnPrev) dn = Math.min(dn, dnPrev);
    if (d === -1 && ok(dnPrev) && c[i] > dnPrev) d = 1;
    else if (d === 1 && ok(upPrev) && c[i] < upPrev) d = -1;
    line[i] = d === 1 ? up : dn;
    dir[i] = d;
    upPrev = up; dnPrev = dn;
  }
  return { line, dir };
}

export function psar(h: Arr, l: Arr, start: number, inc: number, max: number): Arr {
  const n = h.length, out = nans(n);
  if (n < 2) return out;
  let long = h[1] >= h[0], af = start, ep = long ? h[1] : l[1], sar = long ? l[0] : h[0];
  out[1] = sar;
  for (let i = 2; i < n; i++) {
    sar = sar + af * (ep - sar);
    if (long) {
      sar = Math.min(sar, l[i - 1], l[i - 2]);
      if (l[i] < sar) { long = false; sar = ep; ep = l[i]; af = start; }
      else if (h[i] > ep) { ep = h[i]; af = Math.min(max, af + inc); }
    } else {
      sar = Math.max(sar, h[i - 1], h[i - 2]);
      if (h[i] > sar) { long = true; sar = ep; ep = h[i]; af = start; }
      else if (l[i] < ep) { ep = l[i]; af = Math.min(max, af + inc); }
    }
    out[i] = sar;
  }
  return out;
}
