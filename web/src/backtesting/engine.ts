import * as ta from '../indicators/ta.ts';
import type { Bars } from '../indicators/registry.ts';
import { pineStrategySignals, type PineStrategyOptions } from '../pine/runtime.ts';
import type { PineSource } from '../pine/runtime.ts';
import { parsePine, type PineMetadata } from '../pine/parser.ts';
import type { PineLiteral } from '../pine/parser.ts';

export type StrategySide = 'long' | 'short';

export interface StrategySignal {
  side: StrategySide;
}

export interface StrategyDefinition {
  id: string;
  name: string;
  description: string;
  source: 'built-in' | 'pine';
  compatible: boolean;
  metadata?: PineMetadata;
  script?: PineSource;
  signals: (bars: Bars, inputs?: Record<string, PineLiteral>) => (StrategySignal | undefined)[];
}

export interface BacktestConfig {
  initialCapital: number;
  positionSizePct: number;
  commissionPct: number;
  slippagePct: number;
  stopLossPct: number;
  takeProfitPct: number;
  allowLong: boolean;
  allowShort: boolean;
  executionModel?: 'next-bar-open' | 'bar-close';
  spreadPct?: number;
  inputOverrides?: Record<string, PineLiteral>;
  from?: number;
  to?: number;
}

export type BacktestEventType =
  | 'candle-open' | 'strategy-evaluation' | 'order-submitted' | 'order-filled'
  | 'position-opened' | 'position-closed' | 'equity-update' | 'backtest-completed';

export interface BacktestEvent {
  type: BacktestEventType;
  index: number;
  time: number;
  message: string;
  orderId?: number;
  tradeId?: number;
}

export interface BacktestOrder {
  id: number;
  type: 'market-entry' | 'market-exit';
  side: StrategySide;
  quantity: number;
  submittedIndex: number;
  filledIndex?: number;
  status: 'filled' | 'cancelled';
  reason: string;
}

export interface BacktestExecution {
  id: number;
  orderId: number;
  index: number;
  time: number;
  side: StrategySide;
  quantity: number;
  price: number;
  commission: number;
}

export interface BacktestTrade {
  id: number;
  side: StrategySide;
  entryIndex: number;
  exitIndex: number;
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  grossPnl: number;
  pnl: number;
  fees: number;
  spreadCost: number;
  slippageCost: number;
  returnPct: number;
  entryReason: string;
  exitReason: 'signal' | 'stop' | 'target' | 'end';
}

export interface EquityPoint {
  t: number;
  value: number;
}

export interface BacktestResult {
  initialCapital: number;
  endingCapital: number;
  netProfit: number;
  netProfitPct: number;
  grossProfit: number;
  grossLoss: number;
  profitFactor: number;
  winRate: number;
  maxDrawdown: number;
  maxDrawdownPct: number;
  sharpe: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  longTrades: number;
  shortTrades: number;
  averageTrade: number;
  commissionPaid: number;
  spreadCost: number;
  slippageCost: number;
  executionModel: 'next-bar-open' | 'bar-close';
  orders: BacktestOrder[];
  executions: BacktestExecution[];
  events: BacktestEvent[];
  warnings: string[];
  equity: EquityPoint[];
  trades: BacktestTrade[];
}

const emptySignals = (n: number): StrategySignal[] => new Array<StrategySignal>(n);
const finite = (v: number) => Number.isFinite(v);

function crossUp(a: number[], b: number[], i: number) {
  return i > 0 && finite(a[i]) && finite(b[i]) && finite(a[i - 1]) && finite(b[i - 1]) &&
    a[i] > b[i] && a[i - 1] <= b[i - 1];
}

function crossDown(a: number[], b: number[], i: number) {
  return i > 0 && finite(a[i]) && finite(b[i]) && finite(a[i - 1]) && finite(b[i - 1]) &&
    a[i] < b[i] && a[i - 1] >= b[i - 1];
}

function emaSignals(bars: Bars, fast = 9, slow = 21): StrategySignal[] {
  const f = ta.ema(bars.c, fast), s = ta.ema(bars.c, slow), out = emptySignals(bars.c.length);
  for (let i = 1; i < bars.c.length; i++) {
    if (crossUp(f, s, i)) out[i] = { side: 'long' };
    else if (crossDown(f, s, i)) out[i] = { side: 'short' };
  }
  return out;
}

