/* MSNR Chart - free, self-hosted charting for Deriv symbols: live candles, bar replay and drawing tools.
 * No backend: the browser talks to Deriv directly. Lightweight Charts 5 does the candles; drawings are
 * rendered by one series primitive (js/drawings.js).
 */
(function () {
  'use strict';
  var LWC = window.LightweightCharts, D = window.MSNRDraw;
  var TFS = [['1m', 60], ['5m', 300], ['15m', 900], ['30m', 1800], ['1H', 3600], ['4H', 14400], ['1D', 86400]];
  var SPEEDS = [1, 2, 4, 8, 16, 32];
  var $ = function (id) { return document.getElementById(id); };
  var esc = D.esc;
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem('msnr-chart:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('msnr-chart:' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var api = new window.MSNRData.Deriv();

  var S = {
    sym: LS.get('sym', 'R_25'), tf: LS.get('tf', 3600), pendingTf: null, symbols: {}, store: {}, bars: [], viewLen: 0,
    pip: 0.01, prec: 2, loadSeq: 0, hoverX: null, wasOffline: false,
    replay: { on: false, picking: false, idx: 0, playing: false, timer: null, speed: LS.get('speed', 4) }
  };

  // ---------------------------------------------------------------- chart
  var el = $('chart');
  var chart = LWC.createChart(el, {
    autoSize: true,
    layout: { background: { type: 'solid', color: '#131722' }, textColor: '#b2b5be', fontFamily: '-apple-system, "Segoe UI", Roboto, Arial, sans-serif' },
    grid: { vertLines: { color: '#1c2030' }, horzLines: { color: '#1c2030' } },
    crosshair: { mode: LWC.CrosshairMode.Normal },
    rightPriceScale: { borderColor: '#2a2e39' },
    timeScale: { borderColor: '#2a2e39', timeVisible: true, secondsVisible: false, rightOffset: 12 }
  });
  var series = chart.addSeries(LWC.CandlestickSeries, { upColor: '#26a69a', downColor: '#ef5350', borderVisible: false,
                                                         wickUpColor: '#26a69a', wickDownColor: '#ef5350' });
  var ts = chart.timeScale();

  // time <-> logical index over the bars on the chart; extrapolates past both ends
  function tToL(t) {
    var b = S.bars, n = S.viewLen, tf = S.tf;
    if (!n) return null;
    if (t >= b[n - 1].t) return n - 1 + (t - b[n - 1].t) / tf;
    if (t <= b[0].t) return (t - b[0].t) / tf;
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var md = (lo + hi) >> 1; if (b[md].t <= t) lo = md; else hi = md; }
    return lo + (t - b[lo].t) / (b[hi].t - b[lo].t);
  }
  function lToT(l) {
    var b = S.bars, n = S.viewLen, tf = S.tf;
    if (!n) return null;
    if (l >= n - 1) return b[n - 1].t + (l - (n - 1)) * tf;
    if (l <= 0) return b[0].t + l * tf;
    var i = Math.floor(l);
    return b[i].t + (l - i) * (b[i + 1].t - b[i].t);
  }
  function lToX(l) {            // LWC only maps whole logical indexes: interpolate between bars
    var i = Math.floor(l), f = l - i, x0 = ts.logicalToCoordinate(i);
    if (x0 == null || !f) return x0;
    var x1 = ts.logicalToCoordinate(i + 1);
    return x1 == null ? x0 : x0 + f * (x1 - x0);
  }
  function tToX(t) { var l = tToL(t); return l == null ? null : lToX(l); }
  function xToT(x) { var l = ts.coordinateToLogical(x); return l == null ? null : lToT(l); }
  function lw(b) { return { time: b.t, open: b.o, high: b.h, low: b.l, close: b.c }; }   // store bar -> chart bar
  function fmt(p) { return p == null || isNaN(p) ? '-' : (+p).toFixed(S.prec); }
  function ft(t) { return new Date(t * 1000).toISOString().slice(0, 16).replace('T', ' '); }
  function lowerBound(a, t) { var lo = 0, hi = a.length; while (lo < hi) { var md = (lo + hi) >> 1; if (a[md].t < t) lo = md + 1; else hi = md; } return lo; }
  function countClosed(a, gran, upto) { return lowerBound(a, upto - gran + 1); }  // bars with t + gran <= upto

  // ---------------------------------------------------------------- overlay primitive (drawings + replay picker)
  var overlay = {
    _req: null,
    attached: function (p) { this._req = p.requestUpdate; },
    detached: function () { this._req = null; },
    updateAllViews: function () {},
    paneViews: function () { return [this._view]; },
    update: function () { if (this._req) this._req(); }
  };
  overlay._view = {
    zOrder: function () { return 'top'; },
    renderer: function () {
      return { draw: function (target) {
        target.useMediaCoordinateSpace(function (sc) {
          var ctx = sc.context, w = sc.mediaSize.width, h = sc.mediaSize.height;
          if (!S.viewLen) return;
          try { draw.render(ctx, w, h); } catch (e) { console.error(e); }
          if (S.replay.picking && S.hoverX != null) {
            ctx.fillStyle = 'rgba(41,98,255,0.08)'; ctx.fillRect(S.hoverX, 0, w - S.hoverX, h);
            ctx.strokeStyle = '#2962ff'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(S.hoverX, 0); ctx.lineTo(S.hoverX, h); ctx.stroke();
          }
        });
      } };
    }
  };
  series.attachPrimitive(overlay);

  var draw = new D.Drawings({
    tToX: tToX, xToT: xToT, tToL: tToL, fmt: fmt, host: $('chartWrap'),
    pToY: function (p) { return series.priceToCoordinate(p); },
    yToP: function (y) { return series.coordinateToPrice(y); },
    barAtX: function (x) { var l = ts.coordinateToLogical(x); if (l == null) return null; var i = Math.round(l); return i >= 0 && i < S.viewLen ? S.bars[i] : null; },
    bars: function () { return { b: S.bars, n: S.viewLen, tf: S.tf }; },
    tf: function () { return S.tf; },
    redraw: function () { overlay.update(); },
    askText: askText
  });

  // small inline text box on the chart (window.prompt can be blocked in embedded browsers)
  function askText(initial, x, y, cb) {
    var inp = document.createElement('input'), done = false;
    inp.className = 'textEdit'; inp.value = initial || ''; inp.placeholder = 'Text, Enter to place';
    inp.style.left = Math.max(0, x) + 'px'; inp.style.top = Math.max(0, y - 26) + 'px';
    $('chartWrap').appendChild(inp);
    var end = function (v) { if (done) return; done = true; inp.remove(); cb(v); };
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') end(inp.value.trim()); else if (e.key === 'Escape') end(null);
      e.stopPropagation();
    });
    inp.addEventListener('blur', function () { end(inp.value.trim() || null); });
    setTimeout(function () { inp.focus(); inp.select(); }, 0);
  }

  // ---------------------------------------------------------------- data / store
  function setStore(gran, arr) {
    var st = S.store[gran], oldFirst = st.bars.length ? st.bars[0].t : null;
    st.bars = arr;
    if (gran === S.tf) {
      var shift = oldFirst == null ? 0 : lowerBound(arr, oldFirst), r = ts.getVisibleLogicalRange();
      S.bars = arr;
      if (S.replay.on) S.replay.idx += shift;
      setView();
      if (r) ts.setVisibleLogicalRange({ from: r.from + shift, to: r.to + shift });
    }
  }
  function mergeBars(a, b) {
    var m = new Map();
    a.forEach(function (x) { m.set(x.t, x); });
    b.forEach(function (x) { m.set(x.t, x); });
    return Array.from(m.values()).sort(function (x, y) { return x.t - y.t; });
  }
  async function fetchStore(gran) {
    var sym = S.sym, cs = await api.history(sym, gran, 2000);
    if (sym !== S.sym) return;
    if (S.store[gran]) setStore(gran, mergeBars(S.store[gran].bars, cs));
    else S.store[gran] = { bars: cs, done: false, busy: false };
  }
  async function loadOlder(gran) {
    var st = S.store[gran];
    if (!st || st.busy || st.done || !st.bars.length) return 0;
    st.busy = true;
    var sym = S.sym;
    try {
      var first = st.bars[0].t, cs = await api.history(sym, gran, 2000, first - 1);
      if (sym !== S.sym || S.store[gran] !== st) return 0;
      var old = cs.filter(function (c) { return c.t < first; });
      if (!old.length) { st.done = true; return 0; }
      setStore(gran, old.concat(st.bars));
      return old.length;
    } finally { st.busy = false; }
  }
  function liveSub(sym, gran) {
    api.subscribe(sym, gran).then(function (cs) { cs.forEach(function (c) { onOhlc(sym, gran, c); }); })
      .catch(function (e) { toast('Live data: ' + e.message, true); });
  }
  function onOhlc(sym, gran, c) {
    var st = S.store[gran];
    if (sym !== S.sym || !st) return;
    var a = st.bars, last = a[a.length - 1];
    if (last && c.t < last.t) return;
    if (!last || c.t > last.t) a.push(c); else a[a.length - 1] = c;
    if (gran === S.tf && !S.replay.on) { S.viewLen = a.length; series.update(lw(c)); }
    overlay.update();
  }
  api.onOhlc = onOhlc;
  api.onStatus = function (s) {
    var d = $('status');
    d.className = 'dot ' + s; d.textContent = s === 'live' ? 'Deriv live' : s;
    if (s === 'offline') S.wasOffline = true;
    if (s === 'live' && S.wasOffline) {          // fill the gap after a reconnect
      S.wasOffline = false;
      Object.keys(S.store).forEach(function (g) { fetchStore(+g).catch(function () {}); });
    }
  };

  async function loadSymbol(sym) {
    var seq = ++S.loadSeq;
    if (S.replay.on || S.replay.picking) exitReplay();
    S.sym = sym; LS.set('sym', sym); $('sym').value = sym; S.pendingTf = null; renderTfs();
    var info = S.symbols[sym];
    S.pip = info && info.pip ? +info.pip : 0.01;
    S.prec = Math.max(0, Math.min(8, Math.round(-Math.log10(S.pip))));
    series.applyOptions({ priceFormat: { type: 'price', precision: S.prec, minMove: S.pip } });
    S.store = {}; S.bars = []; S.viewLen = 0;
    series.setData([]);
    draw.load(sym);
    document.title = sym + ' · MSNR Chart';
    await api.unsubscribeAll();
    toast('Loading ' + (info ? info.name : sym) + '…');
    try {
      await fetchStore(S.tf);
      if (seq !== S.loadSeq) return;
      S.bars = S.store[S.tf].bars; setView(); ts.scrollToRealTime();
      liveSub(sym, S.tf);
      toast('');
    } catch (err) { if (seq === S.loadSeq) toast('Load failed: ' + err.message, true); }
  }

  // The chart keeps showing the old timeframe until the new data is in; then everything switches at once.
  async function setTf(tf) {
    if (tf === (S.pendingTf || S.tf)) return;
    var T = S.replay.on ? S.bars[S.replay.idx].t + S.tf : null, old = S.tf, seq = S.loadSeq;
    stopPlay();
    S.pendingTf = tf; renderTfs();
    toast('Loading ' + TFS.filter(function (x) { return x[1] === tf; })[0][0] + '…');
    try {
      if (tf !== old) await fetchStore(tf);
      if (seq !== S.loadSeq || S.pendingTf !== tf) return;
      if (T != null) {
        for (var p = 0; p < 15 && S.store[tf].bars[0].t > T - 150 * tf && !S.store[tf].done; p++) {
          await loadOlder(tf);
          if (seq !== S.loadSeq || S.pendingTf !== tf) return;
        }
      }
      S.pendingTf = null;
      if (tf === old) { renderTfs(); toast(''); return; }
      S.tf = tf; LS.set('tf', tf); renderTfs();
      S.bars = S.store[tf].bars;
      if (T != null) S.replay.idx = Math.max(0, countClosed(S.bars, tf, T) - 1);
      setView();
      if (T != null) focusReplay(); else ts.scrollToRealTime();
      liveSub(S.sym, tf);
      api.unsubscribe(S.sym, old);
      toast('');
    } catch (err) {
      if (S.pendingTf === tf) { S.pendingTf = null; renderTfs(); }
      toast('Load failed: ' + err.message, true);
    }
  }

  function setView() {
    var n = S.replay.on ? S.replay.idx + 1 : S.bars.length;
    S.viewLen = n;
    series.setData((S.replay.on ? S.bars.slice(0, n) : S.bars).map(lw));
    overlay.update();
  }

  ts.subscribeVisibleLogicalRangeChange(function (r) {
    if (r && r.from < 30 && S.viewLen) loadOlder(S.tf).catch(function () {});
  });

  // ---------------------------------------------------------------- replay
  function syncReplayUi() {
    $('btnReplay').classList.toggle('on', S.replay.on || S.replay.picking);
    $('replayBar').hidden = !(S.replay.on || S.replay.picking);
    $('rpPlay').innerHTML = S.replay.playing ? '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>';
    $('rpTime').textContent = S.replay.on ? ft(S.bars[S.replay.idx].t) + ' UTC' : 'pick a bar';
    $('rpSpeed').value = String(S.replay.speed);
  }
  function startPick() {
    if (!S.viewLen) return;
    stopPlay();
    S.replay.picking = true;
    toast('Click a candle to start the replay there · Esc cancels');
    syncReplayUi(); overlay.update();
  }
  function pickAt(x) {
    var l = ts.coordinateToLogical(x);
    if (l == null) return;
    var i = Math.max(1, Math.min(S.viewLen - 1, Math.round(l)));
    S.replay.picking = false; toast('');
    S.replay.on = true; S.replay.idx = i;
    setView(); focusReplay(); syncReplayUi();
  }
  function focusReplay() {
    var r = ts.getVisibleLogicalRange(), w = r ? Math.max(40, r.to - r.from) : 120, i = S.replay.idx;
    ts.setVisibleLogicalRange({ from: i - w * 0.75, to: i + w * 0.25 });
  }
  function step(d) {
    if (!S.replay.on) return;
    var i = S.replay.idx + d;
    if (i < 0 || i >= S.bars.length) { stopPlay(); if (i >= S.bars.length) toast('Replay reached the latest bar'); return; }
    S.replay.idx = i;
    if (d === 1) { S.viewLen = i + 1; series.update(lw(S.bars[i])); overlay.update(); } else setView();
    $('rpTime').textContent = ft(S.bars[i].t) + ' UTC';
  }
  function play() {
    if (!S.replay.on) return;
    stopPlay();
    S.replay.playing = true;
    S.replay.timer = setInterval(function () { step(1); }, Math.max(30, 1000 / S.replay.speed));
    syncReplayUi();
  }
  function stopPlay() {
    if (S.replay.timer) clearInterval(S.replay.timer);
    S.replay.timer = null;
    if (S.replay.playing) { S.replay.playing = false; syncReplayUi(); }
  }
  function exitReplay() {
    stopPlay();
    var was = S.replay.on;
    S.replay.on = false; S.replay.picking = false; toast('');
    setView();
    if (was) ts.scrollToRealTime();
    syncReplayUi();
  }

  // ---------------------------------------------------------------- pointer / keyboard
  var blockMouse = false;
  function rel(e) { var r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function paneW() { return ts.width(); }
  function inPane(p) { return p.x >= 0 && p.y >= 0 && p.x < ts.width() && p.y < el.clientHeight - ts.height(); }
  el.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    var p = rel(e);
    if (!inPane(p)) return;
    var used = false;
    if (S.replay.picking) { pickAt(p.x); used = true; }
    else used = draw.down(p.x, p.y, paneW());
    blockMouse = used;
    if (used) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  ['mousedown', 'mousemove'].forEach(function (t) {
    el.addEventListener(t, function (e) { if (blockMouse && (t === 'mousedown' || draw.busy())) { e.stopPropagation(); if (t === 'mousedown') e.preventDefault(); } }, true);
  });
  window.addEventListener('pointermove', function (e) {
    var p = rel(e);
    S.hoverX = inPane(p) ? p.x : null;
    draw.move(p.x, p.y);
    if (S.replay.picking) overlay.update();
    el.style.cursor = S.replay.picking ? 'crosshair' : (inPane(p) ? draw.cursor(p.x, p.y, paneW()) : '');
  });
  window.addEventListener('pointerup', function (e) { var p = rel(e); draw.up(p.x, p.y); blockMouse = false; });
  el.addEventListener('dblclick', function (e) { var p = rel(e); if (inPane(p) && draw.dbl(p.x, p.y, paneW())) e.stopPropagation(); }, true);

  // buttons must not keep focus, or Space / Enter would press them again instead of driving the replay
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('button'); if (b) b.blur(); });
  document.addEventListener('keyup', function (e) { if (e.key === ' ' && S.replay.on && e.target.tagName === 'BUTTON') e.preventDefault(); });
  document.addEventListener('keydown', function (e) {
    var tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || document.querySelector('.dlg-back')) return;
    if (e.key === 'Escape' && S.replay.picking) { exitReplay(); return; }
    if (e.key === 'Escape') closeFlyout();
    if (draw.key(e)) { e.preventDefault(); return; }
    if (S.replay.on) {
      if (e.key === 'ArrowRight') { stopPlay(); step(1); e.preventDefault(); return; }
      if (e.key === 'ArrowLeft') { stopPlay(); step(-1); e.preventDefault(); return; }
      if (e.key === ' ') { if (S.replay.playing) stopPlay(); else play(); e.preventDefault(); return; }
    }
    if (e.altKey && !e.ctrlKey) {
      var map = { t: 'trend', h: 'hline', j: 'hray', v: 'vline', c: 'channel', r: 'rect', f: 'fib', l: 'long', s: 'short', m: 'measure', x: 'text', b: 'brush' };
      var tool = map[e.key.toLowerCase()];
      if (tool) { pickTool(tool); e.preventDefault(); }
    }
  });

  // ---------------------------------------------------------------- toolbar (grouped tools with flyout menus)
  var ICONS = {
    cursor: '<path d="M6 3l12 8.5-5.5 1.2L9.5 19z"/>',
    trend: '<path d="M5 19L19 5"/><circle cx="5" cy="19" r="1.8"/><circle cx="19" cy="5" r="1.8"/>',
    ray: '<path d="M5 19L21 3"/><circle cx="5" cy="19" r="1.8"/><circle cx="12" cy="12" r="1.8"/>',
    extended: '<path d="M2 22L22 2"/><circle cx="8" cy="16" r="1.8"/><circle cx="16" cy="8" r="1.8"/>',
    arrow: '<path d="M5 19L19 5M11 5h8v8"/>',
    hline: '<path d="M2 12h20"/>',
    hray: '<path d="M7 12h15"/><circle cx="5" cy="12" r="1.8"/>',
    vline: '<path d="M12 2v20"/>',
    cross: '<path d="M12 2v20M2 12h20"/>',
    channel: '<path d="M3 15L15 3M9 21L21 9"/>',
    fib: '<path d="M3 5h18M3 10h18M3 14h18M3 19h18M5 19L19 5"/>',
    fibext: '<path d="M3 6h18M3 12h18M3 18h18M4 20l6-8 4 4"/>',
    rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
    ellipse: '<ellipse cx="12" cy="12" rx="9" ry="6"/>',
    brush: '<path d="M4 18c3 0 3-4 6-4s3 3 6 1 3-6 4-8"/>',
    long: '<rect x="4" y="4" width="16" height="9" stroke="#26a69a"/><rect x="4" y="13" width="16" height="6" stroke="#ef5350"/>',
    short: '<rect x="4" y="5" width="16" height="6" stroke="#ef5350"/><rect x="4" y="11" width="16" height="9" stroke="#26a69a"/>',
    measure: '<path d="M12 3v18M3 12h18M8 7l4-4 4 4M8 17l4 4 4-4"/>',
    text: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>'
  };
  var KEYS = { trend: 'Alt+T', hline: 'Alt+H', hray: 'Alt+J', vline: 'Alt+V', channel: 'Alt+C', rect: 'Alt+R', fib: 'Alt+F',
               long: 'Alt+L', short: 'Alt+S', measure: 'Alt+M', text: 'Alt+X', brush: 'Alt+B' };
  function svg(k) { return '<svg viewBox="0 0 24 24">' + ICONS[k] + '</svg>'; }
  var groupTool = LS.get('groupTool', {});
  var favTools = LS.get('favTools', []).filter(function (t) { return D.TOOLS[t]; });
  function star(kind, id, on) { return '<i class="star' + (on ? ' on' : '') + '" data-star="' + kind + '" data-id="' + id + '" title="' + (on ? 'Remove from' : 'Add to') + ' favorites">' + (on ? '★' : '☆') + '</i>'; }
  function renderFavs() {
    var bar = $('favBar');
    bar.hidden = !favTools.length;
    bar.innerHTML = favTools.map(function (t) { return '<button data-tool="' + t + '" title="' + esc(D.TOOLS[t].name) + (KEYS[t] ? ' (' + KEYS[t] + ')' : '') + '">' + svg(t) + '</button>'; }).join('');
    syncToolState();
  }
  function toggleStar(el) {      // one place for both lists: flips the star in place, saves, re-renders what shows it
    var kind = el.dataset.star, id = kind === 'tf' ? +el.dataset.id : el.dataset.id, list = kind === 'tf' ? favTfs : favTools;
    var on = list.indexOf(id) < 0;
    if (on) list.push(id); else list.splice(list.indexOf(id), 1);
    if (kind === 'tf') list.sort(function (a, b) { return a - b; });
    el.outerHTML = star(kind, id, on);
    if (kind === 'tf') { LS.set('favTfs', favTfs); renderTfs(); } else { LS.set('favTools', favTools); renderFavs(); }
  }
  function renderTools() {
    var html = '<button data-tool="cursor" title="Cursor (Esc)">' + svg('cursor') + '</button><hr>';
    D.GROUPS.forEach(function (g) {
      var cur = groupTool[g.id] && g.tools.indexOf(groupTool[g.id]) >= 0 ? groupTool[g.id] : g.tools[0];
      html += '<div class="tg"><button data-tool="' + cur + '" data-g="' + g.id + '" title="' + esc(D.TOOLS[cur].name) + (KEYS[cur] ? ' (' + KEYS[cur] + ')' : '') + '">' + svg(cur) + '</button>' +
        (g.tools.length > 1 ? '<button class="more" data-more="' + g.id + '" title="More ' + esc(g.name.toLowerCase()) + '">›</button>' : '') + '</div>';
    });
    html += '<hr><button id="tMagnet" title="Magnet: snap to open / high / low / close">' + '<svg viewBox="0 0 24 24"><path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4z"/><path d="M6 8h4M14 8h4"/></svg></button>' +
      '<button id="tStay" title="Stay in drawing mode"><svg viewBox="0 0 24 24"><path d="M14 4l6 6-9 9H5v-6z"/><path d="M4 21h16"/></svg></button>' +
      '<button id="tLock" title="Lock all drawings"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></button>' +
      '<button id="tHide" title="Hide all drawings"><svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button>' +
      '<button id="tClear" title="Remove all drawings on this symbol"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>';
    $('tools').innerHTML = html;
    syncToolState();
  }
  function syncToolState() {
    Array.prototype.forEach.call(document.querySelectorAll('#tools button[data-tool], #favBar button[data-tool]'), function (b) { b.classList.toggle('on', b.dataset.tool === draw.tool); });
    $('tMagnet').classList.toggle('on', draw.magnet);
    $('tStay').classList.toggle('on', draw.stay);
    $('tLock').classList.toggle('on', draw.lockAll);
    $('tHide').classList.toggle('on', draw.hideAll);
  }
  function pickTool(t) {
    var g = D.GROUPS.filter(function (x) { return x.tools.indexOf(t) >= 0; })[0];
    if (g && groupTool[g.id] !== t) { groupTool[g.id] = t; LS.set('groupTool', groupTool); renderTools(); }
    draw.setTool(t);
    closeFlyout();
  }
  function closeFlyout() { var f = document.querySelector('.flyout'); if (f) f.remove(); }
  function openFlyout(gid, anchor) {
    closeFlyout();
    var g = D.GROUPS.filter(function (x) { return x.id === gid; })[0], r = anchor.getBoundingClientRect();
    var f = document.createElement('div');
    f.className = 'flyout';
    f.style.left = (r.right + 4) + 'px'; f.style.top = (r.top - 4) + 'px';
    f.innerHTML = '<div class="fh">' + esc(g.name) + '</div>' + g.tools.map(function (t) {
      return '<button data-pick="' + t + '">' + svg(t) + '<span>' + esc(D.TOOLS[t].name) + '</span><small>' + (KEYS[t] || '') + '</small>' + star('tool', t, favTools.indexOf(t) >= 0) + '</button>';
    }).join('');
    document.body.appendChild(f);
  }
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.flyout, [data-more], [data-tfmenu]')) closeFlyout(); });
  document.addEventListener('click', function (e) {
    var st = e.target.closest('[data-star]'), b;
    if (st) { e.stopPropagation(); toggleStar(st); return; }
    if ((b = e.target.closest('[data-pick]'))) pickTool(b.dataset.pick);
    else if ((b = e.target.closest('[data-tfpick]'))) { closeFlyout(); setTf(+b.dataset.tfpick); }
  });
  $('favBar').addEventListener('click', function (e) { var b = e.target.closest('button[data-tool]'); if (b) pickTool(b.dataset.tool); });
  $('tools').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.more) { var f = document.querySelector('.flyout'); if (f) closeFlyout(); else openFlyout(b.dataset.more, b); return; }
    if (b.dataset.tool) pickTool(b.dataset.tool);
    else if (b.id === 'tMagnet') { draw.magnet = !draw.magnet; LS.set('magnet', draw.magnet); }
    else if (b.id === 'tStay') { draw.stay = !draw.stay; LS.set('stay', draw.stay); }
    else if (b.id === 'tLock') { draw.lockAll = !draw.lockAll; }
    else if (b.id === 'tHide') { draw.hideAll = !draw.hideAll; if (draw.hideAll) draw.select(null); overlay.update(); }
    else if (b.id === 'tClear') {          // two clicks within 3 s remove every drawing on this symbol
      if (!draw.items.length) return;
      if (clearArmed) {
        clearTimeout(clearArmed); clearArmed = null; b.classList.remove('arm');
        draw.clear(); toast('Removed - Ctrl+Z brings them back'); setTimeout(function () { toast(''); }, 2500);
      }
      else {
        b.classList.add('arm'); toast('Click the trash again to remove all ' + draw.items.length + ' drawings on ' + S.sym);
        clearArmed = setTimeout(function () { clearArmed = null; b.classList.remove('arm'); toast(''); }, 3000);
        return;
      }
    }
    syncToolState();
  });
  var clearArmed = null;
  draw.magnet = LS.get('magnet', false);
  draw.stay = LS.get('stay', false);
  draw.onTool = syncToolState;

  // ---------------------------------------------------------------- selected-drawing toolbar + object list
  draw.onSelect = function (d) {
    var bar = $('selBar');
    if (!d) { bar.hidden = true; return; }
    var p = d.props, colorKey = 'color' in p ? 'color' : ('tpColor' in p ? 'tpColor' : ('upColor' in p ? 'upColor' : null));
    bar.innerHTML = '<span class="nm">' + esc(D.TOOLS[d.type].name) + '</span>' +
      (colorKey ? '<input type="color" id="sbColor" title="Color" value="' + esc(p[colorKey]) + '">' : '') +
      ('width' in p ? '<select id="sbWidth" title="Line width">' + [1, 2, 3, 4].map(function (n) { return '<option' + (n === p.width ? ' selected' : '') + ' value="' + n + '">' + n + 'px</option>'; }).join('') + '</select>' : '') +
      '<button data-sb="settings" title="Settings (double-click the drawing)"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg></button>' +
      '<button data-sb="lock" class="' + (d.locked ? 'on' : '') + '" title="' + (d.locked ? 'Unlock' : 'Lock') + '"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></button>' +
      '<button data-sb="clone" title="Clone"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="1"/><path d="M16 8V4H4v12h4"/></svg></button>' +
      '<button data-sb="delete" title="Delete (Del)"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>';
    bar.hidden = false;
    var c = $('sbColor'), w = $('sbWidth');
    if (c) c.addEventListener('change', function () { draw.update(d, function () { d.props[colorKey] = c.value; if (colorKey === 'color' && 'fillColor' in d.props) d.props.fillColor = c.value; }); });
    if (w) w.addEventListener('change', function () { w.blur(); draw.update(d, function () { d.props.width = +w.value; }); });
  };
  $('selBar').addEventListener('click', function (e) {
    var b = e.target.closest('[data-sb]'), d = draw.sel;
    if (!b || !d) return;
    var a = b.dataset.sb;
    if (a === 'settings') draw.openSettings(d);
    else if (a === 'lock') draw.update(d, function () { d.locked = !d.locked; });
    else if (a === 'clone') draw.duplicate(d);
    else if (a === 'delete') draw.remove(d);
  });
  function drawingLabel(d) {
    var p = d.props;
    if (d.type === 'text') return '"' + String(p.text || '').slice(0, 24) + '"';
    if (d.type === 'hline' || d.type === 'hray') return fmt(d.pts[0].p);
    return ft(d.pts[0].t).slice(5);
  }
  draw.onChange = function () {
    var list = $('objList'), items = draw.items.slice().reverse();
    $('objCount').textContent = items.length ? items.length : '';
    list.innerHTML = items.length ? items.map(function (d) {
      return '<li data-id="' + esc(d.id) + '" class="' + (d === draw.sel ? 'sel' : '') + (d.hidden ? ' hid' : '') + '">' + svg(d.type) +
        '<span class="nm">' + esc(D.TOOLS[d.type].name) + ' <small>' + esc(drawingLabel(d)) + '</small></span>' +
        '<button data-o="hide" title="' + (d.hidden ? 'Show' : 'Hide') + '">' + (d.hidden ? '◌' : '●') + '</button>' +
        '<button data-o="lock" title="' + (d.locked ? 'Unlock' : 'Lock') + '" class="' + (d.locked ? 'on' : '') + '">' + (d.locked ? '🔒' : '🔓') + '</button>' +
        '<button data-o="del" title="Delete">×</button></li>';
    }).join('') : '<li class="muted">No drawings on this symbol yet. Pick a tool on the left.</li>';
  };
  $('objList').addEventListener('click', function (e) {
    var li = e.target.closest('li[data-id]');
    if (!li) return;
    var d = draw.items.filter(function (x) { return x.id === li.dataset.id; })[0];
    if (!d) return;
    var o = e.target.closest('[data-o]');
    if (!o) {
      draw.select(d); draw.onChange();
      var l = tToL(d.pts[0].t), r = ts.getVisibleLogicalRange();
      if (l != null && r && (l < r.from || l > r.to)) { var w = r.to - r.from; ts.setVisibleLogicalRange({ from: l - w / 2, to: l + w / 2 }); }
      return;
    }
    if (o.dataset.o === 'hide') draw.update(d, function () { d.hidden = !d.hidden; if (d.hidden && draw.sel === d) draw.sel = null; });
    else if (o.dataset.o === 'lock') draw.update(d, function () { d.locked = !d.locked; });
    else if (o.dataset.o === 'del') draw.remove(d);
  });
  var baseSelect = draw.onSelect;
  draw.onSelect = function (d) { baseSelect(d); draw.onChange(); };

  // ---------------------------------------------------------------- top bar
  var toastTimer = null;
  function toast(msg, err) {
    var t = $('toast');
    t.textContent = msg || ''; t.className = err ? 'err' : '';
    clearTimeout(toastTimer);
    if (msg && err) toastTimer = setTimeout(function () { t.textContent = ''; }, 6000);
  }
  var favTfs = LS.get('favTfs', TFS.map(function (x) { return x[1]; }));
  function renderTfs() {
    var cur = S.pendingTf || S.tf;
    $('tfs').innerHTML = TFS.filter(function (x) { return x[1] === cur || favTfs.indexOf(x[1]) >= 0; })
      .map(function (x) { return '<button data-tf="' + x[1] + '" class="' + (x[1] === cur ? 'on' : '') + '">' + x[0] + '</button>'; }).join('') +
      '<button data-tfmenu="1" title="All timeframes (star to pin)">▾</button>';
  }
  function openTfMenu(anchor) {
    closeFlyout();
    var r = anchor.getBoundingClientRect(), f = document.createElement('div'), cur = S.pendingTf || S.tf;
    f.className = 'flyout';
    f.style.left = r.left + 'px'; f.style.top = (r.bottom + 4) + 'px';
    f.innerHTML = '<div class="fh">Timeframes</div>' + TFS.map(function (x) {
      return '<button data-tfpick="' + x[1] + '"' + (x[1] === cur ? ' class="on"' : '') + '><span>' + x[0] + '</span>' + star('tf', x[1], favTfs.indexOf(x[1]) >= 0) + '</button>';
    }).join('');
    document.body.appendChild(f);
  }
  $('tfs').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tfmenu) { if (document.querySelector('.flyout')) closeFlyout(); else openTfMenu(b); }
    else setTf(+b.dataset.tf);
  });
  $('sym').addEventListener('change', function () { this.blur(); loadSymbol(this.value); });
  $('btnReplay').addEventListener('click', function () { if (S.replay.on || S.replay.picking) exitReplay(); else startPick(); });
  $('rpPick').addEventListener('click', function () { stopPlay(); S.replay.on = false; setView(); startPick(); });
  $('rpBack').addEventListener('click', function () { stopPlay(); step(-1); });
  $('rpFwd').addEventListener('click', function () { stopPlay(); step(1); });
  $('rpPlay').addEventListener('click', function () { if (S.replay.playing) stopPlay(); else play(); });
  $('rpExit').addEventListener('click', exitReplay);
  $('rpSpeed').innerHTML = SPEEDS.map(function (s) { return '<option value="' + s + '">' + s + ' bar/s</option>'; }).join('');
  $('rpSpeed').addEventListener('change', function () { this.blur(); S.replay.speed = +this.value; LS.set('speed', S.replay.speed); if (S.replay.playing) play(); });

  chart.subscribeCrosshairMove(function (param) {
    var b = param && param.seriesData && param.seriesData.get(series);
    if (!b && S.viewLen) b = lw(S.bars[S.viewLen - 1]);
    if (!b) { $('legend').innerHTML = ''; return; }
    var c = b.close >= b.open ? 'up' : 'dn', ch = b.close - b.open;
    $('legend').innerHTML = 'O <b class="' + c + '">' + fmt(b.open) + '</b> H <b class="' + c + '">' + fmt(b.high) + '</b> L <b class="' + c + '">' + fmt(b.low) +
      '</b> C <b class="' + c + '">' + fmt(b.close) + '</b> <b class="' + c + '">' + (ch >= 0 ? '+' : '') + fmt(ch) + ' (' + (ch / b.open * 100).toFixed(2) + '%)</b>';
  });

  async function init() {
    renderTfs(); renderTools(); renderFavs(); syncReplayUi();
    try {
      // field names differ between Deriv API versions (underlying_symbol / pip_size vs symbol / pip)
      var nice = function (x) { x = String(x || '').replace(/_/g, ' '); return x.charAt(0).toUpperCase() + x.slice(1); };
      var MKT = { synthetic_index: 'Derived', forex: 'Forex', indices: 'Stock indices', cryptocurrency: 'Crypto', commodities: 'Commodities' };
      var list = (await api.symbols()).map(function (s) {
        var m = s.market_display_name || MKT[s.market] || nice(s.market);
        return { symbol: s.underlying_symbol || s.symbol, name: s.underlying_symbol_name || s.display_name || s.symbol,
                 pip: +(s.pip_size || s.pip) || 0.01, group: m + ' · ' + (s.submarket_display_name || nice(s.submarket)), derived: m === 'Derived' };
      }).filter(function (s) { return s.symbol; });
      var groups = {};
      list.forEach(function (s) { S.symbols[s.symbol] = s; (groups[s.group] = groups[s.group] || []).push(s); });
      var names = Object.keys(groups).sort(function (a, b) { return groups[b][0].derived - groups[a][0].derived || a.localeCompare(b); });
      $('sym').innerHTML = names.map(function (g) {
        return '<optgroup label="' + esc(g) + '">' + groups[g].sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); })
          .map(function (s) { return '<option value="' + esc(s.symbol) + '">' + esc(s.name) + '</option>'; }).join('') + '</optgroup>';
      }).join('');
      if (!S.symbols[S.sym]) S.sym = S.symbols.R_25 ? 'R_25' : list[0].symbol;
    } catch (err) {
      toast('Symbol list failed: ' + err.message, true);
      $('sym').innerHTML = '<option value="' + esc(S.sym) + '">' + esc(S.sym) + '</option>';
    }
    loadSymbol(S.sym);
  }
  init();
  window.MSNRChart = { S: S, chart: chart, series: series, draw: draw };  // for debugging
})();
