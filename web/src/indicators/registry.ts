// Indicator registry: each entry declares its inputs, plots and a pure compute() over the bars on the chart.
// The chart passes only the bars that are visible to the user (in replay: up to the replay bar), so no
// indicator can see future data.
import * as ta from './ta.ts';

export interface Bars { t: number[]; o: number[]; h: number[]; l: number[]; c: number[] }
export type Source = 'open' | 'high' | 'low' | 'close' | 'hl2' | 'hlc3' | 'ohlc4';
export const SOURCES: Source[] = ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'];
export type InputVal = number | string | boolean;
export interface InputDef { key: string; label: string; type: 'int' | 'float' | 'source' | 'bool'; def: InputVal; min?: number; max?: number; step?: number }
// colorDown: histogram bars below 0, or (with dirKey) the line where compute()'s dirKey array is -1; the line breaks where it flips.
export interface PlotDef { key: string; label: string; color: string; colorDown?: string; kind?: 'line' | 'histogram' | 'points'; dirKey?: string }
export interface IndicatorDef {
  id: string; name: string; short: string; category: string; overlay: boolean;
  inputs: InputDef[]; plots: PlotDef[]; levels?: number[];
  compute(b: Bars, i: Record<string, InputVal>): Record<string, number[]>;
}

export function source(b: Bars, s: InputVal): number[] {
  switch (s) {
    case 'open': return b.o;
    case 'high': return b.h;
    case 'low': return b.l;
    case 'hl2': return b.h.map((h, i) => (h + b.l[i]) / 2);
    case 'hlc3': return b.h.map((h, i) => (h + b.l[i] + b.c[i]) / 3);
    case 'ohlc4': return b.o.map((o, i) => (o + b.h[i] + b.l[i] + b.c[i]) / 4);
    default: return b.c;
  }
}

const len = (def: number, label = 'Length'): InputDef => ({ key: 'len', label, type: 'int', def, min: 1, max: 1000 });
const src: InputDef = { key: 'src', label: 'Source', type: 'source', def: 'close' };
const n = (v: InputVal) => Number(v);

function ma(id: string, name: string, f: (s: number[], l: number) => number[], color: string, def = 20): IndicatorDef {
  return { id, name, short: id.toUpperCase(), category: 'Moving averages', overlay: true, inputs: [len(def), src],
    plots: [{ key: 'v', label: id.toUpperCase(), color }], compute: (b, i) => ({ v: f(source(b, i.src), n(i.len)) }) };
}