function rsiSignals(bars: Bars, length = 14, oversold = 30, overbought = 70): StrategySignal[] {
  const rsi = ta.rsi(bars.c, length), out = emptySignals(bars.c.length);
  for (let i = 1; i < bars.c.length; i++) {
    if (finite(rsi[i]) && finite(rsi[i - 1]) && rsi[i - 1] >= oversold && rsi[i] < oversold)
      out[i] = { side: 'long' };
    else if (finite(rsi[i]) && finite(rsi[i - 1]) && rsi[i - 1] <= overbought && rsi[i] > overbought)
      out[i] = { side: 'short' };
  }
  return out;
}

function inputNumber(inputs: Record<string, PineLiteral> | undefined, names: string[], fallback: number) {
  for (const name of names) {
    const value = inputs?.[`input:${name}`];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return fallback;
}

function inputBoolean(inputs: Record<string, PineLiteral> | undefined, names: string[], fallback: boolean) {
  for (const name of names) {
    const value = inputs?.[`input:${name}`];
    if (typeof value === 'boolean') return value;
  }
  return fallback;
}

function reversalOptions(inputs?: Record<string, PineLiteral>): PineStrategyOptions {
  return {
    showLevels: inputBoolean(inputs, ['showLevels'], true),
    showCurrent: inputBoolean(inputs, ['showCurrent'], false),
    dojiPercent: inputNumber(inputs, ['dojiPercent', 'dojiPercentOfRange'], 25),
    useDoji: inputBoolean(inputs, ['useDoji'], true),
    useEngulfing: inputBoolean(inputs, ['useEngulfing'], true),
    atrLength: inputNumber(inputs, ['atrLength', 'atrLen'], 14),
    atrBuffer: inputNumber(inputs, ['atrBuffer'], 0.2),
    rewardRisk: inputNumber(inputs, ['rewardRisk', 'riskReward'], 2),
    confirmationBars: inputNumber(inputs, ['confirmationBars', 'confirmBars'], 24),
  };
}

function macdSignals(bars: Bars, fast = 12, slow = 26, signal = 9): StrategySignal[] {
  const m = ta.macd(bars.c, fast, slow, signal), out = emptySignals(bars.c.length);
  for (let i = 1; i < bars.c.length; i++) {
    if (crossUp(m.macd, m.signal, i)) out[i] = { side: 'long' };
    else if (crossDown(m.macd, m.signal, i)) out[i] = { side: 'short' };
  }
  return out;
}

const dailyReversal: StrategyDefinition = {
  id: 'pine:daily-reversal',
  name: 'Daily Level Reversal Signals',
  description: 'The existing Pine signal: sweep of the previous daily level plus doji or engulfing confirmation.',
  source: 'built-in',
  compatible: true,
  signals: (bars, inputs) => pineStrategySignals({ id: 'daily-reversal', name: 'Daily Level Reversal Signals', code: '' }, bars, reversalOptions(inputs)),
};

export const BUILT_IN_STRATEGIES: StrategyDefinition[] = [
  dailyReversal,
  {
    id: 'ema-crossover',
    name: 'EMA Crossover (9 / 21)',
    description: 'Enter when the fast EMA crosses the slow EMA; reverse on the opposite cross.',
    source: 'built-in',
    compatible: true,
    signals: (bars) => emaSignals(bars),
  },
  {
    id: 'rsi-reversal',
    name: 'RSI Reversal (30 / 70)',
    description: 'Buy when RSI crosses below oversold and sell short when it crosses above overbought.',
    source: 'built-in',
    compatible: true,
    signals: (bars) => rsiSignals(bars),
  },
  {
    id: 'macd-crossover',
    name: 'MACD Crossover (12 / 26 / 9)',
    description: 'Enter on MACD and signal-line crosses.',
    source: 'built-in',
    compatible: true,
    signals: (bars) => macdSignals(bars),
  },
];

function pineAdapter(source: PineSource): StrategyDefinition {
  const text = `${source.name} ${source.code}`;
  const metadata = parsePine(source.code);
  if (/daily\s+level\s+reversal\s+signals/i.test(text)) {
    return {
      id: `pine:${source.id}`, name: source.name || 'Daily Level Reversal Signals',
      description: 'Pine adapter for previous-day liquidity sweeps with candle confirmation.',
      source: 'pine', compatible: true, metadata, script: source,
       signals: (bars, inputs) => pineStrategySignals(source, bars, reversalOptions(inputs)),
    };
  }
  if (/\bmacd\b/i.test(text)) {
    return {
      id: `pine:${source.id}`, name: source.name || 'MACD strategy',
      description: 'Recognized MACD crossover adapter (12 / 26 / 9).',
      source: 'pine', compatible: true, metadata, script: source,
      signals: (bars, inputs) => macdSignals(bars,
        inputNumber(inputs, ['fast', 'fastLength'], 12),
        inputNumber(inputs, ['slow', 'slowLength'], 26),
        inputNumber(inputs, ['signal', 'signalLength'], 9)),
    };
  }
  if (/\brsi\b/i.test(text) && /(oversold|overbought|70|30)/i.test(text)) {
    return {
      id: `pine:${source.id}`, name: source.name || 'RSI strategy',
      description: 'Recognized RSI threshold adapter (30 / 70).',
      source: 'pine', compatible: true, metadata, script: source,
      signals: (bars, inputs) => rsiSignals(bars, inputNumber(inputs, ['length', 'rsiLength'], 14),
        inputNumber(inputs, ['oversold'], 30), inputNumber(inputs, ['overbought'], 70)),
    };
  }
  if (/\bema\b/i.test(text) && /(crossover|crossunder|cross)/i.test(text)) {
    return {
      id: `pine:${source.id}`, name: source.name || 'EMA crossover strategy',
      description: 'Recognized EMA crossover adapter (9 / 21).',
      source: 'pine', compatible: true, metadata, script: source,
      signals: (bars, inputs) => emaSignals(bars, inputNumber(inputs, ['fast', 'fastLength'], 9), inputNumber(inputs, ['slow', 'slowLength'], 21)),
    };
  }
  return {
    id: `pine:${source.id}`, name: source.name || 'Untitled Pine script',
    description: 'This script is saved, but its signal is not supported by the safe strategy adapter yet.',
    source: 'pine', compatible: false, metadata, script: source, signals: (bars) => emptySignals(bars.c.length),
  };
}

export function strategyCatalog(scripts: PineSource[] = []): StrategyDefinition[] {
  const out = [...BUILT_IN_STRATEGIES];
  for (const script of scripts) {
    if (parsePine(script.code).kind !== 'strategy') continue;
    const strategy = pineAdapter(script);
    if (!out.some((item) => item.id === strategy.id)) out.push(strategy);
  }
  return out;
}

interface Position {
  side: StrategySide;
  entryIndex: number;
  entryTime: number;
  entryPrice: number;
  quantity: number;
  stop?: number;
  target?: number;
  entryFee: number;
  entryRawPrice: number;
  entrySpreadCost: number;
  entrySlippageCost: number;
  entryOrderId: number;
}

const pct = (v: number, fallback = 0) => finite(v) ? Math.max(0, v) : fallback;

export function runBacktest(bars: Bars, strategy: StrategyDefinition, raw: BacktestConfig): BacktestResult {
  const config: BacktestConfig = {
    ...raw,
    initialCapital: Math.max(0.01, pct(raw.initialCapital, 10000)),
    positionSizePct: Math.min(100, pct(raw.positionSizePct, 100)),
    commissionPct: pct(raw.commissionPct),
    slippagePct: pct(raw.slippagePct),
    stopLossPct: pct(raw.stopLossPct),
    takeProfitPct: pct(raw.takeProfitPct),
    spreadPct: pct(raw.spreadPct ?? 0),
  };
  const n = bars.c.length;
  const signals = strategy.signals(bars, config.inputOverrides);
  let cash = config.initialCapital;
  let position: Position | undefined;
  let tradeId = 0;
  const trades: BacktestTrade[] = [];
  const orders: BacktestOrder[] = [], executions: BacktestExecution[] = [], events: BacktestEvent[] = [];
  const warnings: string[] = [];
  let orderId = 0, executionId = 0;
  const executionModel = config.executionModel ?? 'next-bar-open';
  if (n < 2) warnings.push('At least two candles are required for next-bar execution.');
  if (!strategy.compatible) warnings.push('The selected script is not executable by the safe strategy adapter.');
  const equity: EquityPoint[] = [];
  let peak = cash, maxDrawdown = 0, maxDrawdownPct = 0;
  const from = config.from;
  const to = config.to;
  const start = from == null ? 0 : Math.max(0, bars.t.findIndex((t) => t >= from));
  const first = start < 0 ? n : start;
  const last = to == null ? n - 1 : Math.min(n - 1, Math.max(0, bars.t.findLastIndex((t) => t <= to)));
  const end = to == null ? n - 1 : Math.max(first, last);
  const event = (type: BacktestEventType, i: number, message: string, ids: { orderId?: number; tradeId?: number } = {}) => {
    if (i >= 0 && i < n) events.push({ type, index: i, time: bars.t[i], message, ...ids });
  };
  const createOrder = (i: number, type: BacktestOrder['type'], side: StrategySide, quantity: number, reason: string) => {
    const order: BacktestOrder = { id: ++orderId, type, side, quantity, submittedIndex: i, status: 'filled', reason };
    orders.push(order);
    event('order-submitted', i, `${type} ${side} order submitted`, { orderId: order.id });
    return order;
  };

  const markedEquity = (price: number) => {
    if (!position) return cash;
    const gross = (price - position.entryPrice) * position.quantity * (position.side === 'long' ? 1 : -1);
    return cash + gross - position.entryFee;
  };
  const recordEquity = (i: number) => {
    const value = markedEquity(bars.c[i]);
    equity.push({ t: bars.t[i], value });
    peak = Math.max(peak, value);
    maxDrawdown = Math.max(maxDrawdown, peak - value);
    maxDrawdownPct = Math.max(maxDrawdownPct, peak ? ((peak - value) / peak) * 100 : 0);
  };
  const closePosition = (i: number, rawPrice: number, reason: BacktestTrade['exitReason']) => {
    if (!position) return;
    const slip = config.slippagePct / 100;
    const spread = (config.spreadPct ?? 0) / 200;
    const exitPrice = position.side === 'long'
      ? rawPrice * (1 - slip - spread)
      : rawPrice * (1 + slip + spread);
    const exitFee = Math.abs(exitPrice * position.quantity) * config.commissionPct / 100;
    const exitSpreadCost = Math.abs(rawPrice * spread * position.quantity);
    const exitSlippageCost = Math.abs(rawPrice * slip * position.quantity);
    const gross = (exitPrice - position.entryPrice) * position.quantity * (position.side === 'long' ? 1 : -1);
    const fees = position.entryFee + exitFee;
    const spreadCost = position.entrySpreadCost + exitSpreadCost;
    const slippageCost = position.entrySlippageCost + exitSlippageCost;
    const pnl = gross - fees;
    const order = createOrder(i, 'market-exit', position.side, position.quantity, reason);
    order.filledIndex = i;
    executions.push({ id: ++executionId, orderId: order.id, index: i, time: bars.t[i], side: position.side, quantity: position.quantity, price: exitPrice, commission: exitFee });
    event('order-filled', i, `Exit filled at ${exitPrice}`, { orderId: order.id });
    cash += pnl;
    const trade = {
      id: ++tradeId, side: position.side, entryIndex: position.entryIndex, exitIndex: i,
      entryTime: position.entryTime, exitTime: bars.t[i], entryPrice: position.entryPrice, exitPrice,
      quantity: position.quantity, grossPnl: gross, pnl, fees, spreadCost, slippageCost,
      returnPct: position.entryPrice && position.quantity ? (pnl / (position.entryPrice * position.quantity)) * 100 : 0,
      entryReason: 'signal', exitReason: reason,
    } satisfies BacktestTrade;
    trades.push(trade);
    event('position-closed', i, `Position closed with ${pnl.toFixed(2)} P&L`, { orderId: order.id, tradeId: trade.id });
    position = undefined;
  };
  const openPosition = (i: number, side: StrategySide) => {
    const slip = config.slippagePct / 100;
    const spread = (config.spreadPct ?? 0) / 200;
    const entryRawPrice = executionModel === 'bar-close' ? bars.c[i] : bars.o[i];
    const entryPrice = side === 'long' ? entryRawPrice * (1 + slip + spread) : entryRawPrice * (1 - slip - spread);
    const quantity = (cash * config.positionSizePct / 100) / Math.max(entryPrice, Number.EPSILON);
    if (!finite(quantity) || quantity <= 0) return;
    const entryFee = Math.abs(entryPrice * quantity) * config.commissionPct / 100;
    const entrySpreadCost = Math.abs(entryRawPrice * spread * quantity);
    const entrySlippageCost = Math.abs(entryRawPrice * slip * quantity);
    const order = createOrder(i, 'market-entry', side, quantity, 'signal');
    order.filledIndex = i;
    executions.push({ id: ++executionId, orderId: order.id, index: i, time: bars.t[i], side, quantity, price: entryPrice, commission: entryFee });
    event('order-filled', i, `Entry filled at ${entryPrice}`, { orderId: order.id });
    position = {
      side, entryIndex: i, entryTime: bars.t[i], entryPrice, quantity, entryFee, entryRawPrice,
      entrySpreadCost, entrySlippageCost, entryOrderId: order.id,
      stop: config.stopLossPct ? entryPrice * (side === 'long' ? 1 - config.stopLossPct / 100 : 1 + config.stopLossPct / 100) : undefined,
      target: config.takeProfitPct ? entryPrice * (side === 'long' ? 1 + config.takeProfitPct / 100 : 1 - config.takeProfitPct / 100) : undefined,
    };
    event('position-opened', i, `${side} position opened`, { orderId: order.id });
  };

  for (let i = first; i <= end; i++) {
    event('candle-open', i, 'Candle processed');
    event('strategy-evaluation', i, 'Strategy evaluated');
    if (position) {
      const stopped = position.stop != null && (position.side === 'long' ? bars.l[i] <= position.stop : bars.h[i] >= position.stop);
      const targeted = position.target != null && (position.side === 'long' ? bars.h[i] >= position.target : bars.l[i] <= position.target);
      // If both levels are inside one OHLC bar, stop first is the conservative assumption.
      if (stopped) closePosition(i, position.stop!, 'stop');
      else if (targeted) closePosition(i, position.target!, 'target');
      else {
        const signal = signals[i];
        if (signal && ((signal.side === 'long' && position.side === 'short') || (signal.side === 'short' && position.side === 'long')))
          closePosition(i, bars.c[i], 'signal');
      }
    }

    const signalIndex = executionModel === 'bar-close' ? i : i - 1;
    if (!position && signalIndex >= first) {
      const signal = signals[signalIndex];
      if (signal && ((signal.side === 'long' && config.allowLong) || (signal.side === 'short' && config.allowShort))) openPosition(i, signal.side);
    }
    recordEquity(i);
    event('equity-update', i, `Equity ${markedEquity(bars.c[i]).toFixed(2)}`);
  }
  if (position) closePosition(end, bars.c[end], 'end');
  if (equity.length) equity[equity.length - 1] = { t: bars.t[end], value: cash };

  const grossProfit = trades.reduce((sum, trade) => sum + (trade.pnl > 0 ? trade.pnl : 0), 0);
  const grossLoss = trades.reduce((sum, trade) => sum + (trade.pnl < 0 ? -trade.pnl : 0), 0);
  const commissionPaid = trades.reduce((sum, trade) => sum + trade.fees, 0);
  const spreadCost = trades.reduce((sum, trade) => sum + trade.spreadCost, 0);
  const slippageCost = trades.reduce((sum, trade) => sum + trade.slippageCost, 0);
  const wins = trades.filter((trade) => trade.pnl > 0).length;
  const returns = trades.map((trade) => trade.returnPct / 100);
  const avg = returns.length ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
  const variance = returns.length > 1 ? returns.reduce((sum, value) => sum + (value - avg) ** 2, 0) / (returns.length - 1) : 0;
  const sharpe = variance > 0 ? (avg / Math.sqrt(variance)) * Math.sqrt(252) : 0;
  const netProfit = cash - config.initialCapital;
  event('backtest-completed', end, `Backtest completed with ${trades.length} closed trades`);
  return {
    initialCapital: config.initialCapital, endingCapital: cash, netProfit,
    netProfitPct: config.initialCapital ? (netProfit / config.initialCapital) * 100 : 0,
    grossProfit, grossLoss, profitFactor: grossLoss ? grossProfit / grossLoss : grossProfit ? Infinity : 0,
    winRate: trades.length ? (wins / trades.length) * 100 : 0, maxDrawdown, maxDrawdownPct, sharpe,
    totalTrades: trades.length, winningTrades: wins, losingTrades: trades.length - wins,
    longTrades: trades.filter((trade) => trade.side === 'long').length,
    shortTrades: trades.filter((trade) => trade.side === 'short').length,
    averageTrade: trades.length ? netProfit / trades.length : 0,
    commissionPaid, spreadCost, slippageCost, executionModel, orders, executions, events, warnings, equity, trades,
  };
}
