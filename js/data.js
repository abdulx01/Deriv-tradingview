/* Deriv market data straight from the browser (public WebSocket, no account, no token).
 * One connection, paced requests, retry on rate limits, keep-alive ping, auto-reconnect + resubscribe.
 * Candles: {t, o, h, l, c}, t = open time in seconds (UTC).
 */
(function (root) {
  'use strict';
  var WS_URL = 'wss://api.derivws.com/trading/v1/options/ws/public';
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function candle(c) { return { t: +c.epoch, o: +c.open, h: +c.high, l: +c.low, c: +c.close }; }

  function Deriv(url) {
    this.url = url || WS_URL; this.ws = null; this.id = 0; this.pending = {}; this.subs = {};
    this._open = null; this._chain = Promise.resolve(); this._last = 0; this.gap = 250;
    this.onStatus = function () {}; this.onOhlc = function () {};
  }
  var P = Deriv.prototype;

  P.connect = function () {
    var self = this;
    if (this._open) return this._open;
    this.onStatus('connecting');
    this._open = new Promise(function (resolve, reject) {
      var ws = new WebSocket(self.url), opened = false;
      self.ws = ws;
      ws.onopen = function () {
        opened = true; self.onStatus('live'); resolve(ws);
        self._ping = setInterval(function () { if (ws.readyState === 1) ws.send('{"ping":1}'); }, 25000);
        self._resubscribe();
      };
      ws.onmessage = function (ev) { var m; try { m = JSON.parse(ev.data); } catch (e) { return; } self._onMsg(m); };
      ws.onclose = function () {
        clearInterval(self._ping);
        if (self.ws === ws) { self.ws = null; self._open = null; }
        var p = self.pending; self.pending = {};
        Object.keys(p).forEach(function (k) { p[k].reject(new Error('Deriv connection closed')); });
        self.onStatus('offline');
        if (!opened) reject(new Error('Cannot reach Deriv'));
        setTimeout(function () { if (!self._open) self.connect().catch(function () {}); }, 3000);
      };
    });
    return this._open;
  };

  P._send = function (req) {
    var self = this;
    return this.connect().then(function (ws) {
      return new Promise(function (resolve, reject) {
        var id = ++self.id; req.req_id = id; self.pending[id] = { resolve: resolve, reject: reject };
        ws.send(JSON.stringify(req));
      });
    });
  };

  // paced request queue; retries Deriv rate limits and dropped connections
  P.call = function (req, tries) {
    var self = this;
    tries = tries == null ? 4 : tries;
    var run = function () {
      return sleep(Math.max(0, self._last + self.gap - Date.now())).then(function () {
        self._last = Date.now(); return self._send(Object.assign({}, req));
      });
    };
    var p = this._chain.then(run, run);
    this._chain = p.catch(function () {});
    return p.catch(function (err) {
      if (tries > 0 && err && (err.code === 'RateLimit' || /closed/.test(err.message)))
        return sleep(1500).then(function () { return self.call(req, tries - 1); });
      throw err;
    });
  };

  P._onMsg = function (m) {
    if (m.msg_type === 'ohlc' && m.ohlc) {
      var o = m.ohlc, s = this.subs[o.symbol + '|' + o.granularity];
      if (s) {
        if (m.subscription) s.id = m.subscription.id;
        this.onOhlc(o.symbol, +o.granularity, { t: +o.open_time, o: +o.open, h: +o.high, l: +o.low, c: +o.close });
      }
      return;
    }
    var p = m.req_id && this.pending[m.req_id];
    if (!p) return;
    delete this.pending[m.req_id];
    if (m.error) { var e = new Error(m.error.message || m.error.code); e.code = m.error.code; p.reject(e); }
    else p.resolve(m);
  };

  P.symbols = function () {
    return this.call({ active_symbols: 'brief' }).then(function (m) { return m.active_symbols || []; });
  };

  // up to `count` candles ending at `end` (epoch seconds, or 'latest')
  P.history = function (sym, gran, count, end) {
    return this.call({ ticks_history: sym, style: 'candles', granularity: gran, count: count || 2000,
                       end: end || 'latest', adjust_start_time: 1 })
      .then(function (m) { return (m.candles || []).map(candle); });
  };

  // live candles for sym/gran -> onOhlc(sym, gran, candle). Resolves with the latest few candles.
  P.subscribe = function (sym, gran) {
    var key = sym + '|' + gran;
    if (this.subs[key]) return Promise.resolve([]);
    this.subs[key] = { sym: sym, gran: gran, id: null };
    return this._sub(this.subs[key]);
  };
  P._sub = function (s) {
    return this.call({ ticks_history: s.sym, style: 'candles', granularity: s.gran, count: 5, end: 'latest',
                       subscribe: 1, adjust_start_time: 1 })
      .then(function (m) { if (m.subscription) s.id = m.subscription.id; return (m.candles || []).map(candle); });
  };
  P.unsubscribe = function (sym, gran) {
    var key = sym + '|' + gran, s = this.subs[key];
    if (!s) return Promise.resolve();
    delete this.subs[key];
    if (!s.id || !this.ws) return Promise.resolve();
    return this.call({ forget: s.id }, 0).catch(function () {});
  };
  P.unsubscribeAll = function () {
    this.subs = {};
    if (!this.ws) return Promise.resolve();
    return this.call({ forget_all: 'candles' }, 0).catch(function () {});
  };
  P._resubscribe = function () {
    var self = this;
    Object.keys(this.subs).forEach(function (k) {
      var s = self.subs[k];
      self._sub(s).then(function (cs) { cs.forEach(function (c) { self.onOhlc(s.sym, s.gran, c); }); })
        .catch(function () {});
    });
  };

  root.MSNRData = { Deriv: Deriv, WS_URL: WS_URL };
})(window);
