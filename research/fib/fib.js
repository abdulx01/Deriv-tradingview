/* Fib strategy engine - JavaScript copy of msnr-signal/fib_engine.py (= MT5 indicator SLK-Fib v1.04).
 * Keep the two in step: test/parity.mjs compares them on the same candles.
 *
 * Structure (1H): BOS = close beyond the leg extreme after a real pullback (>= 0.618 of the leg or
 * >= validPullAtr x ATR), else the leg extends. fib 1 = real extreme between the broken swing and the
 * BOS candle, fib 0 = leg extreme. MSS = close beyond the protected HL / LH -> fib the other way.
 * Signal: pullback into 0.618-0.654 / 0.786-0.822, 15M line-chart MSS, then a 1H engulfing candle
 * (SLK sweep-engulf) closing back out of the zone. Entry = close, SL = that candle's low / high, TP = 1:3.
 * Candles: {t, o, h, l, c} with t = open time in seconds (UTC).
 */
(function (root) {
  'use strict';
  var H1 = 3600, M15 = 900;
  var LEVELS = [0, 0.109, 0.127, 0.145, 0.214, 0.232, 0.25, 0.618, 0.636, 0.654, 0.786, 0.804, 0.822, 1];
  var FIB_CFG = {
    swing: 3, minSwingAtr: 1.5, minLegAtr: 2.0, validPullback: 0.618, validPullAtr: 6.5,
    golden: true, deep: true, closeOut: true, atrPeriod: 14,
    maxDistAtr: 0.25, minSweepAtr: 0.05, breakAtr: 0.10,
    mss15: true, mss15Strength: 2, rr: 3.0
  };

  // engine.sweep_engulf of the scanner: 1H engulfing candle at a level (BUY; SELL is the mirror)
  function sweepEngulf(prev, c, side, lvl, reach, minSweep, beyondMin) {
    if (side === 'BUY') {
      if (!(c.c > c.o)) return false;
      var own = c.l < prev.l - minSweep && c.l <= lvl + reach && c.h > prev.h && c.c > Math.max(prev.o, prev.c);
      return own || (prev.c < lvl - beyondMin && c.c > prev.h);
    }
    if (!(c.c < c.o)) return false;
    var own2 = c.h > prev.h + minSweep && c.h >= lvl - reach && c.l < prev.l && c.c < Math.min(prev.o, prev.c);
    return own2 || (prev.c > lvl + beyondMin && c.c < prev.l);
  }

  function lvl(f, r) { return f.p0 + r * (f.p1 - f.p0); }
  function touched(f, r, c) { var x = lvl(f, r); return f.dir > 0 ? c.l <= x : c.h >= x; }

  function FibEngine(cfg) {
    this.cfg = Object.assign({}, FIB_CFG, cfg || {});
    this.r = []; this.atr = []; this.zz = []; this.fibs = []; this.signals = []; this.m15 = [];
    this._sum = 0; this._prev = 0; this.lastT = 0;
  }
  var P = FibEngine.prototype;

  P.addM15 = function (c) {
    if (this.m15.length && c.t <= this.m15[this.m15.length - 1].t) return;
    this.m15.push(c);
  };

  P._pushAtr = function (c) {            // Wilder ATR, identical to SLK-Fib BuildAtr
    var n = this.r.length - 1, p = this.cfg.atrPeriod, prev = n > 0 ? this.r[n - 1] : null;
    var tr = prev ? Math.max(c.h - c.l, Math.abs(c.h - prev.c), Math.abs(c.l - prev.c)) : (c.h - c.l);
    if (n < p) {
      this._sum += tr;
      if (n === p - 1) { this._prev = this._sum / p; this.atr.push(this._prev); } else this.atr.push(0);
    } else { this._prev = (this._prev * (p - 1) + tr) / p; this.atr.push(this._prev); }
  };

  P._addPiv = function (t, j, price) {
    var zz = this.zz;
    if (zz.length) {
      var last = zz[zz.length - 1];
      if (last.type === t) {
        if (t > 0 ? price > last.price : price < last.price) { last.idx = j; last.price = price; }
        return;
      }
      if (Math.abs(price - last.price) < this.cfg.minSwingAtr * this.atr[j]) return;
    }
    zz.push({ type: t, idx: j, price: price });
  };

  P._zigzag = function (j) {
    var s = Math.max(1, this.cfg.swing), r = this.r;
    if (j - s < 0 || j + s >= r.length || this.atr[j] <= 0) return;
    var hi = true, lo = true;
    for (var k = j - s; k <= j + s; k++) {
      if (k === j) continue;
      if (!(r[j].h > r[k].h)) hi = false;
      if (!(r[j].l < r[k].l)) lo = false;
    }
    if (hi) this._addPiv(1, j, r[j].h);
    if (lo) this._addPiv(-1, j, r[j].l);
  };

  P._lastPiv = function (t) {
    for (var k = this.zz.length - 1; k >= 0; k--) if (this.zz[k].type === t) return this.zz[k];
    return null;
  };

  P._newFib = function (d, i, brokenIdx, brokenPx) {
    var r = this.r, frm = Math.min(brokenIdx + 1, i), o = frm, k;
    for (k = frm; k <= i; k++) if (d > 0 ? r[k].l < r[o].l : r[k].h > r[o].h) o = k;
    var e = o;
    for (k = o; k <= i; k++) if (d > 0 ? r[k].h > r[e].h : r[k].l < r[e].l) e = k;
    if (this.fibs.length) this.fibs[this.fibs.length - 1].endIdx = i;
    var p1 = d > 0 ? r[o].l : r[o].h;
    var f = { dir: d, i1: o, i0: e, p1: p1, p0: d > 0 ? r[e].h : r[e].l, bosFrom: brokenIdx, bosIdx: i, bosPx: brokenPx,
              frozen: false, deepest: 0, firedG: false, firedD: false, endIdx: -1, nSig: 0, maxRet: 0, maxPull: 0,
              nExt: 0, pbIdx: -1, pbPx: 0, mssIdx: o, mssPx: p1 };
    this.fibs.push(f);
    return f;
  };

  P.addH1 = function (c) {
    if (c.t <= this.lastT) return [];
    this.lastT = c.t;
    this.r.push(c); this._pushAtr(c);
    var i = this.r.length - 1, s = Math.max(1, this.cfg.swing);
    if (i - s >= s) this._zigzag(i - s);
    if (i < this.cfg.atrPeriod + 2 * s) return [];
    return this._step(i);
  };

  P._step = function (i) {
    var cfg = this.cfg, r = this.r, c = r[i], p = r[i - 1], atr = this.atr[i], s = Math.max(1, cfg.swing);
    if (!this.fibs.length) {
      var hi = this._lastPiv(1), lo = this._lastPiv(-1);
      if (hi && c.c > hi.price) return [['bos', this._newFib(1, i, hi.idx, hi.price)]];
      if (lo && c.c < lo.price) return [['bos', this._newFib(-1, i, lo.idx, lo.price)]];
      return [];
    }
    var f = this.fibs[this.fibs.length - 1], d = f.dir;
    if (d > 0 ? c.c < f.mssPx : c.c > f.mssPx) return [['mss', this._newFib(-d, i, f.mssIdx, f.mssPx)]];
    var valid = function () { return f.maxRet >= cfg.validPullback || (cfg.validPullAtr > 0 && f.maxPull >= cfg.validPullAtr * atr); };
    if (f.frozen && (d > 0 ? c.c > f.p0 : c.c < f.p0)) {
      if (valid()) return [['bos', this._newFib(d, i, f.i0, f.p0)]];
      f.frozen = false; f.deepest = 0; f.nExt++;
    }
    if (!f.frozen) {
      if (d > 0 ? c.h > f.p0 : c.l < f.p0) { f.p0 = d > 0 ? c.h : c.l; f.i0 = i; f.maxRet = 0; f.maxPull = 0; f.pbIdx = -1; }
      else if (i - f.i0 >= s) f.frozen = true;
    }
    if (f.i0 === i) return [];
    var leg = Math.abs(f.p0 - f.p1);
    if (leg > 0) {
      var pull = d > 0 ? f.p0 - c.l : c.h - f.p0;
      if (pull > f.maxPull) { f.maxPull = pull; f.pbIdx = i; f.pbPx = d > 0 ? c.l : c.h; }
      f.maxRet = Math.max(f.maxRet, pull / leg);
    }
    if (f.pbIdx >= 0 && f.pbIdx < i && f.pbIdx !== f.mssIdx && (d > 0 ? f.pbPx > f.mssPx : f.pbPx < f.mssPx)) {
      var away = d > 0 ? c.h - f.pbPx : f.pbPx - c.l;
      if (valid() && away >= 0.5 * f.maxPull) { f.mssIdx = f.pbIdx; f.mssPx = f.pbPx; }
    }
    if (touched(f, 0.618, c)) f.frozen = true;
    if (!f.frozen) return [];
    var z = touched(f, 0.786, c) ? 2 : (touched(f, 0.618, c) ? 1 : 0);
    f.deepest = Math.max(f.deepest, z);
    var zone = f.deepest;
    if (zone === 2 && !cfg.deep) zone = cfg.golden ? 1 : 0;
    if (zone === 1 && !cfg.golden) zone = 0;
    if (zone === 0 || (zone === 1 && f.firedG) || (zone === 2 && f.firedD) || leg < cfg.minLegAtr * atr) return [];
    var edge = lvl(f, zone === 2 ? 0.786 : 0.618);
    if (cfg.closeOut && !(d > 0 ? c.c > edge : c.c < edge)) return [];
    var side = d > 0 ? 'BUY' : 'SELL';
    if (!sweepEngulf(p, c, side, edge, cfg.maxDistAtr * atr, cfg.minSweepAtr * atr, cfg.breakAtr * atr)) return [];
    var mssT = null;
    if (cfg.mss15) {
      mssT = this._mss15(f, c);
      if (mssT === null) return [['engulf_no_mss', f]];
    }
    var sl = d > 0 ? c.l : c.h, risk = Math.abs(c.c - sl);
    if (risk <= 0) return [];
    if (zone === 1) f.firedG = true; else f.firedD = true;
    f.nSig++;
    var zname = zone === 2 ? '0.786-0.822' : '0.618-0.654';
    var sig = { id: 'FIB:' + c.t, t: c.t, side: side, type: 'FIB', zone: zname, edge: edge, entry: c.c, sl: sl,
                tp: c.c + d * cfg.rr * risk, p1: f.p1, p0: f.p0, mss15T: mssT, mssLevel: f.mssPx, fib: this.fibs.length - 1 };
    this.signals.push(sig);
    return [['signal', sig]];
  };

  // 15M line-chart MSS for the pullback of fib f, done by the close of 1H candle c (see fib_engine.py)
  P._mss15 = function (f, c) {
    var k = Math.max(1, this.cfg.mss15Strength), d = f.dir, t0 = this.r[f.i0].t, tEnd = c.t + H1;
    var bars = this.m15.filter(function (b) { return t0 <= b.t && b.t + M15 <= tEnd; });
    if (bars.length < 2 * k + 3) return null;
    var ext = 0, j, q;
    for (j = 1; j < bars.length; j++) if (d > 0 ? bars[j].l < bars[ext].l : bars[j].h > bars[ext].h) ext = j;
    if (!(d > 0 ? bars[ext].l <= lvl(f, 0.618) : bars[ext].h >= lvl(f, 0.618))) return null;
    var piv = null;
    for (j = ext - 1; j >= k; j--) {
      if (j + k >= bars.length) continue;
      var x = bars[j].c, ok = true;
      for (q = j - k; q <= j + k; q++) { if (q === j) continue; if (d > 0 ? !(x > bars[q].c) : !(x < bars[q].c)) { ok = false; break; } }
      if (ok) { piv = j; break; }
    }
    if (piv === null) return null;
    var level = bars[piv].c;
    for (var m = Math.max(ext + 1, piv + k + 1); m < bars.length; m++)
      if (d > 0 ? bars[m].c > level : bars[m].c < level) return bars[m].t;
    return null;
  };

  /* Run the engine over closed history up to time `upto` (seconds; a candle counts once it has CLOSED
   * by then). h1 / m15 oldest first. 15M candles of an hour go in before that hour's 1H candle. */
  FibEngine.run = function (h1, m15, upto, cfg) {
    var e = new FibEngine(cfg), j = 0;
    m15 = m15 || [];
    for (var i = 0; i < h1.length; i++) {
      var b = h1[i];
      if (upto != null && b.t + H1 > upto) break;
      while (j < m15.length && m15[j].t < b.t + H1) { e.addM15(m15[j]); j++; }
      e.addH1(b);
    }
    while (j < m15.length && (upto == null || m15[j].t + M15 <= upto)) { e.addM15(m15[j]); j++; }
    return e;
  };

  P.state = function () {
    if (!this.fibs.length) return null;
    var f = this.fibs[this.fibs.length - 1], r = this.r;
    return { dir: f.dir, fib1: f.p1, fib0: f.p0, t1: r[f.i1].t, t0: r[f.i0].t, l618: lvl(f, 0.618), l786: lvl(f, 0.786),
             mssPx: f.mssPx, mssT: r[f.mssIdx].t, bosPx: f.bosPx, bosFromT: r[f.bosFrom].t, bosT: r[f.bosIdx].t,
             frozen: f.frozen, zone: f.deepest, extended: f.nExt };
  };

  var api = { FibEngine: FibEngine, LEVELS: LEVELS, FIB_CFG: FIB_CFG, sweepEngulf: sweepEngulf, fibLevel: lvl, H1: H1, M15: M15 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DerivChartviewFib = api;
})(typeof window !== 'undefined' ? window : this);
