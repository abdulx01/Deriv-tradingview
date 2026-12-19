import type { Bars, IndicatorDef, InputVal } from '../indicators/registry.ts';
import type { PineScript } from './model.ts';

export type PineSource = Pick<PineScript, 'id' | 'name' | 'code'>;

export interface PineSignalBox {
  start: number;
  end: number;
  top: number;
  bottom: number;
  fill: string;
  border: string;
  text: string;
}

export type PineStrategySignal = { side: 'long' | 'short' };
export interface PineTradePlan {
  index: number;
  side: 'long' | 'short';
  entry: number;
  stop: number;
  risk: number;
}
export interface PineStrategyOptions {
  showLevels?: boolean;
  showCurrent?: boolean;
  dojiPercent?: number;
  useDoji?: boolean;
  useEngulfing?: boolean;
  atrLength?: number;
  atrBuffer?: number;
  rewardRisk?: number;
  confirmationBars?: number;
  boxBars?: number;
  maxSignals?: number;
}

interface DailyData {
  days: string[];
  dayAt: string[];
  high: Map<string, number>;
  low: Map<string, number>;
  runningHigh: number[];
  runningLow: number[];
}

function dailyData(bars: Bars): DailyData {
  const days: string[] = [], dayAt: string[] = [];
  const high = new Map<string, number>(), low = new Map<string, number>();
  const runningHigh: number[] = [], runningLow: number[] = [];
  let day = '', hi = NaN, lo = NaN;
  for (let i = 0; i < bars.t.length; i++) {
    const next = new Date(bars.t[i] * 1000).toISOString().slice(0, 10);
    if (next !== day) {
      day = next;
      days.push(day);
      hi = bars.h[i];
      lo = bars.l[i];
    } else {
      hi = Math.max(hi, bars.h[i]);
      lo = Math.min(lo, bars.l[i]);
    }
    dayAt.push(day);
    high.set(day, hi);
    low.set(day, lo);
    runningHigh.push(hi);
    runningLow.push(lo);
  }
  return { days, dayAt, high, low, runningHigh, runningLow };
}

function dailyHighLowPlots(bars: Bars): Record<string, number[]> {
  const d = dailyData(bars);
  const latest = d.days[d.days.length - 1], previous = d.days[d.days.length - 2];
  const currentHigh = d.runningHigh.slice(), currentLow = d.runningLow.slice();
  const previousHigh = bars.t.map(() => NaN), previousLow = bars.t.map(() => NaN);
  for (let i = 0; i < bars.t.length; i++) {
    const key = d.dayAt[i];
    if (key !== latest) {
      currentHigh[i] = NaN;
      currentLow[i] = NaN;
    }
    if ((key === latest || key === previous) && previous) {
      previousHigh[i] = d.high.get(previous) ?? NaN;
      previousLow[i] = d.low.get(previous) ?? NaN;
    }
  }
  return { currentHigh, currentLow, previousHigh, previousLow };
}

