import test from 'node:test';
import assert from 'node:assert/strict';
import { pineStrategySignals } from './runtime.ts';
import type { Bars } from '../indicators/registry.ts';

test('daily reversal confirms a previous daily-low sweep on a later 1H candle', () => {
  const t = [...Array.from({ length: 14 }, (_, i) => i * 3600), 86400, 90000];
  const o = new Array(16).fill(95), h = new Array(16).fill(99), l = new Array(16).fill(91), c = new Array(16).fill(95);
  h[0] = 100; l[0] = 90;
  l[14] = 89; h[14] = 96; o[14] = 94; c[14] = 89.5;
  l[15] = 91; h[15] = 99; o[15] = 95; c[15] = 95.5;
  const bars: Bars = { t, o, h, l, c };
  const signals = pineStrategySignals({ id: 'test', name: 'Daily Level Reversal Signals', code: '' }, bars, {
    atrLength: 1, confirmationBars: 2, useDoji: true, useEngulfing: true,
  });
  assert.equal(signals[14], undefined);
  assert.deepEqual(signals[15], { side: 'long' });
});
