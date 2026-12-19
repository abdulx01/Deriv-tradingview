import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, barEnd, bucketStart, countClosed, heikinAshi, tfById } from './timeframes.ts';

const day = (iso: string) => Date.parse(iso + 'T00:00:00Z') / 1000;
const bar = (t: number, o: number, h: number, l: number, c: number) => ({ t, o, h, l, c });

test('weeks start on Monday 00:00 UTC', () => {
  const W = tfById(7 * 86400);
  assert.equal(bucketStart(day('2026-12-18'), W), day('2026-12-14'));   // Friday -> Monday
  assert.equal(bucketStart(day('2026-12-14'), W), day('2026-12-14'));
  assert.equal(barEnd(day('2026-12-16'), W), day('2026-12-21'));
});

test('months are calendar months', () => {
  const MO = tfById(30 * 86400);
  assert.equal(bucketStart(day('2026-02-17'), MO), day('2026-02-01'));
  assert.equal(barEnd(day('2026-02-17'), MO), day('2026-03-01'));
  assert.equal(barEnd(day('2026-12-05'), MO), day('2027-01-01'));
});

test('aggregate builds OHLC from the base candles', () => {
  const t0 = day('2026-12-14'), H = 3600;
  const src = [bar(t0, 10, 12, 9, 11), bar(t0 + H, 11, 15, 10, 14), bar(t0 + 2 * H, 14, 14, 8, 9), bar(t0 + 3 * H, 9, 10, 9, 10)];
  assert.deepEqual(aggregate(src, tfById(3 * H)), [bar(t0, 10, 15, 8, 9), bar(t0 + 3 * H, 9, 10, 9, 10)]);
});

test('native timeframes pass through unchanged', () => {
  const src = [bar(0, 1, 2, 0, 1)];
  assert.equal(aggregate(src, tfById(3600)), src);
});

test('countClosed ignores a bar that is still open', () => {
  const H3 = tfById(3 * 3600), t0 = day('2026-12-14');
  const a = [bar(t0, 1, 1, 1, 1), bar(t0 + 3 * 3600, 1, 1, 1, 1)];
  assert.equal(countClosed(a, H3, t0 + 4 * 3600), 1);
  assert.equal(countClosed(a, H3, t0 + 6 * 3600), 2);
});

test('heikin ashi', () => {
  const ha = heikinAshi([bar(0, 10, 14, 8, 12), bar(60, 12, 13, 11, 12)]);
  assert.deepEqual(ha[0], bar(0, 11, 14, 8, 11));
  assert.deepEqual(ha[1], bar(60, 11, 13, 11, 12));
});
