/* Drawing tools with per-drawing settings and per-tool default templates.
 * A drawing = {id, type, pts: [{t, p}, ...], props: {...}, hidden, locked}; t = seconds, p = price, so drawings
 * stay put across timeframes. Saved per symbol in localStorage (ES module, ported from the first app). Rendered by the chart's overlay primitive.
 * The chart supplies `m`: tToX, xToT, tToL, pToY, yToP, barAtX, bars(), fmt, tf(), redraw(), askText(), host.
 */
  var FONT = '-apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  var DASH = { solid: [], dashed: [6, 4], dotted: [2, 3] };
  function lv(v, c, on) { return { v: v, c: c, on: on !== false }; }
  var FIB = [lv(0, '#787b86'), lv(0.236, '#f23645'), lv(0.382, '#ff9800'), lv(0.5, '#4caf50'), lv(0.618, '#089981'),
             lv(0.786, '#00bcd4'), lv(1, '#787b86'), lv(1.618, '#2962ff'), lv(2.618, '#f23645'), lv(3.618, '#9c27b0'), lv(4.236, '#e91e63')];
  var FIBEXT = [lv(0, '#787b86'), lv(0.236, '#f23645'), lv(0.382, '#ff9800'), lv(0.5, '#4caf50'), lv(0.618, '#089981'),
                lv(0.786, '#00bcd4'), lv(1, '#787b86'), lv(1.272, '#2962ff', false), lv(1.618, '#2962ff'), lv(2, '#9c27b0', false), lv(2.618, '#f23645')];
  var FIBOTE = [lv(0, '#787b86'), lv(0.5, '#4caf50'), lv(0.618, '#089981'), lv(0.706, '#f0b90b'), lv(0.79, '#ff9800'), lv(1, '#787b86')];
  function line(o) { return Object.assign({ color: '#2962ff', width: 2, style: 'solid' }, o); }
  function pos(o) { return Object.assign({ rr: 3, account: 1000, riskPct: 1, tpColor: '#089981', slColor: '#f23645', showResult: true }, o); }

  // pts: number of anchor points (-1 = freehand)
  var TOOLS = {
    trend:    { name: 'Trend line', pts: 2, props: line({ extendLeft: false, extendRight: false, text: '' }) },
    ray:      { name: 'Ray', pts: 2, props: line({ extendLeft: false, extendRight: true, text: '' }) },
    extended: { name: 'Extended line', pts: 2, props: line({ extendLeft: true, extendRight: true, text: '' }) },
    arrow:    { name: 'Arrow', pts: 2, props: line({ text: '' }) },
    hline:    { name: 'Horizontal line', pts: 1, props: line({ color: '#f0b90b', width: 1, showPrice: true, text: '' }) },
    hray:     { name: 'Horizontal ray', pts: 1, props: line({ color: '#f0b90b', width: 1, showPrice: true, text: '' }) },
    vline:    { name: 'Vertical line', pts: 1, props: line({ color: '#787b86', width: 1 }) },
    cross:    { name: 'Cross line', pts: 1, props: line({ color: '#787b86', width: 1 }) },
    channel:  { name: 'Parallel channel', pts: 3, props: line({ fillColor: '#2962ff', fillOpacity: 0.1, middle: true, extendLeft: false, extendRight: false }) },
    fib:      { name: 'Fib retracement', pts: 2, props: { width: 1, style: 'solid', levels: FIB, extendLeft: false, extendRight: false, reverse: false,
                showLevels: true, showPrices: true, fill: true, fillOpacity: 0.08, trendLine: true } },
    fibote:   { name: 'Fib OTE (0.618 / 0.706 / 0.79)', pts: 2, props: { width: 1, style: 'solid', levels: FIBOTE, extendLeft: false, extendRight: true, reverse: false,
                showLevels: true, showPrices: true, fill: true, fillOpacity: 0.08, trendLine: true } },
    pitchfork: { name: 'Pitchfork', pts: 3, props: line({ color: '#ff9800', width: 1, fillColor: '#ff9800', fillOpacity: 0.08 }) },
    fibext:   { name: 'Trend-based fib extension', pts: 3, props: { width: 1, style: 'solid', levels: FIBEXT, extendLeft: false, extendRight: false,
                showLevels: true, showPrices: true, fill: true, fillOpacity: 0.08, trendLine: true } },
    rect:     { name: 'Rectangle', pts: 2, props: line({ color: '#9c27b0', width: 1, fillColor: '#9c27b0', fillOpacity: 0.15, extendRight: false, text: '' }) },
    ellipse:  { name: 'Ellipse', pts: 2, props: line({ color: '#ff9800', width: 1, fillColor: '#ff9800', fillOpacity: 0.12 }) },
    brush:    { name: 'Brush', pts: -1, props: line({ color: '#f23645', width: 2 }) },
    long:     { name: 'Long position', pts: 2, props: pos({}) },
    short:    { name: 'Short position', pts: 2, props: pos({}) },
    measure:  { name: 'Price & date range', pts: 2, props: { upColor: '#2962ff', downColor: '#f23645', fillOpacity: 0.15 } },
    text:     { name: 'Text', pts: 1, props: { text: '', color: '#e0e3eb', fontSize: 14, bold: false, bg: false, bgColor: '#2962ff' } }
  };
  var GROUPS = [
    { id: 'lines', name: 'Lines', tools: ['trend', 'ray', 'extended', 'arrow', 'hline', 'hray', 'vline', 'cross', 'channel', 'pitchfork'] },
    { id: 'fib', name: 'Fibonacci', tools: ['fib', 'fibote', 'fibext'] },
    { id: 'shapes', name: 'Shapes', tools: ['rect', 'ellipse', 'brush'] },
    { id: 'measure', name: 'Positions & measure', tools: ['long', 'short', 'measure'] },
    { id: 'text', name: 'Text', tools: ['text'] }
  ];
  // settings dialog fields, shown when the drawing's props have that key
  var FIELDS = [
    ['color', 'Line color', 'color'], ['width', 'Line width', 'width'], ['style', 'Line style', 'style'],
    ['extendLeft', 'Extend left', 'bool'], ['extendRight', 'Extend right', 'bool'],
    ['fillColor', 'Background color', 'color'], ['fillOpacity', 'Background opacity', 'opacity'], ['fill', 'Background', 'bool'],
    ['middle', 'Middle line', 'bool'], ['showPrice', 'Price label', 'bool'], ['trendLine', 'Trend line', 'bool'],
    ['reverse', 'Reverse', 'bool'], ['showLevels', 'Level labels', 'bool'], ['showPrices', 'Prices', 'bool'],
    ['rr', 'Target (R multiple)', 'number'], ['account', 'Account size', 'number'], ['riskPct', 'Risk per trade %', 'number'],
    ['tpColor', 'Target color', 'color'], ['slColor', 'Stop color', 'color'], ['showResult', 'Show TP / SL hit', 'bool'],
    ['upColor', 'Up color', 'color'], ['downColor', 'Down color', 'color'],
    ['text', 'Text', 'text'], ['fontSize', 'Font size', 'number'], ['bold', 'Bold', 'bool'], ['bg', 'Text background', 'bool'],
    ['bgColor', 'Text background color', 'color'], ['levels', 'Levels', 'levels']
  ];

  function rgba(hex, a) {
    var n = parseInt(String(hex || '#888888').slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function distSeg(px, py, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, t = L ? ((px - a.x) * dx + (py - a.y) * dy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    var x = a.x + t * dx - px, y = a.y + t * dy - py;
    return Math.sqrt(x * x + y * y);
  }
  function extend(A, B, left, right) {           // stretch segment A-B far along its direction (canvas clips)
    var dx = B.x - A.x, dy = B.y - A.y, L = Math.sqrt(dx * dx + dy * dy);
    if (!L) return [A, B];
    var ux = dx / L * 1e5, uy = dy / L * 1e5;
    return [left ? { x: A.x - ux, y: A.y - uy } : A, right ? { x: B.x + ux, y: B.y + uy } : B];
  }
  function label(ctx, text, x, y, color, align, bg, size, bold) {
    ctx.font = (bold ? 'bold ' : '') + (size || 11) + 'px ' + FONT; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    if (bg) {
      var w = ctx.measureText(text).width + 10, h = (size || 11) + 7;
      var x0 = align === 'right' ? x - w + 5 : (align === 'center' ? x - w / 2 : x - 5);
      ctx.fillStyle = bg; ctx.fillRect(x0, y - h / 2, w, h);
    }
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }
  function stroke(ctx, pts, color, width, style) {
    ctx.strokeStyle = color; ctx.lineWidth = width || 1; ctx.setLineDash(DASH[style] || []);
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke(); ctx.setLineDash([]);
  }
  function isFib(d) { return d.type === 'fib' || d.type === 'fibote' || d.type === 'fibext'; }
  // pitchfork: median from the pivot through the middle of B-C, tines through B and C parallel to it
  function forkLines(X) {
    var A = X[0], B = X[1], C = X[2], M = { x: (B.x + C.x) / 2, y: (B.y + C.y) / 2 }, dx = M.x - A.x, dy = M.y - A.y;
    return [extend(A, M, false, true), extend(B, { x: B.x + dx, y: B.y + dy }, false, true), extend(C, { x: C.x + dx, y: C.y + dy }, false, true)];
  }
  function isPos(d) { return d.type === 'long' || d.type === 'short'; }
  // position: pts[0] = entry (its time = left edge), pts[1].p sets the risk distance, pts[1].t = right edge
  function posLevels(d) {
    var e = d.pts[0].p, risk = Math.abs(e - d.pts[1].p) || 1e-9, s = d.type === 'long' ? 1 : -1;
    var rr = Math.min(50, Math.max(0.1, +d.props.rr || 3));
    return { entry: e, sl: e - s * risk, tp: e + s * rr * risk, risk: risk, s: s, rr: rr };
  }
  function toolDefaults(type) {
    var base = clone(TOOLS[type].props);
    try { var saved = JSON.parse(localStorage.getItem('deriv-chartview:tooldef:' + type)); if (saved) Object.assign(base, saved); } catch (e) {}
    return base;
  }

  function Drawings(m) {
    this.m = m; this.items = []; this.sel = null; this.tool = 'cursor'; this.mk = null; this.drag = null;
    this.sym = null; this.magnet = false; this.hideAll = false; this.lockAll = false; this.stay = false;
    this.undoStack = []; this.redoStack = [];
    this.onTool = function () {}; this.onChange = function () {}; this.onSelect = function () {};
  }
  var P = Drawings.prototype;

  // ---------------------------------------------------------------- state / persistence
  P.migrate = function (d) {                  // drawings saved by the first version used a / b and flat fields
    if (!d || !TOOLS[d.type]) return null;
    if (!d.pts) { d.pts = [d.a]; if (d.b) d.pts.push(d.b); }
    var ok = Array.isArray(d.pts) && d.pts.length && d.pts.every(function (q) { return q && isFinite(q.t) && isFinite(q.p); });
    if (!ok || (TOOLS[d.type].pts > 0 && d.pts.length < TOOLS[d.type].pts)) return null;   // drop malformed items
    if (!d.id) d.id = this.newId();
    var props = Object.assign(clone(TOOLS[d.type].props), d.props || {});
    if (d.rr && !(d.props && d.props.rr)) props.rr = d.rr;
    if (d.text && !(d.props && d.props.text)) props.text = d.text;
    return { id: d.id, type: d.type, pts: d.pts, props: props, hidden: !!d.hidden, locked: !!d.locked };
  };
  P.load = function (sym) {
    this.sym = sym; this.sel = null; this.mk = null; this.drag = null; this.undoStack = []; this.redoStack = [];
    var raw = [];
    try { raw = JSON.parse(localStorage.getItem('deriv-chartview:draw:' + sym)) || []; } catch (e) {}
    this.items = raw.map(this.migrate, this).filter(Boolean);
    this.changed(false);
  };
  P.save = function () { try { localStorage.setItem('deriv-chartview:draw:' + this.sym, JSON.stringify(this.items)); } catch (e) {} };
  P.changed = function (persist) { if (persist !== false) this.save(); this.onChange(); this.onSelect(this.sel); this.m.redraw(); };
  P.snap = function () {
    this.undoStack.push(JSON.stringify(this.items));
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack = [];
  };
  P.restore = function (from, to) {
    if (this.mk || this.drag) { this.drag = null; this.setTool(this.tool); return; }   // first undo cancels the drawing in progress
    if (!from.length) return;
    to.push(JSON.stringify(this.items));
    var selId = this.sel && this.sel.id;
    this.items = JSON.parse(from.pop());
    this.sel = this.items.filter(function (d) { return d.id === selId; })[0] || null;
    this.changed();
  };
  P.undo = function () { this.restore(this.undoStack, this.redoStack); };
  P.redo = function () { this.restore(this.redoStack, this.undoStack); };
  P.setTool = function (t) {
    if (this.mk) {
      var i = this.items.indexOf(this.mk);
      if (i >= 0) this.items.splice(i, 1);
      if (this.sel === this.mk) this.sel = null;
      this.mk = null;
    }
    if (t !== 'cursor' && this.hideAll) this.hideAll = false;     // a new drawing must be visible
    this.tool = t; this.onTool(t); this.m.redraw();
  };
  P.busy = function () { return !!(this.mk || this.drag); };
  P.select = function (d) { this.sel = d; this.onSelect(d); this.m.redraw(); };
  P.remove = function (d) {
    var i = this.items.indexOf(d);
    if (i < 0) return;
    this.snap(); this.items.splice(i, 1);
    if (this.sel === d) this.sel = null;
    this.changed();
  };
  P.clear = function () { if (!this.items.length) return; this.snap(); this.items = []; this.sel = null; this.changed(); };
  P.duplicate = function (d) {
    this.snap();
    var c = clone(d), tf = this.m.tf();
    c.id = this.newId(); c.locked = false;
    c.pts.forEach(function (p) { p.t += 3 * tf; });
    this.items.push(c); this.sel = c; this.changed();
  };
  P.update = function (d, fn) { this.snap(); fn(d); this.changed(); };
  P.newId = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  P.visible = function () { var self = this; return this.hideAll ? [] : this.items.filter(function (d) { return !d.hidden || d === self.mk; }); };

  // ---------------------------------------------------------------- coordinates
  P.pt = function (x, y) {
    var t = this.m.xToT(x), p = this.m.yToP(y);
    if (t == null || p == null) return null;
    if (this.magnet) {                         // snap to the nearest O/H/L/C of the candle under the cursor
      var b = this.m.barAtX(x), self = this;
      if (b) {
        var best = null, bd = 1e9;
        [b.o, b.h, b.l, b.c].forEach(function (v) { var yy = self.m.pToY(v); if (yy != null && Math.abs(yy - y) < bd) { bd = Math.abs(yy - y); best = v; } });
        if (bd < 40) { p = best; t = b.t; }
      }
    }
    return { t: t, p: p };
  };
  P.xy = function (pt) {
    var x = this.m.tToX(pt.t), y = this.m.pToY(pt.p);
    return (x == null || y == null) ? null : { x: x, y: y };
  };

  // ---------------------------------------------------------------- geometry per type
  P.handles = function (d) {
    var self = this, X = d.pts.map(function (p) { return self.xy(p); });
    if (X.some(function (p) { return !p; }) || d.type === 'brush') return [];
    if (isPos(d)) {
      var L = posLevels(d);
      return [{ k: 0, x: X[0].x, y: X[0].y }, { k: 'sl', x: X[0].x, y: this.m.pToY(L.sl) },
              { k: 'tp', x: X[0].x, y: this.m.pToY(L.tp) }, { k: 'r', x: X[1].x, y: X[0].y }];
    }
    if (d.type === 'channel' && X.length === 3) {
      var off = this.chanOff(X), mx = (X[0].x + X[1].x) / 2, my = (X[0].y + X[1].y) / 2;
      return [{ k: 0, x: X[0].x, y: X[0].y }, { k: 1, x: X[1].x, y: X[1].y }, { k: 2, x: mx, y: my + off }];
    }
    var H = X.map(function (p, k) { return { k: k, x: p.x, y: p.y }; });
    if (d.type === 'rect' && X.length === 2) H.push({ k: 'c1', x: X[0].x, y: X[1].y }, { k: 'c2', x: X[1].x, y: X[0].y });
    return H;
  };
  P.chanOff = function (X) {                    // vertical pixel offset of the channel's parallel line
    var A = X[0], B = X[1], C = X[2], yOnLine = A.x === B.x ? A.y : A.y + (C.x - A.x) * (B.y - A.y) / (B.x - A.x);
    return C.y - yOnLine;
  };
  P.handleAt = function (d, x, y) {
    var H = this.handles(d);
    for (var i = 0; i < H.length; i++) if (H[i].y != null && Math.abs(H[i].x - x) <= 6 && Math.abs(H[i].y - y) <= 6) return H[i].k;
    return null;
  };
  P.fibPrices = function (d) {                  // [{v, c, price}] for enabled levels
    var p = d.pts, ext = d.type === 'fibext' && p.length === 3, rev = !!d.props.reverse;
    return (d.props.levels || []).filter(function (L) { return L.on; }).map(function (L) {
      var price = ext ? p[2].p + L.v * (p[1].p - p[0].p)
        : (rev ? p[0].p + L.v * (p[1].p - p[0].p) : p[1].p + L.v * (p[0].p - p[1].p));   // default: 1 at the first point
      return { v: L.v, c: L.c, price: price };
    }).sort(function (a, b) { return a.v - b.v; });
  };
  P.fibSpan = function (d, X, w) {
    var x1, x2;
    if (d.type === 'fibext' && X.length === 3) { x1 = X[2].x; x2 = X[2].x + Math.max(40, Math.abs(X[1].x - X[0].x)); }
    else { x1 = Math.min(X[0].x, X[1].x); x2 = Math.max(X[0].x, X[1].x, x1 + 40); }
    if (d.props.extendLeft) x1 = 0;
    if (d.props.extendRight) x2 = w;
    return [x1, x2];
  };

  P.hit = function (d, x, y, w) {
    var self = this, X = d.pts.map(function (p) { return self.xy(p); }), tol = 6, A = X[0], p = d.props;
    if (!A || X.some(function (q) { return !q; })) return false;
    switch (d.type) {
      case 'hline': return Math.abs(y - A.y) <= tol;
      case 'hray': return x >= A.x - tol && Math.abs(y - A.y) <= tol;
      case 'vline': return Math.abs(x - A.x) <= tol;
      case 'cross': return Math.abs(x - A.x) <= tol || Math.abs(y - A.y) <= tol;
      case 'text':
        var tw = String(p.text || '').length * (p.fontSize || 14) * 0.58 + 12, th = (p.fontSize || 14) + 8;
        return x >= A.x - 6 && x <= A.x + tw && y >= A.y - th && y <= A.y + 4;
      case 'brush':
        for (var i = 1; i < X.length; i++) if (distSeg(x, y, X[i - 1], X[i]) <= tol) return true;
        return false;
    }
    if (X.length < 2) return false;
    var B = X[1];
    if (d.type === 'trend' || d.type === 'ray' || d.type === 'extended' || d.type === 'arrow') {
      var E = extend(A, B, p.extendLeft, p.extendRight);
      return distSeg(x, y, E[0], E[1]) <= tol;
    }
    if (d.type === 'pitchfork') {
      if (X.length < 3) return distSeg(x, y, A, B) <= tol;
      return distSeg(x, y, X[1], X[2]) <= tol || forkLines(X).some(function (L) { return distSeg(x, y, L[0], L[1]) <= tol; });
    }
    if (d.type === 'channel') {
      if (X.length < 3) return distSeg(x, y, A, B) <= tol;
      var off = this.chanOff(X), E1 = extend(A, B, p.extendLeft, p.extendRight);
      var E2 = [{ x: E1[0].x, y: E1[0].y + off }, { x: E1[1].x, y: E1[1].y + off }];
      if (distSeg(x, y, E1[0], E1[1]) <= tol || distSeg(x, y, E2[0], E2[1]) <= tol) return true;
      var xs = Math.min(A.x, B.x), xe = Math.max(A.x, B.x);
      if (x < xs || x > xe) return false;
      var yl = A.x === B.x ? A.y : A.y + (x - A.x) * (B.y - A.y) / (B.x - A.x);
      return (y - yl) * (y - yl - off) <= 0;
    }
    var x1 = Math.min(A.x, B.x), x2 = Math.max(A.x, B.x);
    if (d.type === 'rect' || d.type === 'measure') {
      if (p.extendRight) x2 = w;
      return x >= x1 - tol && x <= Math.max(x2, x1 + 4) + tol && y >= Math.min(A.y, B.y) - tol && y <= Math.max(A.y, B.y) + tol;
    }
    if (d.type === 'ellipse') {
      var rx = Math.max(3, (x2 - x1) / 2), ry = Math.max(3, Math.abs(B.y - A.y) / 2), cx = (x1 + x2) / 2, cy = (A.y + B.y) / 2;
      var q = (x - cx) * (x - cx) / (rx * rx) + (y - cy) * (y - cy) / (ry * ry);
      return q <= 1.15;
    }
    if (isFib(d)) {
      var sp = this.fibSpan(d, X, w);
      if (x >= sp[0] - tol && x <= sp[1] + tol) {
        var L = this.fibPrices(d);
        for (var k = 0; k < L.length; k++) { var yy = this.m.pToY(L[k].price); if (yy != null && Math.abs(yy - y) <= tol) return true; }
      }
      for (var j = 1; j < X.length; j++) if (distSeg(x, y, X[j - 1], X[j]) <= tol) return true;
      return false;
    }
    if (isPos(d)) {
      var PL = posLevels(d), ys = this.m.pToY(PL.sl), yt = this.m.pToY(PL.tp);
      return x >= x1 && x <= Math.max(x2, x1 + 12) && y >= Math.min(ys, yt) && y <= Math.max(ys, yt);
    }
    return false;
  };

  // ---------------------------------------------------------------- pointer handling (chart pixels)
  P.need = function (d) { return TOOLS[d.type].pts; };
  P.down = function (x, y, w) {
    var pt = this.pt(x, y);
    if (!pt) return false;
    if (this.mk) {
      var d0 = this.mk;
      if (d0.type === 'brush') return true;
      d0.pts[d0.pts.length - 1] = pt;
      if (d0.pts.length < this.need(d0)) d0.pts.push(clone(pt)); else this.finish();
      this.m.redraw();
      return true;
    }
    if (this.tool !== 'cursor') return this.start(pt, x, y);
    var list = this.visible();
    for (var i = list.length - 1; i >= 0; i--) {
      var it = list[i], hk = this.handleAt(it, x, y);
      if (hk != null || this.hit(it, x, y, w)) {
        this.select(it);
        if (!it.locked && !this.lockAll) this.drag = { d: it, k: hk == null ? 'body' : hk, start: pt, orig: clone(it), moved: false };
        return true;
      }
    }
    if (this.sel) this.select(null);
    return false;
  };
  P.start = function (pt, x, y) {
    var type = this.tool, d = { id: this.newId(), type: type, pts: [pt], props: toolDefaults(type), hidden: false, locked: false };
    var self = this;
    if (type === 'text') {
      this.m.askText('', x, y, function (s) {
        if (!s) return;
        self.snap(); d.props.text = s; self.items.push(d); self.sel = d; self.changed();
      });
      if (!this.stay) this.setTool('cursor');
      return true;
    }
    if (this.need(d) === 1) {
      this.snap(); this.items.push(d); this.sel = d; this.changed();
      if (!this.stay) this.setTool('cursor');
      return true;
    }
    if (this.need(d) > 1) d.pts.push(clone(pt));
    this.items.push(d); this.mk = d; this.mkDown = { x: x, y: y }; this.sel = d;
    this.m.redraw();
    return true;
  };
  P.move = function (x, y) {
    var self = this, hov = null;           // position labels show only on hover / selection
    if (!this.mk && !this.drag) this.visible().forEach(function (d) { if (isPos(d) && self.hit(d, x, y)) hov = d; });
    if (hov !== this.hover) { this.hover = hov; this.m.redraw(); }
    if (!this.mk && !this.drag) return;
    var pt = this.pt(x, y);
    if (!pt) return;
    if (this.mk) {
      var d0 = this.mk;
      if (d0.type === 'brush') {
        var last = this.xy(d0.pts[d0.pts.length - 1]);
        if (!last || Math.abs(last.x - x) + Math.abs(last.y - y) > 3) d0.pts.push(pt);
      } else d0.pts[d0.pts.length - 1] = pt;
      this.m.redraw();
      return;
    }
    var g = this.drag, d = g.d, o = g.orig, dt = pt.t - g.start.t, dp = pt.p - g.start.p;
    if (!g.moved) { this.undoStack.push(JSON.stringify(this.items.map(function (it) { return it === d ? o : it; }))); this.redoStack = []; }
    g.moved = true;
    if (g.k === 'body') d.pts = o.pts.map(function (q) { return { t: q.t + dt, p: q.p + dp }; });
    else if (isPos(d) && g.k === 0) d.pts = [pt, { t: o.pts[1].t + (pt.t - o.pts[0].t), p: o.pts[1].p + (pt.p - o.pts[0].p) }];
    else if (typeof g.k === 'number') d.pts[g.k] = pt;
    else if (g.k === 'c1') { d.pts[0] = { t: pt.t, p: o.pts[0].p }; d.pts[1] = { t: o.pts[1].t, p: pt.p }; }
    else if (g.k === 'c2') { d.pts[1] = { t: pt.t, p: o.pts[1].p }; d.pts[0] = { t: o.pts[0].t, p: pt.p }; }
    else if (g.k === 'sl') d.pts[1] = { t: o.pts[1].t, p: pt.p };
    else if (g.k === 'tp') {
      var risk = Math.abs(o.pts[0].p - o.pts[1].p) || 1e-9;
      d.props.rr = Math.max(0.1, Math.round(Math.abs(pt.p - o.pts[0].p) / risk * 100) / 100);
    } else if (g.k === 'r') d.pts[1] = { t: pt.t, p: o.pts[1].p };
    this.m.redraw();
  };
  P.up = function (x, y) {
    if (this.mk) {
      var d0 = this.mk;
      if (d0.type === 'brush') { if (d0.pts.length > 1) this.finish(); else this.setTool(this.tool); return; }
      var dx = x - this.mkDown.x, dy = y - this.mkDown.y;
      if (d0.pts.length === 2 && dx * dx + dy * dy > 64) {   // press-drag-release sets the 2nd point
        var pt = this.pt(x, y);
        if (pt) d0.pts[1] = pt;
        if (this.need(d0) === 2) this.finish(); else d0.pts.push(clone(d0.pts[1]));
        this.mkDown = { x: -1e6, y: -1e6 };
      }
      return;
    }
    if (this.drag) { var moved = this.drag.moved; this.drag = null; if (moved) this.changed(); }
  };
  P.finish = function () {
    var d = this.mk;
    this.mk = null;
    if (isPos(d)) {
      var A = this.xy(d.pts[0]), B = this.xy(d.pts[1]);
      if (!A || !B || Math.abs(B.x - A.x) < 12) d.pts[1].t = d.pts[0].t + 20 * this.m.tf();
      if (d.pts[1].t < d.pts[0].t) { var t = d.pts[0].t; d.pts[0].t = d.pts[1].t; d.pts[1].t = t; }
      if (Math.abs(d.pts[0].p - d.pts[1].p) < Math.abs(d.pts[0].p) * 1e-5) d.pts[1].p = d.pts[0].p * (d.type === 'long' ? 0.998 : 1.002);
    }
    var copy = this.items.filter(function (it) { return it !== d; });
    this.undoStack.push(JSON.stringify(copy)); this.redoStack = [];
    this.sel = d;
    this.changed();
    if (!this.stay) this.setTool('cursor');
  };
  P.key = function (e) {
    var k = e.key;
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) { if (e.shiftKey) this.redo(); else this.undo(); return true; }
    if ((e.ctrlKey || e.metaKey) && (k === 'y' || k === 'Y')) { this.redo(); return true; }
    if ((e.ctrlKey || e.metaKey) && (k === 'c' || k === 'C') && this.sel) { this.clip = clone(this.sel); return true; }
    if ((e.ctrlKey || e.metaKey) && (k === 'v' || k === 'V') && this.clip) { this.duplicate(this.clip); this.clip = clone(this.sel); return true; }
    if ((e.ctrlKey || e.metaKey) && (k === 'd' || k === 'D') && this.sel) { this.duplicate(this.sel); return true; }
    if (k === 'Escape') {
      if (this.mk || this.tool !== 'cursor') { this.setTool('cursor'); return true; }
      if (this.sel) { this.select(null); return true; }
      return false;
    }
    if ((k === 'Delete' || k === 'Backspace') && this.sel) { this.remove(this.sel); return true; }
    return false;
  };
  P.dbl = function (x, y, w) {
    var list = this.visible();
    for (var i = list.length - 1; i >= 0; i--) if (this.hit(list[i], x, y, w)) { this.select(list[i]); this.openSettings(list[i]); return true; }
    return false;
  };
  P.cursor = function (x, y, w) {
    if (this.tool !== 'cursor' || this.mk) return 'crosshair';
    if (this.drag) return 'grabbing';
    var list = this.visible();
    for (var i = list.length - 1; i >= 0; i--) {
      if (this.handleAt(list[i], x, y) != null) return 'pointer';
      if (this.hit(list[i], x, y, w)) return list[i].locked || this.lockAll ? 'default' : 'move';
    }
    return '';
  };

  // ---------------------------------------------------------------- rendering
  P.render = function (ctx, w, h) {
    var list = this.visible();
    for (var i = 0; i < list.length; i++) {
      ctx.save();
      try { this.draw1(ctx, list[i], w, h); } catch (e) { /* anchor off the loaded data */ }
      ctx.restore();
      if (list[i] === this.sel) this.drawHandles(ctx, list[i]);
    }
  };

  P.draw1 = function (ctx, d, w, h) {
    var self = this, m = this.m, p = d.props, X = d.pts.map(function (q) { return self.xy(q); });
    if (X.some(function (q) { return !q; })) return;
    var A = X[0], B = X[1];
    switch (d.type) {
      case 'hline':
        stroke(ctx, [{ x: 0, y: A.y }, { x: w, y: A.y }], p.color, p.width, p.style);
        if (p.showPrice) label(ctx, m.fmt(d.pts[0].p), w - 5, A.y, '#fff', 'right', p.color);
        if (p.text) label(ctx, p.text, 8, A.y - 9, p.color);
        return;
      case 'hray':
        stroke(ctx, [A, { x: w, y: A.y }], p.color, p.width, p.style);
        if (p.showPrice) label(ctx, m.fmt(d.pts[0].p), w - 5, A.y, '#fff', 'right', p.color);
        if (p.text) label(ctx, p.text, A.x + 6, A.y - 9, p.color);
        return;
      case 'vline':
        stroke(ctx, [{ x: A.x, y: 0 }, { x: A.x, y: h }], p.color, p.width, p.style);
        return;
      case 'cross':
        stroke(ctx, [{ x: A.x, y: 0 }, { x: A.x, y: h }], p.color, p.width, p.style);
        stroke(ctx, [{ x: 0, y: A.y }, { x: w, y: A.y }], p.color, p.width, p.style);
        return;
      case 'text':
        p.fontSize = Math.min(72, Math.max(8, +p.fontSize || 14));
        ctx.font = (p.bold ? 'bold ' : '') + p.fontSize + 'px ' + FONT;
        ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
        if (p.bg) { var tw = ctx.measureText(p.text || '').width; ctx.fillStyle = p.bgColor; ctx.fillRect(A.x - 5, A.y - (p.fontSize || 14) - 6, tw + 10, (p.fontSize || 14) + 8); }
        ctx.fillStyle = p.color; ctx.fillText(p.text || '', A.x, A.y);
        return;
      case 'brush':
        if (X.length > 1) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; stroke(ctx, X, p.color, p.width, p.style); }
        return;
    }
    if (!B) return;
    if (d.type === 'trend' || d.type === 'ray' || d.type === 'extended' || d.type === 'arrow') {
      stroke(ctx, extend(A, B, p.extendLeft, p.extendRight), p.color, p.width, p.style);
      if (d.type === 'arrow') {
        var an = Math.atan2(B.y - A.y, B.x - A.x), hl = 8 + 2 * p.width;
        stroke(ctx, [{ x: B.x - hl * Math.cos(an - 0.45), y: B.y - hl * Math.sin(an - 0.45) }, B,
                     { x: B.x - hl * Math.cos(an + 0.45), y: B.y - hl * Math.sin(an + 0.45) }], p.color, p.width, 'solid');
      }
      if (p.text) label(ctx, p.text, (A.x + B.x) / 2, (A.y + B.y) / 2 - 10, p.color, 'center');
      return;
    }
    if (d.type === 'pitchfork') {
      if (X.length < 3) { stroke(ctx, [A, B], p.color, p.width, p.style); return; }
      var F = forkLines(X);
      ctx.fillStyle = rgba(p.fillColor, p.fillOpacity);
      ctx.beginPath(); ctx.moveTo(F[1][0].x, F[1][0].y); ctx.lineTo(F[1][1].x, F[1][1].y); ctx.lineTo(F[2][1].x, F[2][1].y); ctx.lineTo(F[2][0].x, F[2][0].y); ctx.closePath(); ctx.fill();
      F.forEach(function (L) { stroke(ctx, L, p.color, p.width, p.style); });
      stroke(ctx, [X[1], X[2]], p.color, p.width, 'dashed');
      return;
    }
    if (d.type === 'channel') {
      var E1 = extend(A, B, p.extendLeft, p.extendRight);
      stroke(ctx, E1, p.color, p.width, p.style);
      if (X.length < 3) return;
      var off = this.chanOff(X), E2 = [{ x: E1[0].x, y: E1[0].y + off }, { x: E1[1].x, y: E1[1].y + off }];
      ctx.fillStyle = rgba(p.fillColor, p.fillOpacity);
      ctx.beginPath(); ctx.moveTo(E1[0].x, E1[0].y); ctx.lineTo(E1[1].x, E1[1].y); ctx.lineTo(E2[1].x, E2[1].y); ctx.lineTo(E2[0].x, E2[0].y); ctx.closePath(); ctx.fill();
      stroke(ctx, E2, p.color, p.width, p.style);
      if (p.middle) stroke(ctx, [{ x: E1[0].x, y: E1[0].y + off / 2 }, { x: E1[1].x, y: E1[1].y + off / 2 }], p.color, 1, 'dashed');
      return;
    }
    var x1 = Math.min(A.x, B.x), x2 = Math.max(A.x, B.x), y1 = Math.min(A.y, B.y), y2 = Math.max(A.y, B.y);
    if (d.type === 'rect') {
      if (p.extendRight) x2 = w;
      ctx.fillStyle = rgba(p.fillColor, p.fillOpacity); ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
      ctx.setLineDash(DASH[p.style] || []); ctx.strokeStyle = p.color; ctx.lineWidth = p.width; ctx.strokeRect(x1, y1, x2 - x1, y2 - y1); ctx.setLineDash([]);
      if (p.text) label(ctx, p.text, (x1 + x2) / 2, (y1 + y2) / 2, p.color, 'center');
      return;
    }
    if (d.type === 'ellipse') {
      ctx.beginPath(); ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.max(1, (x2 - x1) / 2), Math.max(1, (y2 - y1) / 2), 0, 0, Math.PI * 2);
      ctx.fillStyle = rgba(p.fillColor, p.fillOpacity); ctx.fill();
      ctx.setLineDash(DASH[p.style] || []); ctx.strokeStyle = p.color; ctx.lineWidth = p.width; ctx.stroke(); ctx.setLineDash([]);
      return;
    }
    if (isFib(d)) { this.drawFib(ctx, d, X, w); return; }
    if (d.type === 'measure') { this.drawMeasure(ctx, d, A, B); return; }
    if (isPos(d)) this.drawPosition(ctx, d, A, B);
  };

  P.drawFib = function (ctx, d, X, w) {
    var m = this.m, p = d.props, sp = this.fibSpan(d, X, w), L = this.fibPrices(d), x1 = sp[0], x2 = sp[1];
    if (p.fill) for (var i = 1; i < L.length; i++) {
      var ya = m.pToY(L[i - 1].price), yb = m.pToY(L[i].price);
      ctx.fillStyle = rgba(L[i].c, p.fillOpacity); ctx.fillRect(x1, Math.min(ya, yb), x2 - x1, Math.abs(yb - ya));
    }
    L.forEach(function (lev) {
      var y = m.pToY(lev.price);
      stroke(ctx, [{ x: x1, y: y }, { x: x2, y: y }], lev.c, p.width, p.style);
      var txt = (p.showLevels ? String(lev.v) : '') + (p.showPrices ? (p.showLevels ? ' (' + m.fmt(lev.price) + ')' : m.fmt(lev.price)) : '');
      if (txt) label(ctx, txt, Math.max(x1, 0) + 4, y - 7, lev.c);
    });
    if (p.trendLine) stroke(ctx, X, '#787b86', 1, 'dashed');
  };

  P.drawMeasure = function (ctx, d, A, B) {
    var m = this.m, p = d.props, up = d.pts[1].p >= d.pts[0].p, col = up ? p.upColor : p.downColor;
    var x1 = Math.min(A.x, B.x), x2 = Math.max(A.x, B.x), y1 = Math.min(A.y, B.y), y2 = Math.max(A.y, B.y);
    ctx.fillStyle = rgba(col, p.fillOpacity); ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
    stroke(ctx, [{ x: (x1 + x2) / 2, y: A.y }, { x: (x1 + x2) / 2, y: B.y }], col, 1, 'solid');
    stroke(ctx, [{ x: A.x, y: (y1 + y2) / 2 }, { x: B.x, y: (y1 + y2) / 2 }], col, 1, 'solid');
    var dp = d.pts[1].p - d.pts[0].p, la = m.tToL(d.pts[0].t), lb = m.tToL(d.pts[1].t);
    var bars = la == null || lb == null ? 0 : Math.round(Math.abs(lb - la)), secs = Math.abs(d.pts[1].t - d.pts[0].t);
    var span = secs >= 86400 ? Math.floor(secs / 86400) + 'd ' + Math.floor(secs % 86400 / 3600) + 'h' : Math.floor(secs / 3600) + 'h ' + Math.round(secs % 3600 / 60) + 'm';
    var txt = (dp >= 0 ? '+' : '') + m.fmt(dp) + ' (' + (dp / d.pts[0].p * 100).toFixed(2) + '%)  ' + bars + ' bars, ' + span;
    label(ctx, txt, (x1 + x2) / 2, up ? y1 - 12 : y2 + 12, '#fff', 'center', col);
  };

  // replay-aware: first bar after entry that touches the stop or the target (both in one bar = stop)
  P.posResult = function (d, L) {
    var bb = this.m.bars(), b = bb.b, n = bb.n, t0 = d.pts[0].t, t1 = d.pts[1].t;
    var lo = 0, hi = n;
    while (lo < hi) { var md = (lo + hi) >> 1; if (b[md].t <= t0) lo = md + 1; else hi = md; }
    var last = null;
    for (var i = lo; i < n && b[i].t <= t1; i++) {
      var c = b[i];
      if (L.s > 0 ? c.l <= L.sl : c.h >= L.sl) return { res: 'SL', t: c.t };
      if (L.s > 0 ? c.h >= L.tp : c.l <= L.tp) return { res: 'TP', t: c.t };
      last = c;
    }
    return { res: null, r: last ? L.s * (last.c - L.entry) / L.risk : null };
  };

  P.drawPosition = function (ctx, d, A, B) {
    var m = this.m, p = d.props, L = posLevels(d), x1 = Math.min(A.x, B.x), x2 = Math.max(A.x, B.x, x1 + 12), wd = x2 - x1;
    var yE = A.y, yS = m.pToY(L.sl), yT = m.pToY(L.tp);
    ctx.fillStyle = rgba(p.tpColor, 0.2); ctx.fillRect(x1, Math.min(yE, yT), wd, Math.abs(yT - yE));
    ctx.fillStyle = rgba(p.slColor, 0.2); ctx.fillRect(x1, Math.min(yE, yS), wd, Math.abs(yS - yE));
    for (var r = 1; r < L.rr; r++) { var yr = m.pToY(L.entry + L.s * r * L.risk); stroke(ctx, [{ x: x1, y: yr }, { x: x2, y: yr }], rgba(p.tpColor, 0.6), 1, 'dotted'); }
    stroke(ctx, [{ x: x1, y: yE }, { x: x2, y: yE }], '#d1d4dc', 1, 'solid');
    var res = p.showResult ? this.posResult(d, L) : { res: null };
    if (res.res) {                              // shade the part of the trade that has played out
      var xh = m.tToX(res.t);
      if (xh != null) { ctx.fillStyle = rgba(res.res === 'TP' ? p.tpColor : p.slColor, 0.25); ctx.fillRect(x1, Math.min(yE, res.res === 'TP' ? yT : yS), Math.max(2, Math.min(xh, x2) - x1), Math.abs((res.res === 'TP' ? yT : yS) - yE)); }
    }
    if (d !== this.hover && d !== this.sel && d !== this.mk) return;
    var pct = function (v) { return (v / L.entry * 100).toFixed(2) + '%'; }, off = L.s > 0 ? -11 : 11;
    var qty = (+p.account || 0) * (+p.riskPct || 0) / 100 / L.risk;
    label(ctx, 'Target ' + m.fmt(L.tp) + '  ' + m.fmt(Math.abs(L.tp - L.entry)) + ' (' + pct(Math.abs(L.tp - L.entry)) + ')  ' + L.rr + 'R',
          x1 + wd / 2, yT + off, '#fff', 'center', rgba(p.tpColor, 0.9));
    label(ctx, 'Stop ' + m.fmt(L.sl) + '  ' + m.fmt(L.risk) + ' (' + pct(L.risk) + ')', x1 + wd / 2, yS - off, '#fff', 'center', rgba(p.slColor, 0.9));
    var mid = (d.type === 'long' ? 'Long ' : 'Short ') + m.fmt(L.entry) + '  R:R 1:' + L.rr + (qty > 0 && isFinite(qty) ? '  Qty ' + (qty >= 100 ? qty.toFixed(0) : qty.toFixed(3)) : '');
    if (res.res) mid += res.res === 'TP' ? '  ✓ target hit +' + L.rr + 'R' : '  ✗ stopped -1R';
    else if (res.r != null) mid += '  open ' + (res.r >= 0 ? '+' : '') + res.r.toFixed(2) + 'R';
    label(ctx, mid, x1 + wd / 2, yE + (L.s > 0 ? 11 : -11), '#d1d4dc', 'center', 'rgba(19,23,34,0.9)');
  };

  P.drawHandles = function (ctx, d) {
    var H = this.handles(d), c = d.props.color || d.props.tpColor || d.props.upColor || '#2962ff';
    ctx.save(); ctx.lineWidth = 1.5; ctx.strokeStyle = c; ctx.fillStyle = '#131722';
    H.forEach(function (q) { if (q.y == null) return; ctx.beginPath(); ctx.arc(q.x, q.y, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
    ctx.restore();
  };

  // ---------------------------------------------------------------- settings dialog
  P.openSettings = function (d, origBefore) {     // origBefore: state to restore on Cancel (kept across Reset)
    var self = this, host = this.m.host, before = origBefore || clone(d), props = d.props, tool = TOOLS[d.type];
    var old = host.querySelector('.dlg-back');
    if (old) old.remove();
    var back = document.createElement('div');
    back.className = 'dlg-back';
    var rows = FIELDS.filter(function (f) { return f[0] in props; }).map(function (f) {
      var k = f[0], v = props[k], id = 'f_' + k, input;
      switch (f[2]) {
        case 'color': input = '<input type="color" id="' + id + '" value="' + esc(v) + '">'; break;
        case 'width': input = '<select id="' + id + '">' + [1, 2, 3, 4].map(function (n) { return '<option' + (n === v ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select>'; break;
        case 'style': input = '<select id="' + id + '">' + Object.keys(DASH).map(function (s) { return '<option' + (s === v ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>'; break;
        case 'bool': input = '<input type="checkbox" id="' + id + '"' + (v ? ' checked' : '') + '>'; break;
        case 'opacity': input = '<input type="range" id="' + id + '" min="0" max="1" step="0.01" value="' + esc(v) + '">'; break;
        case 'number': input = '<input type="number" id="' + id + '" step="any" value="' + esc(v) + '">'; break;
        case 'text': input = '<input type="text" id="' + id + '" value="' + esc(v) + '">'; break;
        case 'levels': return '<div class="lv"><div class="lvh">Levels</div><div id="lvRows"></div><button type="button" class="btn sm" id="lvAdd">+ Add level</button></div>';
      }
      return '<label class="row"><span>' + f[1] + '</span>' + input + '</label>';
    }).join('');
    back.innerHTML = '<div class="dlg"><div class="dlg-h">' + esc(tool.name) + '<button type="button" class="x" data-a="cancel">×</button></div>' +
      '<div class="dlg-b">' + rows + '</div><div class="dlg-f">' +
      '<button type="button" class="btn sm" data-a="def" title="New ' + esc(tool.name.toLowerCase()) + 's start with these settings">Save as default</button>' +
      '<button type="button" class="btn sm" data-a="reset" title="Back to the built-in settings">Reset</button><span class="grow"></span>' +
      '<button type="button" class="btn sm" data-a="cancel">Cancel</button><button type="button" class="btn sm on" data-a="ok">OK</button></div></div>';
    host.appendChild(back);

    function renderLevels() {
      var box = back.querySelector('#lvRows');
      if (!box) return;
      box.innerHTML = props.levels.map(function (L, i) {
        return '<div class="lvr" data-i="' + i + '"><input type="checkbox" data-k="on"' + (L.on ? ' checked' : '') + '>' +
          '<input type="number" step="any" data-k="v" value="' + esc(L.v) + '"><input type="color" data-k="c" value="' + esc(L.c) + '">' +
          '<button type="button" class="x" data-k="del" title="Remove level">×</button></div>';
      }).join('');
    }
    renderLevels();
    function read() {
      FIELDS.forEach(function (f) {
        var el = back.querySelector('#f_' + f[0]);
        if (!el) return;
        if (f[2] === 'bool') props[f[0]] = el.checked;
        else if (f[2] === 'width') props[f[0]] = +el.value;
        else if (f[2] === 'opacity' || f[2] === 'number') props[f[0]] = el.value === '' ? props[f[0]] : +el.value;
        else props[f[0]] = el.value;
      });
      Array.prototype.forEach.call(back.querySelectorAll('.lvr'), function (r) {
        var L = props.levels[+r.dataset.i];
        L.on = r.querySelector('[data-k=on]').checked;
        var v = parseFloat(r.querySelector('[data-k=v]').value);
        if (!isNaN(v)) L.v = v;
        L.c = r.querySelector('[data-k=c]').value;
      });
      self.m.redraw();
    }
    back.addEventListener('input', read);
    back.addEventListener('change', read);
    back.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') close(false); if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') close(true); });
    back.addEventListener('click', function (e) {
      var a = e.target.dataset.a, k = e.target.dataset.k;
      if (e.target === back) return close(false);
      if (k === 'del') { props.levels.splice(+e.target.parentNode.dataset.i, 1); renderLevels(); self.m.redraw(); return; }
      if (e.target.id === 'lvAdd') { props.levels.push(lv(1.272, '#2962ff')); renderLevels(); self.m.redraw(); return; }
      if (a === 'ok') close(true);
      else if (a === 'cancel') close(false);
      else if (a === 'def') { read(); try { localStorage.setItem('deriv-chartview:tooldef:' + d.type, JSON.stringify(props)); } catch (er) {} e.target.textContent = 'Saved ✓'; }
      else if (a === 'reset') {
        try { localStorage.removeItem('deriv-chartview:tooldef:' + d.type); } catch (er) {}
        var keep = d.type === 'text' ? props.text : null;
        d.props = props = clone(tool.props);
        if (keep != null) props.text = keep;
        back.remove(); self.m.redraw(); self.openSettings(d, before);
      }
    });
    function close(ok) {
      back.remove();
      if (ok) {
        if (JSON.stringify(before) !== JSON.stringify(d)) {
          var cur = clone(d);
          Object.assign(d, before);
          self.snap();
          Object.assign(d, cur);
        }
        self.changed();
      } else { Object.assign(d, before); self.m.redraw(); }
    }
    var first = back.querySelector('input,select');
    if (first) setTimeout(function () { first.focus(); }, 0);
  };
  export { Drawings, TOOLS, GROUPS, rgba, label, esc };
