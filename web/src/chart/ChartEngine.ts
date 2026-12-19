// The chart: Deriv data, timeframes, chart types, indicators, bar replay and drawing input, on top of
// Lightweight Charts. It is imperative (canvas + WebSocket); React components read its state through
// subscribe() and call its methods.
import {
  AreaSeries, BarSeries, BaselineSeries, CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries, LineStyle, LineType,
  createChart, createTextWatermark, type IChartApi, type IPriceLine, type ISeriesApi, type SeriesType, type Time, type UTCTimestamp,
} from 'lightweight-charts';
import { Deriv, type Status, type SymbolInfo } from '../lib/deriv.ts';
import {
  aggregate, barEnd, baseGran, countClosed, haNext, heikinAshi, lowerBound, mergeBars, tfById, type Bar, type Tf,
} from '../lib/timeframes.ts';
import { fmtDateTime, fmtDuration, tickLabel } from '../lib/time.ts';
import { LS } from '../lib/storage.ts';
import { Drawings, rgba } from '../drawings/engine.js';
import { BY_ID, defaultInputs, type Bars, type IndicatorDef, type InputVal } from '../indicators/registry.ts';
import { pineIndicator, pineSignalBoxes, pineTradePlans, type PineSignalBox, type PineSource, type PineTradePlan } from '../pine/runtime.ts';
import type { PineScript } from '../pine/model.ts';
import { loadAlertSettings, renderAlertTemplate, sendTelegramMessage } from '../alerts/model.ts';
import { THEMES, type ChartSettings } from './settings.ts';

export interface PlotStyle { color: string; width: number; visible: boolean }
export interface IndInst {
  uid: string; id: string; inputs: Record<string, InputVal>; plots: Record<string, PlotStyle>; hidden: boolean; tfs: number[];
  pine?: PineSource;
}
interface IndRt { series: Record<string, ISeriesApi<SeriesType>>; out: Record<string, number[]> }
interface Store { bars: Bar[]; done: boolean; busy: boolean }
interface ActiveAlertTrade { plan: PineTradePlan; hits: Set<number> }
type AnySeries = ISeriesApi<SeriesType>;

export const SPEEDS = [0.5, 1, 2, 4, 8, 16, 32, 64];
const ALT_KEYS: Record<string, string> = { t: 'trend', h: 'hline', j: 'hray', v: 'vline', c: 'channel', p: 'pitchfork', r: 'rect', f: 'fib',
  o: 'fibote', l: 'long', s: 'short', m: 'measure', x: 'text', b: 'brush' };

export class ChartEngine {
  // ---- state read by the UI
  version = 0;
  status: Status = 'connecting';
  symbols: SymbolInfo[] = [];
  sym: string = LS.get('sym', 'R_25');
  tf: Tf = tfById(LS.get('tf', 3600));
  pendingTf: number | null = null;
  bars: Bar[] = [];          // candles of the current timeframe (real prices, never Heikin Ashi)
  viewLen = 0;               // how many of them are on the chart (replay hides the rest)
  prec = 2;
  replay = { on: false, picking: false, idx: 0, playing: false, speed: LS.get('speed', 4), timerId: 0 };
  indicators: IndInst[] = LS.get<IndInst[]>('indicators', []).filter((i) => BY_ID[i.id] || (i.pine && pineIndicator(i.pine)));
  favSyms: string[] = LS.get('favSyms', []);
  settings: ChartSettings;
  toastMsg = { text: '', err: false };
  readonly draw: Drawings;
  readonly chart: IChartApi;

  private listeners = new Set<() => void>();
  private hoverListeners = new Set<(idx: number | null) => void>();
  private api = new Deriv();
  private series!: AnySeries;
  private isOhlc = true;
  private ha: Bar[] = [];
  private store: Record<number, Store> = {};
  private rt = new Map<string, IndRt>();
  private pineBoxes = new Map<string, PineSignalBox[]>();
  private loadSeq = 0;
  private wasOffline = false;
  private hoverX: number | null = null;
  private blockMouse = false;
  private watermark: { detach(): void } | null = null;
  private hl: IPriceLine[] = [];
  private toastTimer = 0;
  private alertSeeded = false;
  private alertKeys = new Set<string>();
  private alertTrades = new Map<string, ActiveAlertTrade>();
  private readonly el: HTMLElement;
  private readonly overlay = {
    req: null as null | (() => void),
    attached: (p: { requestUpdate: () => void }) => { this.overlay.req = p.requestUpdate; },
    detached: () => { this.overlay.req = null; },
    updateAllViews: () => {},
    paneViews: () => [this.overlayView],
    update: () => this.overlay.req?.(),
  };
  private readonly overlayView = {
    zOrder: () => 'top' as const,
    renderer: () => ({
      draw: (target: { useMediaCoordinateSpace: (f: (s: { context: CanvasRenderingContext2D; mediaSize: { width: number; height: number } }) => void) => void }) =>
        target.useMediaCoordinateSpace(({ context: ctx, mediaSize: { width: w, height: h } }) => this.paint(ctx, w, h)),
    }),
  };