function reversalData(bars: Bars, options: PineStrategyOptions = {}): { plots: Record<string, number[]>; boxes: PineSignalBox[]; plans: (PineTradePlan | undefined)[] } {
  const d = dailyData(bars);
  const previousHigh = bars.t.map(() => NaN), previousLow = bars.t.map(() => NaN);
  const currentHigh = bars.t.map(() => NaN), currentLow = bars.t.map(() => NaN);
  const long = bars.t.map(() => NaN), short = bars.t.map(() => NaN);
  const plans: (PineTradePlan | undefined)[] = bars.t.map(() => undefined);
  const atr: number[] = [], signals: PineSignalBox[][] = [];
  const latest = d.days[d.days.length - 1], previous = d.days[d.days.length - 2];
  const period = Math.max(1, Math.round(options.atrLength ?? 14));
  const buffer = options.atrBuffer ?? 0.2;
  const rewardRisk = options.rewardRisk ?? 2, dojiPercent = options.dojiPercent ?? 25;
  const useDoji = options.useDoji ?? true, useEngulfing = options.useEngulfing ?? true;
  const confirmationBars = Math.max(0, Math.round(options.confirmationBars ?? 24));
  const width = Math.max(2, Math.round(options.boxBars ?? 12));
  const showLevels = options.showLevels ?? true, showCurrent = options.showCurrent ?? false;
  let trSum = 0;
  let pendingLow: { index: number; level: number } | undefined;
  let pendingHigh: { index: number; level: number } | undefined;
  let pendingDay = '';

  for (let i = 0; i < bars.t.length; i++) {
    const key = d.dayAt[i], dayIndex = d.days.indexOf(key);
    const prev = dayIndex > 0 ? d.days[dayIndex - 1] : undefined;
    if (key !== pendingDay) {
      pendingDay = key;
      pendingLow = undefined;
      pendingHigh = undefined;
    }
    if ((key === latest || key === previous) && previous && showLevels) {
      previousHigh[i] = d.high.get(previous) ?? NaN;
      previousLow[i] = d.low.get(previous) ?? NaN;
    }
    if (key === latest && showCurrent) {
      currentHigh[i] = d.runningHigh[i];
      currentLow[i] = d.runningLow[i];
    }

    const tr = i ? Math.max(bars.h[i] - bars.l[i], Math.abs(bars.h[i] - bars.c[i - 1]), Math.abs(bars.l[i] - bars.c[i - 1])) : bars.h[i] - bars.l[i];
    trSum += tr;
    if (i >= period) trSum -= Math.max(bars.h[i - period] - bars.l[i - period],
      Math.abs(bars.h[i - period] - bars.c[i - period - 1] || 0),
      Math.abs(bars.l[i - period] - bars.c[i - period - 1] || 0));
    atr[i] = i >= period - 1 ? trSum / period : NaN;

    if (!prev || !Number.isFinite(atr[i]) || i === 0) continue;
    const range = bars.h[i] - bars.l[i], body = Math.abs(bars.c[i] - bars.o[i]);
    const doji = range > 0 && body <= range * (dojiPercent / 100);
    const bullishDoji = doji && bars.c[i] >= bars.l[i] + range * 0.55;
    const bearishDoji = doji && bars.c[i] <= bars.l[i] + range * 0.45;
    const bullishEngulf = bars.c[i] > bars.o[i] && bars.c[i - 1] < bars.o[i - 1] &&
      bars.o[i] <= bars.c[i - 1] && bars.c[i] >= bars.o[i - 1];
    const bearishEngulf = bars.c[i] < bars.o[i] && bars.c[i - 1] > bars.o[i - 1] &&
      bars.o[i] >= bars.c[i - 1] && bars.c[i] <= bars.o[i - 1];
    const prevHigh = d.high.get(prev) ?? NaN, prevLow = d.low.get(prev) ?? NaN;
    const bullishConfirmation = (useDoji && bullishDoji) || (useEngulfing && bullishEngulf);
    const bearishConfirmation = (useDoji && bearishDoji) || (useEngulfing && bearishEngulf);
    if (Number.isFinite(prevLow) && bars.l[i] <= prevLow) pendingLow = { index: i, level: prevLow };
    if (Number.isFinite(prevHigh) && bars.h[i] >= prevHigh) pendingHigh = { index: i, level: prevHigh };
    if (pendingLow && i - pendingLow.index > confirmationBars) pendingLow = undefined;
    if (pendingHigh && i - pendingHigh.index > confirmationBars) pendingHigh = undefined;
    const isLong = !!pendingLow && bars.c[i] > pendingLow.level && bullishConfirmation;
    const isShort = !!pendingHigh && bars.c[i] < pendingHigh.level && bearishConfirmation;
    const right = bars.t[i] + (bars.t[i] - (bars.t[i - 1] ?? bars.t[i] - 3600)) * width;

    if (isLong) {
      long[i] = bars.l[i];
      pendingLow = undefined;
      const entry = bars.c[i], stop = bars.l[i] - atr[i] * buffer;
      const risk = Math.max(entry - stop, 1e-9), target = entry + risk * rewardRisk;
      plans[i] = { index: i, side: 'long', entry, stop, risk };
      signals.push([
        { start: bars.t[i], end: right, top: target, bottom: entry, fill: 'rgba(38,166,154,.18)', border: 'rgba(38,166,154,.75)', text: 'LONG · TP' },
        { start: bars.t[i], end: right, top: entry, bottom: stop, fill: 'rgba(239,83,80,.18)', border: 'rgba(239,83,80,.75)', text: 'SL' },
      ]);
    } else if (isShort) {
      short[i] = bars.h[i];
      pendingHigh = undefined;
      const entry = bars.c[i], stop = bars.h[i] + atr[i] * buffer;
      const risk = Math.max(stop - entry, 1e-9), target = entry - risk * rewardRisk;
      plans[i] = { index: i, side: 'short', entry, stop, risk };
      signals.push([
        { start: bars.t[i], end: right, top: entry, bottom: target, fill: 'rgba(38,166,154,.18)', border: 'rgba(38,166,154,.75)', text: 'SHORT · TP' },
        { start: bars.t[i], end: right, top: stop, bottom: entry, fill: 'rgba(239,83,80,.18)', border: 'rgba(239,83,80,.75)', text: 'SL' },
      ]);
    }
  }
  return {
    plots: { currentHigh, currentLow, previousHigh, previousLow, long, short },
    plans,
    boxes: signals.slice(-(Math.max(1, Math.round(options.maxSignals ?? 10)))).flat(),
  };
}

