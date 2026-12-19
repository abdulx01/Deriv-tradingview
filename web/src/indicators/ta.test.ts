// node --test src/**/*.test.ts  (Node runs the TypeScript directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ta from './ta.ts';
import { INDICATORS, defaultInputs } from './registry.ts';

const near = (a: number[], b: number[], eps = 1e-9) =>
  assert.ok(a.length === b.length && a.every((v, i) => (Number.isNaN(b[i]) ? Number.isNaN(v) : Math.abs(v - b[i]) < eps)), `${a} != ${b}`);

test('sma', () => near(ta.sma([1, 2, 3, 4, 5], 3), [NaN, NaN, 2, 3, 4]));
test('sma skips a NaN warm-up (chaining)', () => near(ta.sma([NaN, 1, 2, 3], 2), [NaN, NaN, 1.5, 2.5]));
test('ema seeds with the sma, then smooths', () => near(ta.ema([1, 2, 3, 4], 3), [NaN, NaN, 2, 3]));
test('rma (Wilder)', () => near(ta.rma([2, 4, 6, 8], 2), [NaN, 3, 4.5, 6.25]));
test('wma', () => near(ta.wma([1, 2, 3], 3), [NaN, NaN, (1 + 4 + 9) / 6]));
test('stdev of a constant is 0', () => near(ta.stdev([5, 5, 5, 5], 3), [NaN, NaN, 0, 0]));
test('highest / lowest', () => {
  near(ta.highest([1, 3, 2, 5], 2), [NaN, 3, 3, 5]);
  near(ta.lowest([1, 3, 2, 5], 2), [NaN, 1, 2, 2]);
});
test('true range uses the previous close', () => near(ta.tr([10, 12], [8, 11], [9, 11.5]), [2, 3]));
test('rsi: only gains = 100, only losses = 0', () => {
  assert.equal(ta.rsi([1, 2, 3, 4, 5, 6], 3).at(-1), 100);
  assert.equal(ta.rsi([6, 5, 4, 3, 2, 1], 3).at(-1), 0);
});
test('macd hist = macd - signal', () => {
  const m = ta.macd(Array.from({ length: 60 }, (_, i) => Math.sin(i / 5) * 10 + i), 12, 26, 9);
  m.hist.forEach((h, i) => { if (!Number.isNaN(h)) assert.ok(Math.abs(h - (m.macd[i] - m.signal[i])) < 1e-12); });
});
test('psar flips below price in an up-trend', () => {
  const h = Array.from({ length: 30 }, (_, i) => 10 + i + 1), l = h.map((v) => v - 2);
  const s = ta.psar(h, l, 0.02, 0.02, 0.2);
  assert.ok(s.slice(2).every((v, i) => v < l[i + 2]));
});
test('supertrend is below price in a steady up-trend', () => {
  const c = Array.from({ length: 50 }, (_, i) => 100 + i), h = c.map((v) => v + 1), l = c.map((v) => v - 1);
  const s = ta.supertrend(h, l, c, 3, 10);
  assert.equal(s.dir.at(-1), 1);
  assert.ok(s.line.at(-1)! < c.at(-1)!);
});

test('every registered indicator returns one value per bar for each plot', () => {
  const N = 120, c = Array.from({ length: N }, (_, i) => 100 + Math.sin(i / 7) * 5 + i * 0.1);
  const bars = { t: c.map((_, i) => i * 60), o: c.map((v) => v - 0.3), h: c.map((v) => v + 1), l: c.map((v) => v - 1), c };
  for (const def of INDICATORS) {
    const out = def.compute(bars, defaultInputs(def));
    for (const p of def.plots) {
      assert.equal(out[p.key]?.length, N, `${def.id}.${p.key}`);
      assert.ok(!Number.isNaN(out[p.key].at(-1)!), `${def.id}.${p.key} has a last value`);
      if (p.dirKey) assert.equal(out[p.dirKey]?.length, N, `${def.id}.${p.dirKey}`);
    }
  }
});