  constructor(el: HTMLElement, host: HTMLElement, settings: ChartSettings) {
    this.el = el;
    this.settings = settings;
    this.chart = createChart(el, { autoSize: true, timeScale: { timeVisible: true, secondsVisible: false } });
    this.draw = new Drawings({
      tToX: (t) => this.tToX(t), xToT: (x) => this.xToT(x), tToL: (t) => this.tToL(t), fmt: (p) => this.fmt(p), host,
      pToY: (p) => this.series.priceToCoordinate(p), yToP: (y) => this.series.coordinateToPrice(y),
      barAtX: (x) => { const l = this.ts.coordinateToLogical(x); if (l == null) return null; const i = Math.round(l); return i >= 0 && i < this.viewLen ? this.bars[i] : null; },
      bars: () => ({ b: this.bars, n: this.viewLen, tf: this.tf.id }),
      tf: () => this.tf.id, redraw: () => this.overlay.update(), askText: (a, x, y, cb) => this.askText(host, a, x, y, cb),
    });
    this.draw.magnet = LS.get('magnet', false);
    this.draw.stay = LS.get('stay', false);
    this.draw.onTool = () => this.emit();
    this.draw.onChange = () => this.emit();
    this.draw.onSelect = () => this.emit();

    this.makeMain();
    this.applySettings(settings, null);
    this.mountAll();
    this.bindPointer();
    this.api.onOhlc = (s, g, c) => this.onOhlc(s, g, c);
    this.api.onStatus = (s) => this.onStatus(s);
    this.ts.subscribeVisibleLogicalRangeChange((r) => {
      if (r && r.from < 30 && this.viewLen) this.loadOlder(baseGran(this.tf)).catch(() => {});
      this.updateHighLow();
    });
    this.chart.subscribeCrosshairMove((p) => {
      const l = p.logical;
      const i = l == null || p.point == null ? null : Math.max(0, Math.min(this.viewLen - 1, Math.round(l)));
      this.hoverListeners.forEach((f) => f(i));
    });
    window.setInterval(() => { if (this.settings.countdown && !this.replay.on) this.overlay.update(); }, 1000);
  }

  // ------------------------------------------------------------------ React plumbing
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  onHover(f: (idx: number | null) => void) { this.hoverListeners.add(f); return () => { this.hoverListeners.delete(f); }; }
  private emit() { this.version++; this.listeners.forEach((f) => f()); }
  toast(text: string, err = false) {
    this.toastMsg = { text, err };
    clearTimeout(this.toastTimer);
    if (text && err) this.toastTimer = window.setTimeout(() => this.toast(''), 6000);
    this.emit();
  }
  get ts() { return this.chart.timeScale(); }
  get symbol() { return this.symbols.find((s) => s.symbol === this.sym); }
  indicatorOut(uid: string) { return this.rt.get(uid)?.out; }
  indicatorDef(inst: IndInst): IndicatorDef | undefined { return BY_ID[inst.id] ?? (inst.pine && pineIndicator(inst.pine)); }
  toggleFavSym(sym: string) {
    this.favSyms = this.favSyms.includes(sym) ? this.favSyms.filter((x) => x !== sym) : [...this.favSyms, sym];
    LS.set('favSyms', this.favSyms);
    this.emit();
  }