/**
 * Pine runs in a deliberately small, safe adapter layer. Add supported Pine
 * patterns here rather than evaluating user-authored JavaScript in the page.
 */
export function pineIndicator(script: PineSource): IndicatorDef | undefined {
  const text = `${script.name} ${script.code}`;
  const reversal = /daily\s+level\s+reversal\s+signals/i.test(text);
  const levels = /daily\s+high\s*(?:&|and)\s*low/i.test(text);
  if (!reversal && !levels) return undefined;
  if (reversal) {
    const number = (value: InputVal, fallback: number) => Number.isFinite(Number(value)) ? Number(value) : fallback;
    const bool = (value: InputVal, fallback: boolean) => typeof value === 'boolean' ? value : fallback;
    return {
      id: `pine:${script.id}`, name: script.name || 'Daily Level Reversal Signals', short: 'Daily Reversal',
      category: 'Pine scripts', overlay: true,
      inputs: [
        { key: 'showLevels', label: 'Show previous daily levels', type: 'bool', def: true },
        { key: 'showCurrent', label: 'Show current daily levels', type: 'bool', def: false },
        { key: 'useDoji', label: 'Use doji confirmation', type: 'bool', def: true },
        { key: 'useEngulfing', label: 'Use engulfing confirmation', type: 'bool', def: true },
        { key: 'dojiPercent', label: 'Doji body % of range', type: 'float', def: 25, min: 1, max: 80, step: 1 },
        { key: 'atrLength', label: 'ATR length', type: 'int', def: 14, min: 1, max: 1000 },
        { key: 'atrBuffer', label: 'ATR stop buffer', type: 'float', def: 0.2, min: 0, step: 0.05 },
        { key: 'rewardRisk', label: 'Reward / risk', type: 'float', def: 2, min: 0.25, step: 0.25 },
        { key: 'confirmationBars', label: 'Confirmation window (bars)', type: 'int', def: 24, min: 0, max: 48 },
        { key: 'boxBars', label: 'Signal box width (bars)', type: 'int', def: 12, min: 2, max: 100 },
        { key: 'maxSignals', label: 'Keep recent signals', type: 'int', def: 10, min: 1, max: 50 },
      ],
      plots: [
        { key: 'currentHigh', label: 'Current daily high', color: '#ff9800' },
        { key: 'currentLow', label: 'Current daily low', color: '#ff9800' },
        { key: 'previousHigh', label: 'Previous daily high', color: '#ef5350' },
        { key: 'previousLow', label: 'Previous daily low', color: '#26a69a' },
        { key: 'long', label: 'Long signal', color: '#26a69a', kind: 'points' },
        { key: 'short', label: 'Short signal', color: '#ef5350', kind: 'points' },
      ],
      compute: (bars, inputs) => reversalData(bars, {
        showLevels: bool(inputs.showLevels, true),
        showCurrent: bool(inputs.showCurrent, false),
        useDoji: bool(inputs.useDoji, true),
        useEngulfing: bool(inputs.useEngulfing, true),
        dojiPercent: number(inputs.dojiPercent, 25),
        atrLength: number(inputs.atrLength, 14),
        atrBuffer: number(inputs.atrBuffer, 0.2),
        rewardRisk: number(inputs.rewardRisk, 2),
        confirmationBars: number(inputs.confirmationBars, 24),
        boxBars: number(inputs.boxBars, 12),
        maxSignals: number(inputs.maxSignals, 10),
      }).plots,
    };
  }
  return {
    id: `pine:${script.id}`, name: script.name || 'Daily High & Low', short: 'Daily H/L',
    category: 'Pine scripts', overlay: true, inputs: [],
    plots: [
      { key: 'currentHigh', label: 'Current daily high', color: '#26a69a' },
      { key: 'currentLow', label: 'Current daily low', color: '#ef5350' },
      { key: 'previousHigh', label: 'Previous daily high', color: '#80cbc4' },
      { key: 'previousLow', label: 'Previous daily low', color: '#ef9a9a' },
    ],
    compute: dailyHighLowPlots,
  };
}