export const INDICATORS: IndicatorDef[] = [
  ma('sma', 'Simple Moving Average', ta.sma, '#2962ff'),
  ma('ema', 'Exponential Moving Average', ta.ema, '#ff9800'),
  ma('wma', 'Weighted Moving Average', ta.wma, '#9c27b0'),
  ma('hma', 'Hull Moving Average', ta.hma, '#00bcd4'),
  ma('dema', 'Double EMA', ta.dema, '#e91e63'),
  ma('tema', 'Triple EMA', ta.tema, '#4caf50'),
  ma('rma', 'Smoothed Moving Average (RMA)', ta.rma, '#795548', 14),
  {
    id: 'bb', name: 'Bollinger Bands', short: 'BB', category: 'Volatility', overlay: true,
    inputs: [len(20), src, { key: 'mult', label: 'StdDev', type: 'float', def: 2, min: 0.1, step: 0.1 }],
    plots: [{ key: 'basis', label: 'Basis', color: '#ff6d00' }, { key: 'upper', label: 'Upper', color: '#2962ff' }, { key: 'lower', label: 'Lower', color: '#2962ff' }],
    compute: (b, i) => {
      const s = source(b, i.src), basis = ta.sma(s, n(i.len)), dev = ta.stdev(s, n(i.len));
      return { basis, upper: basis.map((v, k) => v + n(i.mult) * dev[k]), lower: basis.map((v, k) => v - n(i.mult) * dev[k]) };
    },
  },
  {
    id: 'kc', name: 'Keltner Channels', short: 'KC', category: 'Volatility', overlay: true,
    inputs: [len(20), { key: 'mult', label: 'Multiplier', type: 'float', def: 2, min: 0.1, step: 0.1 }, { key: 'atr', label: 'ATR length', type: 'int', def: 10, min: 1 }],
    plots: [{ key: 'basis', label: 'Basis', color: '#2962ff' }, { key: 'upper', label: 'Upper', color: '#2962ff' }, { key: 'lower', label: 'Lower', color: '#2962ff' }],
    compute: (b, i) => {
      const basis = ta.ema(b.c, n(i.len)), a = ta.atr(b.h, b.l, b.c, n(i.atr));
      return { basis, upper: basis.map((v, k) => v + n(i.mult) * a[k]), lower: basis.map((v, k) => v - n(i.mult) * a[k]) };
    },
  },
  {
    id: 'dc', name: 'Donchian Channels', short: 'DC', category: 'Volatility', overlay: true, inputs: [len(20)],
    plots: [{ key: 'upper', label: 'Upper', color: '#2962ff' }, { key: 'basis', label: 'Basis', color: '#ff6d00' }, { key: 'lower', label: 'Lower', color: '#2962ff' }],
    compute: (b, i) => {
      const u = ta.highest(b.h, n(i.len)), l = ta.lowest(b.l, n(i.len));
      return { upper: u, lower: l, basis: u.map((v, k) => (v + l[k]) / 2) };
    },
  },
  {
    id: 'supertrend', name: 'Supertrend', short: 'Supertrend', category: 'Trend', overlay: true,
    inputs: [{ key: 'atr', label: 'ATR length', type: 'int', def: 10, min: 1 }, { key: 'factor', label: 'Factor', type: 'float', def: 3, min: 0.1, step: 0.1 }],
    plots: [{ key: 'line', label: 'Supertrend', color: '#26a69a', colorDown: '#ef5350', dirKey: 'dir' }],
    compute: (b, i) => ta.supertrend(b.h, b.l, b.c, n(i.factor), n(i.atr)),
  },
  {
    id: 'psar', name: 'Parabolic SAR', short: 'SAR', category: 'Trend', overlay: true,
    inputs: [{ key: 'start', label: 'Start', type: 'float', def: 0.02, step: 0.01 }, { key: 'inc', label: 'Increment', type: 'float', def: 0.02, step: 0.01 },
             { key: 'max', label: 'Maximum', type: 'float', def: 0.2, step: 0.01 }],
    plots: [{ key: 'v', label: 'SAR', color: '#2962ff', kind: 'points' }],
    compute: (b, i) => ({ v: ta.psar(b.h, b.l, n(i.start), n(i.inc), n(i.max)) }),
  },
  {
    id: 'rsi', name: 'Relative Strength Index', short: 'RSI', category: 'Momentum', overlay: false, inputs: [len(14), src],
    plots: [{ key: 'v', label: 'RSI', color: '#7e57c2' }], levels: [70, 50, 30],
    compute: (b, i) => ({ v: ta.rsi(source(b, i.src), n(i.len)) }),
  },
  {
    id: 'macd', name: 'MACD', short: 'MACD', category: 'Momentum', overlay: false,
    inputs: [{ key: 'fast', label: 'Fast length', type: 'int', def: 12, min: 1 }, { key: 'slow', label: 'Slow length', type: 'int', def: 26, min: 1 },
             { key: 'signal', label: 'Signal length', type: 'int', def: 9, min: 1 }, src],
    plots: [{ key: 'hist', label: 'Histogram', color: '#26a69a', colorDown: '#ef5350', kind: 'histogram' },
            { key: 'macd', label: 'MACD', color: '#2962ff' }, { key: 'signal', label: 'Signal', color: '#ff6d00' }],
    levels: [0],
    compute: (b, i) => ta.macd(source(b, i.src), n(i.fast), n(i.slow), n(i.signal)),
  },
  {
    id: 'stoch', name: 'Stochastic', short: 'Stoch', category: 'Momentum', overlay: false,
    inputs: [{ key: 'k', label: '%K length', type: 'int', def: 14, min: 1 }, { key: 'sk', label: '%K smoothing', type: 'int', def: 1, min: 1 },
             { key: 'd', label: '%D smoothing', type: 'int', def: 3, min: 1 }],
    plots: [{ key: 'k', label: '%K', color: '#2962ff' }, { key: 'd', label: '%D', color: '#ff6d00' }], levels: [80, 20],
    compute: (b, i) => {
      const k = ta.sma(ta.stochRaw(b.c, b.h, b.l, n(i.k)), n(i.sk));
      return { k, d: ta.sma(k, n(i.d)) };
    },
  },
  {
    id: 'stochrsi', name: 'Stochastic RSI', short: 'Stoch RSI', category: 'Momentum', overlay: false,
    inputs: [{ key: 'rsi', label: 'RSI length', type: 'int', def: 14, min: 1 }, { key: 'st', label: 'Stochastic length', type: 'int', def: 14, min: 1 },
             { key: 'k', label: 'K', type: 'int', def: 3, min: 1 }, { key: 'd', label: 'D', type: 'int', def: 3, min: 1 }, src],
    plots: [{ key: 'k', label: 'K', color: '#2962ff' }, { key: 'd', label: 'D', color: '#ff6d00' }], levels: [80, 20],
    compute: (b, i) => {
      const r = ta.rsi(source(b, i.src), n(i.rsi)), k = ta.sma(ta.stochRaw(r, r, r, n(i.st)), n(i.k));
      return { k, d: ta.sma(k, n(i.d)) };
    },
  },
  {
    id: 'cci', name: 'Commodity Channel Index', short: 'CCI', category: 'Momentum', overlay: false, inputs: [len(20)],
    plots: [{ key: 'v', label: 'CCI', color: '#2962ff' }], levels: [100, 0, -100],
    compute: (b, i) => ({ v: ta.cci(b.h, b.l, b.c, n(i.len)) }),
  },
  {
    id: 'willr', name: 'Williams %R', short: '%R', category: 'Momentum', overlay: false, inputs: [len(14)],
    plots: [{ key: 'v', label: '%R', color: '#7e57c2' }], levels: [-20, -80],
    compute: (b, i) => ({ v: ta.stochRaw(b.c, b.h, b.l, n(i.len)).map((v) => v - 100) }),
  },
  {
    id: 'roc', name: 'Rate of Change', short: 'ROC', category: 'Momentum', overlay: false, inputs: [len(9), src],
    plots: [{ key: 'v', label: 'ROC', color: '#2962ff' }], levels: [0],
    compute: (b, i) => { const s = source(b, i.src), L = n(i.len); return { v: s.map((v, k) => (k >= L ? (100 * (v - s[k - L])) / s[k - L] : NaN)) }; },
  },
  {
    id: 'mom', name: 'Momentum', short: 'Mom', category: 'Momentum', overlay: false, inputs: [len(10), src],
    plots: [{ key: 'v', label: 'Mom', color: '#2962ff' }], levels: [0],
    compute: (b, i) => ({ v: ta.change(source(b, i.src), n(i.len)) }),
  },
  {
    id: 'ao', name: 'Awesome Oscillator', short: 'AO', category: 'Oscillators', overlay: false, inputs: [],
    plots: [{ key: 'v', label: 'AO', color: '#26a69a', colorDown: '#ef5350', kind: 'histogram' }],
    compute: (b) => { const m = source(b, 'hl2'), f = ta.sma(m, 5), s = ta.sma(m, 34); return { v: f.map((v, k) => v - s[k]) }; },
  },
  {
    id: 'adx', name: 'ADX / DMI', short: 'DMI', category: 'Trend', overlay: false,
    inputs: [len(14, 'DI length'), { key: 'adx', label: 'ADX smoothing', type: 'int', def: 14, min: 1 }],
    plots: [{ key: 'adx', label: 'ADX', color: '#f23645' }, { key: 'plus', label: '+DI', color: '#2962ff' }, { key: 'minus', label: '-DI', color: '#ff6d00' }],
    compute: (b, i) => ta.dmi(b.h, b.l, b.c, n(i.len), n(i.adx)),
  },
  {
    id: 'atr', name: 'Average True Range', short: 'ATR', category: 'Volatility', overlay: false, inputs: [len(14)],
    plots: [{ key: 'v', label: 'ATR', color: '#b71c1c' }],
    compute: (b, i) => ({ v: ta.atr(b.h, b.l, b.c, n(i.len)) }),
  },
  {
    id: 'stdev', name: 'Standard Deviation', short: 'StdDev', category: 'Volatility', overlay: false, inputs: [len(20), src],
    plots: [{ key: 'v', label: 'StdDev', color: '#2962ff' }],
    compute: (b, i) => ({ v: ta.stdev(source(b, i.src), n(i.len)) }),
  },
];

export const BY_ID: Record<string, IndicatorDef> = Object.fromEntries(INDICATORS.map((d) => [d.id, d]));
export const CATEGORIES = [...new Set(INDICATORS.map((d) => d.category))];

export function defaultInputs(def: IndicatorDef): Record<string, InputVal> {
  return Object.fromEntries(def.inputs.map((i) => [i.key, i.def]));
}