  // ------------------------------------------------------------------ coordinates (time <-> logical index, extrapolated past both ends)
  tToL(t: number): number | null {
    const b = this.bars, n = this.viewLen, tf = this.tf.id;
    if (!n) return null;
    if (t >= b[n - 1].t) return n - 1 + (t - b[n - 1].t) / tf;
    if (t <= b[0].t) return (t - b[0].t) / tf;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const md = (lo + hi) >> 1; if (b[md].t <= t) lo = md; else hi = md; }
    return lo + (t - b[lo].t) / (b[hi].t - b[lo].t);
  }
  private lToT(l: number): number | null {
    const b = this.bars, n = this.viewLen, tf = this.tf.id;
    if (!n) return null;
    if (l >= n - 1) return b[n - 1].t + (l - (n - 1)) * tf;
    if (l <= 0) return b[0].t + l * tf;
    const i = Math.floor(l);
    return b[i].t + (l - i) * (b[i + 1].t - b[i].t);
  }
  private lToX(l: number): number | null {      // the chart maps only whole indexes: interpolate between bars
    const i = Math.floor(l), f = l - i, x0 = this.ts.logicalToCoordinate(i as never);
    if (x0 == null || !f) return x0;
    const x1 = this.ts.logicalToCoordinate((i + 1) as never);
    return x1 == null ? x0 : x0 + f * (x1 - x0);
  }
  private tToX(t: number) { const l = this.tToL(t); return l == null ? null : this.lToX(l); }
  private xToT(x: number) { const l = this.ts.coordinateToLogical(x); return l == null ? null : this.lToT(l); }
  fmt = (p: number | null | undefined) => (p == null || Number.isNaN(p) ? '-' : (+p).toFixed(this.prec));
  ft = (t: number) => fmtDateTime(t, this.settings.timezone);

  // ------------------------------------------------------------------ main series + settings
  private point(i: number) {
    const b = this.settings.chartType === 'heikinashi' ? this.ha[i] : this.bars[i];
    const time = b.t as UTCTimestamp;
    return this.isOhlc ? { time, open: b.o, high: b.h, low: b.l, close: b.c } : { time, value: b.c };
  }

  private makeMain() {
    const s = this.settings, t = s.chartType, side = s.scaleSide;
    if (this.series) { this.series.detachPrimitive(this.overlay as never); this.chart.removeSeries(this.series); }
    this.isOhlc = t === 'candles' || t === 'hollow' || t === 'heikinashi' || t === 'bars';
    const common = { priceScaleId: side, lastValueVisible: s.lastPrice, priceLineVisible: s.lastPrice };
    if (t === 'bars') this.series = this.chart.addSeries(BarSeries, { ...common, upColor: s.upColor, downColor: s.downColor, thinBars: false }, 0);
    else if (this.isOhlc) {
      const hollow = t === 'hollow';
      this.series = this.chart.addSeries(CandlestickSeries, {
        ...common, upColor: hollow ? 'rgba(0,0,0,0)' : s.upColor, downColor: s.downColor,
        borderVisible: s.borders || hollow, borderUpColor: hollow ? s.upColor : s.borderUp, borderDownColor: hollow ? s.downColor : s.borderDown,
        wickVisible: s.wicks, wickUpColor: s.wickUp, wickDownColor: s.wickDown,
      }, 0);
    } else if (t === 'area')
      this.series = this.chart.addSeries(AreaSeries, { ...common, lineColor: s.lineColor, lineWidth: s.lineWidth as 1, topColor: rgba(s.lineColor, 0.35), bottomColor: rgba(s.lineColor, 0) }, 0);
    else if (t === 'baseline')
      this.series = this.chart.addSeries(BaselineSeries, { ...common, lineWidth: s.lineWidth as 1, topLineColor: s.upColor, bottomLineColor: s.downColor,
        topFillColor1: rgba(s.upColor, 0.28), topFillColor2: rgba(s.upColor, 0.04), bottomFillColor1: rgba(s.downColor, 0.04), bottomFillColor2: rgba(s.downColor, 0.28) }, 0);
    else this.series = this.chart.addSeries(LineSeries, { ...common, color: s.lineColor, lineWidth: s.lineWidth as 1, lineType: t === 'steps' ? LineType.WithSteps : LineType.Simple }, 0);
    this.series.attachPrimitive(this.overlay as never);
    this.hl = [];
    this.applyPrecision();
  }

  private applyPrecision() {
    const pip = this.symbol?.pip ?? 0.01;
    this.prec = this.settings.precision >= 0 ? this.settings.precision : Math.max(0, Math.min(8, Math.round(-Math.log10(pip))));
    this.series.applyOptions({ priceFormat: { type: 'price', precision: this.prec, minMove: Math.pow(10, -this.prec) } });
  }

  setSettings(s: ChartSettings) {
    const old = this.settings;
    this.settings = s;
    LS.set('chart', s);
    this.applySettings(s, old);
    this.emit();
  }

  private applySettings(s: ChartSettings, old: ChartSettings | null) {
    const ui = THEMES[s.theme].ui, tz = s.timezone;
    const line = { color: s.crosshairColor, style: s.crosshairStyle as LineStyle, labelBackgroundColor: ui.panel };
    this.chart.applyOptions({
      layout: { background: { type: ColorType.Solid, color: s.bg }, textColor: s.text, fontSize: s.fontSize, attributionLogo: true,
                panes: { separatorColor: ui.border, separatorHoverColor: ui.hover, enableResize: true } },
      grid: { vertLines: { visible: s.gridV, color: s.gridColor }, horzLines: { visible: s.gridH, color: s.gridColor } },
      crosshair: { mode: s.crosshair === 'magnet' ? CrosshairMode.Magnet : s.crosshair === 'hidden' ? CrosshairMode.Hidden : CrosshairMode.Normal,
                   vertLine: line, horzLine: line },
      rightPriceScale: { visible: s.scaleSide === 'right', mode: s.scaleMode, invertScale: s.invert, borderColor: ui.border },
      leftPriceScale: { visible: s.scaleSide === 'left', mode: s.scaleMode, invertScale: s.invert, borderColor: ui.border },
      timeScale: { borderColor: ui.border, rightOffset: s.rightOffset,
                   tickMarkFormatter: (t: Time, type: number) => tickLabel(t as number, type, tz) },
      localization: { timeFormatter: (t: Time) => fmtDateTime(t as number, tz) },
    });
    if (!old || old.barSpacing !== s.barSpacing) this.ts.applyOptions({ barSpacing: s.barSpacing });   // only on change: it resets the zoom
    const mainChanged = !old || (['chartType', 'upColor', 'downColor', 'wickUp', 'wickDown', 'borderUp', 'borderDown', 'borders', 'wicks',
      'lineColor', 'lineWidth', 'scaleSide', 'lastPrice'] as const).some((k) => old[k] !== s[k]);
    if (old && mainChanged) {
      this.unmountAll();          // indicators go back on top of the new main series, in the same panes
      this.makeMain();
      this.mountAll();
      this.setView();
    } else if (old && old.precision !== s.precision) this.applyPrecision();
    if (old && old.highLow !== s.highLow) this.updateHighLow();
    this.syncWatermark();
    this.overlay.update();
  }

  private syncWatermark() {
    this.watermark?.detach();
    this.watermark = null;
    if (!this.settings.watermark) return;
    const pane = this.chart.panes()[0];
    if (!pane) return;
    this.watermark = createTextWatermark(pane, { horzAlign: 'center', vertAlign: 'center',
      lines: [{ text: `${this.symbol?.name ?? this.sym}, ${this.tf.label}`, color: rgba(this.settings.text, 0.07), fontSize: 44 }] });
  }

  private updateHighLow() {
    this.hl.forEach((l) => this.series.removePriceLine(l));
    this.hl = [];
    if (!this.settings.highLow || !this.viewLen) return;
    const r = this.ts.getVisibleLogicalRange();
    const a = Math.max(0, Math.floor(r?.from ?? 0)), z = Math.min(this.viewLen - 1, Math.ceil(r?.to ?? this.viewLen));
    let hi = -Infinity, lo = Infinity;
    for (let i = a; i <= z; i++) { hi = Math.max(hi, this.bars[i].h); lo = Math.min(lo, this.bars[i].l); }
    if (!Number.isFinite(hi)) return;
    const o = { lineWidth: 1 as const, lineStyle: LineStyle.Dotted, axisLabelVisible: true };
    this.hl = [this.series.createPriceLine({ ...o, price: hi, color: this.settings.upColor, title: 'High' }),
               this.series.createPriceLine({ ...o, price: lo, color: this.settings.downColor, title: 'Low' })];
  }

  // ------------------------------------------------------------------ overlay painting (drawings, replay picker, countdown)
  private paint(ctx: CanvasRenderingContext2D, w: number, h: number) {
    if (!this.viewLen) return;
    try { this.draw.render(ctx, w, h); } catch (e) { console.error(e); }
    this.paintPineBoxes(ctx);
    if (this.replay.picking && this.hoverX != null) {
      ctx.fillStyle = 'rgba(41,98,255,0.08)'; ctx.fillRect(this.hoverX, 0, w - this.hoverX, h);
      ctx.strokeStyle = '#2962ff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(this.hoverX, 0); ctx.lineTo(this.hoverX, h); ctx.stroke();
    }
    if (this.settings.countdown && !this.replay.on && this.isLive()) {
      const last = this.bars[this.viewLen - 1], y = this.series.priceToCoordinate(this.isOhlc && this.settings.chartType === 'heikinashi' ? this.ha[this.viewLen - 1].c : last.c);
      const left = barEnd(last.t, this.tf) - Date.now() / 1000;
      if (y != null && left > 0) {
        const txt = fmtDuration(left), side = this.settings.scaleSide;
        ctx.font = '11px -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
        const tw = ctx.measureText(txt).width + 8, x = side === 'right' ? w - tw - 2 : 2;
        ctx.fillStyle = rgba(last.c >= last.o ? this.settings.upColor : this.settings.downColor, 0.85);
        ctx.fillRect(x, y + 10, tw, 16);
        ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        ctx.fillText(txt, x + 4, y + 18);
      }
    }
  }
  private paintPineBoxes(ctx: CanvasRenderingContext2D) {
    for (const inst of this.indicators) {
      if (!inst.pine || !this.shown(inst)) continue;
      for (const box of this.pineBoxes.get(inst.uid) ?? []) {
        const x1 = this.tToX(box.start), x2 = this.tToX(box.end);
        const y1 = this.series.priceToCoordinate(box.top), y2 = this.series.priceToCoordinate(box.bottom);
        if (x1 == null || x2 == null || y1 == null || y2 == null) continue;
        const left = Math.min(x1, x2), top = Math.min(y1, y2), width = Math.max(2, Math.abs(x2 - x1)), height = Math.max(2, Math.abs(y2 - y1));
        ctx.fillStyle = box.fill;
        ctx.strokeStyle = box.border;
        ctx.lineWidth = 1;
        ctx.fillRect(left, top, width, height);
        ctx.strokeRect(left + .5, top + .5, Math.max(1, width - 1), Math.max(1, height - 1));
        if (width > 34 && height > 14) {
          ctx.fillStyle = box.border;
          ctx.font = '10px -apple-system, "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(box.text, left + width / 2, top + height / 2);
        }
      }
    }
  }
  private isLive() { const s = this.symbol; return this.status === 'live' && (!s || s.open); }

  // ------------------------------------------------------------------ data
  private rebuild(keepView: boolean) {
    const oldFirst = this.bars.length ? this.bars[0].t : null;
    const raw = this.store[baseGran(this.tf)]?.bars ?? [];
    this.bars = aggregate(raw, this.tf);
    const shift = oldFirst == null ? 0 : lowerBound(this.bars, oldFirst);
    if (this.replay.on) this.replay.idx += shift;
    const r = this.ts.getVisibleLogicalRange();
    this.setView();
    if (keepView && r && shift) this.ts.setVisibleLogicalRange({ from: r.from + shift, to: r.to + shift });
  }

  private async fetchStore(gran: number) {
    const sym = this.sym, cs = await this.api.history(sym, gran, 2000);
    if (sym !== this.sym) return;
    const st = this.store[gran];
    if (st) { st.bars = mergeBars(st.bars, cs); if (gran === baseGran(this.tf)) this.rebuild(true); }
    else this.store[gran] = { bars: cs, done: false, busy: false };
  }

  private async loadOlder(gran: number): Promise<number> {
    const st = this.store[gran];
    if (!st || st.busy || st.done || !st.bars.length) return 0;
    st.busy = true;
    const sym = this.sym;
    try {
      const first = st.bars[0].t, cs = await this.api.history(sym, gran, 2000, first - 1);
      if (sym !== this.sym || this.store[gran] !== st) return 0;
      const old = cs.filter((c) => c.t < first);
      if (!old.length) { st.done = true; return 0; }
      st.bars = old.concat(st.bars);
      if (gran === baseGran(this.tf)) this.rebuild(true);
      return old.length;
    } finally { st.busy = false; }
  }

  private liveSub(sym: string, gran: number) {
    this.api.subscribe(sym, gran).then((cs) => cs.forEach((c) => this.onOhlc(sym, gran, c)))
      .catch((e: Error) => this.toast('Live data: ' + e.message, true));
  }

  private onOhlc(sym: string, gran: number, c: Bar) {
    const st = this.store[gran];
    if (sym !== this.sym || !st) return;
    const a = st.bars, last = a[a.length - 1];
    if (last && c.t < last.t) return;
    if (!last || c.t > last.t) a.push(c); else a[a.length - 1] = c;
    if (gran !== baseGran(this.tf)) return;
    // shortcut: rebuilds the whole aggregated series and recomputes indicators per tick; make both incremental if it gets slow.
    const prevLen = this.bars.length;
    this.bars = aggregate(a, this.tf);
    if (this.replay.on) return;
    const n = this.bars.length;
    if (n - prevLen > 1 || n < prevLen || this.viewLen !== prevLen) { this.setView(); return; }
    this.viewLen = n;
    if (this.settings.chartType === 'heikinashi') this.ha[n - 1] = haNext(this.ha[n - 2], this.bars[n - 1]);
    this.series.update(this.point(n - 1) as never);
    this.computeInds();
    this.overlay.update();
    this.hoverListeners.forEach((f) => f(null));
  }

  private onStatus(s: Status) {
    this.status = s;
    if (s === 'offline') this.wasOffline = true;
    if (s === 'live' && this.wasOffline) {          // fill the gap after a reconnect
      this.wasOffline = false;
      Object.keys(this.store).forEach((g) => this.fetchStore(+g).catch(() => {}));
    }
    this.emit();
  }

  async init() {
    try {
      this.symbols = await this.api.symbols();
      if (!this.symbol) this.sym = this.symbols.some((s) => s.symbol === 'R_25') ? 'R_25' : this.symbols[0].symbol;
    } catch (e) {
      this.toast('Symbol list failed: ' + (e as Error).message, true);
    }
    this.emit();
    await this.loadSymbol(this.sym);
  }

  async loadSymbol(sym: string) {
    const seq = ++this.loadSeq;
    if (this.replay.on || this.replay.picking) this.exitReplay();
    this.sym = sym; LS.set('sym', sym); this.pendingTf = null;
    const recent = LS.get<string[]>('recentSyms', []).filter((x) => x !== sym);
    LS.set('recentSyms', [sym, ...recent].slice(0, 8));
    this.applyPrecision();
    this.store = {}; this.bars = []; this.viewLen = 0;
    this.alertSeeded = false; this.alertKeys.clear(); this.alertTrades.clear();
    this.series.setData([]);
    this.draw.load(sym);
    this.syncWatermark();
    document.title = `${this.symbol?.name ?? sym} · deriv-chartview`;
    this.emit();
    await this.api.unsubscribeAll();
    this.toast(`Loading ${this.symbol?.name ?? sym}…`);
    try {
      const base = baseGran(this.tf);
      await this.fetchStore(base);
      if (seq !== this.loadSeq) return;
      this.rebuild(false);
      this.ts.scrollToRealTime();
      this.liveSub(sym, base);
      this.toast('');
    } catch (e) { if (seq === this.loadSeq) this.toast('Load failed: ' + (e as Error).message, true); }
  }

  // The chart keeps the old timeframe until the new data is in; then everything switches at once.
  async setTf(id: number) {
    if (id === (this.pendingTf ?? this.tf.id)) return;
    const tf = tfById(id), oldBase = baseGran(this.tf), base = baseGran(tf), seq = this.loadSeq;
    const T = this.replay.on ? barEnd(this.bars[this.replay.idx].t, this.tf) : null;   // replay clock = close of the replay bar
    this.stopPlay();
    this.pendingTf = id; this.emit();
    this.toast(`Loading ${tf.label}…`);
    try {
      if (base !== oldBase || !this.store[base]) await this.fetchStore(base);
      if (seq !== this.loadSeq || this.pendingTf !== id) return;
      if (T != null)
        for (let p = 0; p < 15 && this.store[base].bars[0].t > T - 150 * tf.id && !this.store[base].done; p++) {
          await this.loadOlder(base);
          if (seq !== this.loadSeq || this.pendingTf !== id) return;
        }
      this.pendingTf = null;
      this.tf = tf; LS.set('tf', id);
      this.bars = [];
      this.bars = aggregate(this.store[base].bars, tf);
      if (T != null) this.replay.idx = Math.max(0, countClosed(this.bars, tf, T) - 1);
      this.setView();
      if (T != null) this.focusReplay(); else this.ts.scrollToRealTime();
      if (base !== oldBase) { this.liveSub(this.sym, base); this.api.unsubscribe(this.sym, oldBase); }
      this.syncWatermark();
      this.toast('');
    } catch (e) {
      if (this.pendingTf === id) { this.pendingTf = null; this.emit(); }
      this.toast('Load failed: ' + (e as Error).message, true);
    }
  }

  private setView() {
    const n = this.replay.on ? this.replay.idx + 1 : this.bars.length;
    this.viewLen = n;
    const slice = this.bars.slice(0, n);
    this.ha = this.settings.chartType === 'heikinashi' ? heikinAshi(slice) : [];
    this.series.setData(slice.map((_, i) => this.point(i)) as never);
    if (this.settings.chartType === 'baseline' && n)
      this.series.applyOptions({ baseValue: { type: 'price', price: slice[Math.max(0, n - 150)].c } } as never);
    this.computeInds();
    this.updateHighLow();
    this.overlay.update();
    this.emit();
  }

  // ------------------------------------------------------------------ indicators
  private saveInds() { LS.set('indicators', this.indicators); }
  private shown(inst: IndInst) { return !inst.hidden && (!inst.tfs.length || inst.tfs.includes(this.tf.id)); }

  private mount(inst: IndInst) {
    const def = this.indicatorDef(inst);
    if (!def) return;
    const pane = def.overlay ? 0 : this.chart.panes().length;
    const series: Record<string, AnySeries> = {};
    for (const p of def.plots) {
      const st = inst.plots[p.key] ?? { color: p.color, width: 1, visible: true };
      const o = { priceScaleId: this.settings.scaleSide, priceLineVisible: false, lastValueVisible: true, visible: st.visible && this.shown(inst) };
      series[p.key] = p.kind === 'histogram'
        ? this.chart.addSeries(HistogramSeries, { ...o, color: st.color }, pane)
        : this.chart.addSeries(LineSeries, { ...o, color: st.color, lineWidth: st.width as 1, crosshairMarkerVisible: false,
            ...(p.kind === 'points' ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.5 } : {}) }, pane);
    }
    const first = series[def.plots[0].key];
    for (const v of def.levels ?? [])
      first.createPriceLine({ price: v, color: rgba(THEMES[this.settings.theme].ui.muted, 0.6), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false });
    this.rt.set(inst.uid, { series, out: {} });
  }
  private unmount(uid: string) {
    const r = this.rt.get(uid);
    if (!r) return;
    Object.values(r.series).forEach((s) => this.chart.removeSeries(s));
    this.rt.delete(uid);
    this.pineBoxes.delete(uid);
    const ps = this.chart.panes();
    for (let i = ps.length - 1; i > 0; i--) if (!ps[i].getSeries().length) this.chart.removePane(i);
  }
  private mountAll() { this.indicators.forEach((i) => this.mount(i)); }
  private unmountAll() { [...this.rt.keys()].forEach((u) => this.unmount(u)); }

  // Only the bars on the chart go in, so in replay no indicator can see past the replay bar.
  private computeInds() {
    const n = this.viewLen, b = this.bars;
    const arr: Bars = { t: [], o: [], h: [], l: [], c: [] };
    for (let i = 0; i < n; i++) { arr.t.push(b[i].t); arr.o.push(b[i].o); arr.h.push(b[i].h); arr.l.push(b[i].l); arr.c.push(b[i].c); }
    for (const inst of this.indicators) {
      const r = this.rt.get(inst.uid), def = this.indicatorDef(inst);
      if (!def) continue;
      if (!r) continue;
      let out: Record<string, number[]>;
      try { out = def.compute(arr, inst.inputs); } catch (e) { console.error(def.id, e); continue; }
      r.out = out;
       if (inst.pine) this.pineBoxes.set(inst.uid, pineSignalBoxes(inst.pine, arr, inst.inputs));
      else this.pineBoxes.delete(inst.uid);
      for (const p of def.plots) {
        const vals = out[p.key] ?? [], color = inst.plots[p.key]?.color ?? p.color, dir = p.dirKey ? out[p.dirKey] : null;
        r.series[p.key].setData(arr.t.map((t, i) => {
          const v = vals[i], time = t as UTCTimestamp;
          if (v == null || Number.isNaN(v)) return { time };
          if (p.kind === 'histogram') return { time, value: v, color: v >= 0 ? color : (p.colorDown ?? color) };
          // a point's color paints the segment leading to it: transparent where the direction flips = a gap
          if (dir) return { time, value: v, color: i > 0 && dir[i] !== dir[i - 1] ? 'rgba(0,0,0,0)' : dir[i] < 0 ? (p.colorDown ?? color) : color };
          return { time, value: v };
        }) as never);
      }
    }
    this.checkSignalAlerts(arr);
  }

  private checkSignalAlerts(arr: Bars) {
    const candidate = this.status === 'live' && !this.replay.on ? arr.t.length - 2 : arr.t.length - 1;
    if (candidate < 0) return;
    if (!this.alertSeeded) { this.alertSeeded = true; return; }
    const settings = loadAlertSettings();
    if (!settings.enabled || !settings.telegramEnabled || this.replay.on || this.replay.picking) return;
    this.advanceAlertTrades(arr, candidate, settings);
    for (const inst of this.indicators) {
      if (!inst.pine) continue;
      const plan = pineTradePlans(inst.pine, arr, inst.inputs)[candidate];
      if (!plan || (plan.side === 'long' && !settings.longSignals) || (plan.side === 'short' && !settings.shortSignals)) continue;
      const side = plan.side === 'long' ? 'LONG' : 'SHORT';
      const key = `${this.sym}|${this.tf.id}|${arr.t[candidate]}|${side}`;
      if (this.alertKeys.has(key)) continue;
      this.alertKeys.add(key);
      this.alertTrades.set(key, { plan, hits: new Set() });
      if (settings.signalAlerts) {
        const targets = settings.targetMultiples.map((r) => plan.side === 'long' ? plan.entry + plan.risk * r : plan.entry - plan.risk * r);
        this.sendTradeAlert(settings.signalTemplate, {
          symbol: this.symbol?.name ?? this.sym, timeframe: this.tf.label, side, entry: this.fmt(plan.entry),
          stop: this.fmt(plan.stop), price: this.fmt(plan.entry), r: '', time: this.ft(arr.t[candidate]),
          target1: this.fmt(targets[0] ?? plan.entry), dailyLevel: this.fmt(plan.side === 'long' ? plan.entry + plan.risk : plan.entry - plan.risk),
        });
      }
    }
  }

  private sendTradeAlert(template: string, values: Record<string, string | number>) {
    const message = renderAlertTemplate(template, values);
    sendTelegramMessage(message).catch((error: Error) => console.warn('Telegram alert failed:', error.message));
  }

  private advanceAlertTrades(arr: Bars, candidate: number, settings: ReturnType<typeof loadAlertSettings>) {
    for (const [key, state] of this.alertTrades) {
      if (candidate <= state.plan.index) continue;
      const { plan } = state;
      const stopHit = plan.side === 'long' ? arr.l[candidate] <= plan.stop : arr.h[candidate] >= plan.stop;
      if (stopHit) {
        if (settings.stopAlerts) {
          this.sendTradeAlert(settings.stopTemplate, {
            symbol: this.symbol?.name ?? this.sym, timeframe: this.tf.label,
            side: plan.side.toUpperCase(), entry: this.fmt(plan.entry), stop: this.fmt(plan.stop),
            price: this.fmt(plan.stop), r: '', time: this.ft(arr.t[candidate]), target1: '',
          });
        }
        this.alertTrades.delete(key);
        continue;
      }
      const ordered = [...settings.targetMultiples].sort((a, b) => a - b);
      for (const r of ordered) {
        if (state.hits.has(r)) continue;
        const target = plan.side === 'long' ? plan.entry + plan.risk * r : plan.entry - plan.risk * r;
        const hit = plan.side === 'long' ? arr.h[candidate] >= target : arr.l[candidate] <= target;
        if (!hit) continue;
        state.hits.add(r);
        if (settings.targetAlerts) {
          this.sendTradeAlert(settings.targetTemplate, {
            symbol: this.symbol?.name ?? this.sym, timeframe: this.tf.label,
            side: plan.side.toUpperCase(), entry: this.fmt(plan.entry), stop: this.fmt(plan.stop),
            price: this.fmt(target), r, time: this.ft(arr.t[candidate]), target1: this.fmt(target),
          });
        }
      }
      if (ordered.length && ordered.every((r) => state.hits.has(r))) this.alertTrades.delete(key);
    }
  }

  addIndicator(id: string) {
    const def = BY_ID[id];
    const inst: IndInst = {
      uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), id, inputs: defaultInputs(def), hidden: false, tfs: [],
      plots: Object.fromEntries(def.plots.map((p) => [p.key, { color: p.color, width: def.plots.length > 1 ? 1 : 2, visible: true }])),
    };
    this.indicators = [...this.indicators, inst];
    this.saveInds();
    this.mount(inst);
    this.computeInds();
    this.emit();
    return inst;
  }
  addPineScript(script: PineScript) {
    const def = pineIndicator(script);
    if (!def) {
      this.toast('This Pine script is not supported by the chart adapter yet', true);
      return null;
    }
    const inst: IndInst = {
      uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      id: def.id,
      pine: { id: script.id, name: script.name, code: script.code },
      inputs: defaultInputs(def),
      hidden: false,
      tfs: [],
      plots: Object.fromEntries(def.plots.map((p) => [p.key, { color: p.color, width: 1, visible: true }])),
    };
    this.indicators = [...this.indicators, inst];
    this.saveInds();
    this.mount(inst);
    this.computeInds();
    this.emit();
    return inst;
  }
  updateIndicator(next: IndInst) {
    this.indicators = this.indicators.map((i) => (i.uid === next.uid ? next : i));
    this.saveInds();
    const r = this.rt.get(next.uid);
    if (r) for (const [k, s] of Object.entries(r.series)) {
      const st = next.plots[k];
      s.applyOptions({ color: st.color, visible: st.visible && this.shown(next), ...(s.seriesType() === 'Line' ? { lineWidth: st.width } : {}) } as never);
    }
    this.computeInds();
    this.emit();
  }
  removeIndicator(uid: string) {
    this.indicators = this.indicators.filter((i) => i.uid !== uid);
    this.saveInds();
    this.unmount(uid);
    this.emit();
  }

  // ------------------------------------------------------------------ replay
  startPick() {
    if (!this.viewLen) return;
    this.stopPlay();
    if (this.replay.on) { this.replay.on = false; this.setView(); }
    this.replay.picking = true;
    this.toast('Click a candle to start the replay there · Esc cancels');
    this.overlay.update();
  }
  private pickAt(x: number) {
    const l = this.ts.coordinateToLogical(x);
    if (l == null) return;
    this.toast('');
    this.startAt(Math.max(1, Math.min(this.viewLen - 1, Math.round(l))));
  }
  private startAt(i: number) {
    this.replay.picking = false;
    this.replay.on = true; this.replay.idx = i;
    this.setView(); this.focusReplay();
  }
  // Start the replay at a date: loads older history until it gets there.
  async jumpTo(t: number) {
    const base = baseGran(this.tf), seq = this.loadSeq;
    this.toast('Loading history…');
    for (let p = 0; p < 40 && this.bars.length && this.bars[0].t > t - 100 * this.tf.id && !this.store[base]?.done; p++) {
      await this.loadOlder(base);
      if (seq !== this.loadSeq) return;
    }
    this.toast('');
    if (!this.bars.length || t < this.bars[0].t) { this.toast('No data that far back for this symbol', true); return; }
    this.stopPlay();
    this.startAt(Math.max(1, Math.min(this.bars.length - 1, lowerBound(this.bars, t + 1) - 1)));
  }
  // Blind practice: a random start somewhere in the loaded history.
  randomStart() {
    const n = this.bars.length;
    if (n < 200) { this.toast('Not enough history loaded for a random start', true); return; }
    this.stopPlay();
    this.startAt(100 + Math.floor(Math.random() * (n - 200)));
  }
  private focusReplay() {
    const r = this.ts.getVisibleLogicalRange(), w = r ? Math.max(40, r.to - r.from) : 120, i = this.replay.idx;
    this.ts.setVisibleLogicalRange({ from: i - w * 0.75, to: i + w * 0.25 });
  }
  step(d: number) {
    if (!this.replay.on) return;
    const i = this.replay.idx + d;
    if (i < 0 || i >= this.bars.length) { this.stopPlay(); if (i >= this.bars.length) this.toast('Replay reached the latest bar'); return; }
    this.replay.idx = i;
    if (d === 1) {
      this.viewLen = i + 1;
      if (this.settings.chartType === 'heikinashi') this.ha[i] = haNext(this.ha[i - 1], this.bars[i]);
      this.series.update(this.point(i) as never);
      this.computeInds();
      this.overlay.update();
      this.emit();
    } else this.setView();
  }
  play() {
    if (!this.replay.on) return;
    this.stopPlay();
    this.replay.playing = true;
    this.replay.timerId = window.setInterval(() => this.step(1), Math.max(30, 1000 / this.replay.speed));
    this.emit();
  }
  stopPlay() {
    clearInterval(this.replay.timerId);
    if (this.replay.playing) { this.replay.playing = false; this.emit(); }
  }
  setSpeed(s: number) { this.replay.speed = s; LS.set('speed', s); if (this.replay.playing) this.play(); else this.emit(); }
  exitReplay() {
    this.stopPlay();
    const was = this.replay.on;
    this.replay.on = false; this.replay.picking = false; this.toast('');
    this.setView();
    if (was) this.ts.scrollToRealTime();
  }

  // ------------------------------------------------------------------ view helpers
  resetView() { this.chart.priceScale(this.settings.scaleSide).applyOptions({ autoScale: true }); this.ts.resetTimeScale(); this.ts.scrollToRealTime(); }
  focusTime(t: number) {
    const l = this.tToL(t), r = this.ts.getVisibleLogicalRange();
    if (l != null && r && (l < r.from || l > r.to)) { const w = r.to - r.from; this.ts.setVisibleLogicalRange({ from: l - w / 2, to: l + w / 2 }); }
  }
  screenshot() {
    const c = this.chart.takeScreenshot(), a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `${this.sym}_${this.tf.label}_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.png`;
    a.click();
  }
  setToolFlag(k: 'magnet' | 'stay' | 'lockAll' | 'hideAll') {
    this.draw[k] = !this.draw[k];
    if (k === 'magnet' || k === 'stay') LS.set(k, this.draw[k]);
    if (k === 'hideAll' && this.draw.hideAll) this.draw.select(null);
    this.overlay.update();
    this.emit();
  }

  // ------------------------------------------------------------------ input
  private askText(host: HTMLElement, initial: string, x: number, y: number, cb: (v: string | null) => void) {
    const inp = document.createElement('input');
    let done = false;
    inp.className = 'textEdit'; inp.value = initial || ''; inp.placeholder = 'Text, Enter to place';
    inp.style.left = Math.max(0, x) + 'px'; inp.style.top = Math.max(0, y - 26) + 'px';
    host.appendChild(inp);
    const end = (v: string | null) => { if (done) return; done = true; inp.remove(); cb(v); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') end(inp.value.trim()); else if (e.key === 'Escape') end(null); e.stopPropagation(); });
    inp.addEventListener('blur', () => end(inp.value.trim() || null));
    setTimeout(() => { inp.focus(); inp.select(); }, 0);
  }

  private bindPointer() {
    const el = this.el;
    const rel = (e: MouseEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const paneH = () => this.chart.panes()[0]?.getHeight() ?? el.clientHeight;
    const left = () => (this.settings.scaleSide === 'left' ? this.chart.priceScale('left').width() : 0);
    const inPane = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x < this.ts.width() && p.y < paneH();
    // drawings and the chart canvas share the pane: shift x when the price scale is on the left
    const P = (e: MouseEvent) => { const p = rel(e); return { x: p.x - left(), y: p.y }; };
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.pointerType === 'touch') return;
      const p = P(e);
      if (!inPane(p)) return;
      let used = false;
      if (this.replay.picking) { this.pickAt(p.x); used = true; } else used = this.draw.down(p.x, p.y, this.ts.width());
      this.blockMouse = used;
      if (used) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    (['mousedown', 'mousemove'] as const).forEach((t) => el.addEventListener(t, (e) => {
      if (this.blockMouse && (t === 'mousedown' || this.draw.busy())) { e.stopPropagation(); if (t === 'mousedown') e.preventDefault(); }
    }, true));
    window.addEventListener('pointermove', (e) => {
      const p = P(e);
      this.hoverX = inPane(p) ? p.x : null;
      this.draw.move(p.x, p.y);
      if (this.replay.picking) this.overlay.update();
      el.style.cursor = this.replay.picking ? 'crosshair' : inPane(p) ? this.draw.cursor(p.x, p.y, this.ts.width()) : '';
    });
    window.addEventListener('pointerup', (e) => { const p = P(e); this.draw.up(p.x, p.y); this.blockMouse = false; });
    el.addEventListener('dblclick', (e) => { const p = P(e); if (inPane(p) && this.draw.dbl(p.x, p.y, this.ts.width())) e.stopPropagation(); }, true);
  }

  // Returns true when the key was used. The app calls this for keys outside inputs and dialogs.
  key(e: KeyboardEvent): boolean {
    if (e.key === 'Escape' && this.replay.picking) { this.exitReplay(); return true; }
    if (this.draw.key(e)) return true;
    if (this.replay.on) {
      if (e.key === 'ArrowRight') { this.stopPlay(); this.step(1); return true; }
      if (e.key === 'ArrowLeft') { this.stopPlay(); this.step(-1); return true; }
      if (e.key === ' ') { if (this.replay.playing) this.stopPlay(); else this.play(); return true; }
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const k = e.key.toLowerCase();
      if (ALT_KEYS[k]) { this.draw.setTool(ALT_KEYS[k]); return true; }
      if (k === 'g') { this.setToolFlag('magnet'); return true; }
      if (k === 'z') { this.resetView(); return true; }
    }
    return false;
  }
}