export function pineSignalBoxes(script: PineSource, bars: Bars, inputs: Record<string, InputVal> = {}): PineSignalBox[] {
  const number = (value: InputVal, fallback: number) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const bool = (value: InputVal, fallback: boolean) => typeof value === 'boolean' ? value : fallback;
  return /daily\s+level\s+reversal\s+signals/i.test(`${script.name} ${script.code}`)
    ? reversalData(bars, {
      showLevels: bool(inputs.showLevels, true), showCurrent: bool(inputs.showCurrent, false),
      useDoji: bool(inputs.useDoji, true), useEngulfing: bool(inputs.useEngulfing, true),
      dojiPercent: number(inputs.dojiPercent, 25), atrLength: number(inputs.atrLength, 14),
      atrBuffer: number(inputs.atrBuffer, 0.2), rewardRisk: number(inputs.rewardRisk, 2),
      confirmationBars: number(inputs.confirmationBars, 24),
      boxBars: number(inputs.boxBars, 12), maxSignals: number(inputs.maxSignals, 10),
    }).boxes
    : [];
}

/** Signal-only view used by the strategy tester. It shares the same causal
 * adapter as the chart, so a backtest cannot accidentally use future bars. */
export function pineStrategySignals(script: PineSource, bars: Bars, options?: PineStrategyOptions): (PineStrategySignal | undefined)[] {
  const data = reversalData(bars, options).plots;
  return bars.t.map((_, i) => {
    if (Number.isFinite(data.long[i])) return { side: 'long' };
    if (Number.isFinite(data.short[i])) return { side: 'short' };
    return undefined;
  });
}

export function pineTradePlans(script: PineSource, bars: Bars, inputs: Record<string, InputVal> = {}): (PineTradePlan | undefined)[] {
  const number = (value: InputVal, fallback: number) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const bool = (value: InputVal, fallback: boolean) => typeof value === 'boolean' ? value : fallback;
  return /daily\s+level\s+reversal\s+signals/i.test(`${script.name} ${script.code}`)
    ? reversalData(bars, {
      showLevels: bool(inputs.showLevels, true), showCurrent: bool(inputs.showCurrent, false),
      useDoji: bool(inputs.useDoji, true), useEngulfing: bool(inputs.useEngulfing, true),
      dojiPercent: number(inputs.dojiPercent, 25), atrLength: number(inputs.atrLength, 14),
      atrBuffer: number(inputs.atrBuffer, 0.2), rewardRisk: number(inputs.rewardRisk, 2),
      confirmationBars: number(inputs.confirmationBars, 24),
      boxBars: number(inputs.boxBars, 12), maxSignals: number(inputs.maxSignals, 10),
    }).plans
    : bars.t.map(() => undefined);
}
