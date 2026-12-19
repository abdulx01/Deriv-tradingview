// Deriv market data straight from the browser (public WebSocket, no account, no token).
// One connection, paced requests, retry on rate limits, keep-alive ping, auto-reconnect + resubscribe.
import type { Bar } from './timeframes.ts';

export const WS_URL = 'wss://api.derivws.com/trading/v1/options/ws/public';
export type Status = 'connecting' | 'live' | 'offline';
export interface SymbolInfo { symbol: string; name: string; pip: number; market: string; submarket: string; derived: boolean; open: boolean }

type Msg = Record<string, any>;
interface Sub { sym: string; gran: number; id: string | null }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const candle = (c: Msg): Bar => ({ t: +c.epoch, o: +c.open, h: +c.high, l: +c.low, c: +c.close });

export class Deriv {
  onStatus: (s: Status) => void = () => {};
  onOhlc: (sym: string, gran: number, c: Bar) => void = () => {};
  private ws: WebSocket | null = null;
  private id = 0;
  private pending: Record<number, { resolve: (m: Msg) => void; reject: (e: Error) => void }> = {};
  private subs: Record<string, Sub> = {};
  private opening: Promise<WebSocket> | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private last = 0;
  private ping = 0;
  private readonly gap = 250;   // ms between requests: stays under Deriv's rate limit
  private readonly url: string;

  constructor(url = WS_URL) { this.url = url; }

  connect(): Promise<WebSocket> {
    if (this.opening) return this.opening;
    this.onStatus('connecting');
    this.opening = new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      let opened = false;
      this.ws = ws;
      ws.onopen = () => {
        opened = true; this.onStatus('live'); resolve(ws);
        this.ping = window.setInterval(() => { if (ws.readyState === 1) ws.send('{"ping":1}'); }, 25000);
        this.resubscribe();
      };
      ws.onmessage = (ev) => { let m: Msg; try { m = JSON.parse(ev.data); } catch { return; } this.onMsg(m); };
      ws.onclose = () => {
        clearInterval(this.ping);
        if (this.ws === ws) { this.ws = null; this.opening = null; }
        const p = this.pending; this.pending = {};
        Object.values(p).forEach((x) => x.reject(new Error('Deriv connection closed')));
        this.onStatus('offline');
        if (!opened) reject(new Error('Cannot reach Deriv'));
        setTimeout(() => { if (!this.opening) this.connect().catch(() => {}); }, 3000);
      };
    });
    return this.opening;
  }

  private async send(req: Msg): Promise<Msg> {
    const ws = await this.connect();
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.pending[id] = { resolve, reject };
      ws.send(JSON.stringify({ ...req, req_id: id }));
    });
  }

  // paced request queue; retries Deriv rate limits and dropped connections
  call(req: Msg, tries = 4): Promise<Msg> {
    const run = async () => { await sleep(Math.max(0, this.last + this.gap - Date.now())); this.last = Date.now(); return this.send(req); };
    const p = this.chain.then(run, run);
    this.chain = p.catch(() => {});
    return p.catch(async (err: Error & { code?: string }) => {
      if (tries > 0 && (err.code === 'RateLimit' || /closed/.test(err.message))) { await sleep(1500); return this.call(req, tries - 1); }
      throw err;
    });
  }

  private onMsg(m: Msg) {
    if (m.msg_type === 'ohlc' && m.ohlc) {
      const o = m.ohlc, s = this.subs[o.symbol + '|' + o.granularity];
      if (s) {
        if (m.subscription) s.id = m.subscription.id;
        this.onOhlc(o.symbol, +o.granularity, { t: +o.open_time, o: +o.open, h: +o.high, l: +o.low, c: +o.close });
      }
      return;
    }
    const p = m.req_id && this.pending[m.req_id];
    if (!p) return;
    delete this.pending[m.req_id];
    if (m.error) p.reject(Object.assign(new Error(m.error.message || m.error.code), { code: m.error.code }));
    else p.resolve(m);
  }

  // field names differ between Deriv API versions (underlying_symbol / pip_size vs symbol / pip)
  async symbols(): Promise<SymbolInfo[]> {
    const nice = (x: unknown) => { const s = String(x || '').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
    const MKT: Record<string, string> = { synthetic_index: 'Derived', forex: 'Forex', indices: 'Stock indices', cryptocurrency: 'Crypto', commodities: 'Commodities' };
    const m = await this.call({ active_symbols: 'brief' });
    return (m.active_symbols || []).map((s: Msg): SymbolInfo => {
      const market = s.market_display_name || MKT[s.market] || nice(s.market);
      return { symbol: s.underlying_symbol || s.symbol, name: s.underlying_symbol_name || s.display_name || s.symbol,
               pip: +(s.pip_size || s.pip) || 0.01, market, submarket: s.submarket_display_name || nice(s.submarket),
               derived: market === 'Derived', open: s.exchange_is_open !== 0 };
    }).filter((s: SymbolInfo) => s.symbol);
  }

  // up to `count` candles ending at `end` (epoch seconds, or 'latest')
  async history(sym: string, gran: number, count = 2000, end: number | 'latest' = 'latest'): Promise<Bar[]> {
    const m = await this.call({ ticks_history: sym, style: 'candles', granularity: gran, count, end, adjust_start_time: 1 });
    return (m.candles || []).map(candle);
  }

  // live candles for sym/gran -> onOhlc(sym, gran, candle). Resolves with the latest few candles.
  subscribe(sym: string, gran: number): Promise<Bar[]> {
    const key = sym + '|' + gran;
    if (this.subs[key]) return Promise.resolve([]);
    this.subs[key] = { sym, gran, id: null };
    return this.sub(this.subs[key]);
  }
  private async sub(s: Sub): Promise<Bar[]> {
    const m = await this.call({ ticks_history: s.sym, style: 'candles', granularity: s.gran, count: 5, end: 'latest', subscribe: 1, adjust_start_time: 1 });
    if (m.subscription) s.id = m.subscription.id;
    return (m.candles || []).map(candle);
  }
  async unsubscribe(sym: string, gran: number) {
    const key = sym + '|' + gran, s = this.subs[key];
    if (!s) return;
    delete this.subs[key];
    if (s.id && this.ws) await this.call({ forget: s.id }, 0).catch(() => {});
  }
  async unsubscribeAll() {
    this.subs = {};
    if (this.ws) await this.call({ forget_all: 'candles' }, 0).catch(() => {});
  }
  private resubscribe() {
    for (const s of Object.values(this.subs))
      this.sub(s).then((cs) => cs.forEach((c) => this.onOhlc(s.sym, s.gran, c))).catch(() => {});
  }
}
