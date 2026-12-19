import test from 'node:test';
import assert from 'node:assert/strict';
import { runBacktest, type StrategyDefinition } from './engine.ts';
import type { Bars } from '../indicators/registry.ts';

const bars: Bars = {
  t: [0, 60, 120, 180],
  o: [100, 100, 105, 105],
  h: [101, 102, 111, 106],
  l: [99, 99, 99, 104],
  c: [100, 100, 110, 105],
};

const strategy = (signals: Record<number, 'long' | 'short'>): StrategyDefinition => ({
  id: 'test', name: 'Test', description: '', source: 'built-in', compatible: true,
  signals: (data) => data.c.map((_, index) => signals[index] ? { side: signals[index] } : undefined),
});

const config = {
  initialCapital: 1000, positionSizePct: 100, commissionPct: 0, slippagePct: 0,
  stopLossPct: 0, takeProfitPct: 0, allowLong: true, allowShort: true,
};

test('enters on the bar after a signal and closes on an opposite signal', () => {
  const result = runBacktest(bars, strategy({ 0: 'long', 2: 'short' }), { ...config, allowShort: false });
  assert.equal(result.totalTrades, 1);
  assert.equal(result.trades[0].entryIndex, 1);
  assert.equal(result.trades[0].exitIndex, 2);
  assert.equal(result.trades[0].pnl, 100);
  assert.equal(result.endingCapital, 1100);
});

test('uses the stop before the target when both are touched in one candle', () => {
  const result = runBacktest(bars, strategy({ 0: 'long' }), { ...config, stopLossPct: 1, takeProfitPct: 10 });
  assert.equal(result.totalTrades, 1);
  assert.equal(result.trades[0].exitReason, 'stop');
  assert.equal(result.trades[0].exitIndex, 2);
  assert.equal(result.trades[0].pnl, -10);
});

test('keeps an order and execution ledger and separates modeled costs', () => {
  const result = runBacktest(bars, strategy({ 0: 'long', 2: 'short' }), {
    ...config, allowShort: false, commissionPct: 0.1, spreadPct: 1, slippagePct: 0.2,
  });
  assert.equal(result.orders.length, 2);
  assert.equal(result.executions.length, 2);
  assert.equal(result.trades.length, 1);
  assert.ok(result.commissionPaid > 0);
  assert.ok(result.spreadCost > 0);
  assert.ok(result.slippageCost > 0);
  assert.ok(result.events.some((event) => event.type === 'backtest-completed'));
});
