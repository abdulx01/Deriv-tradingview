import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePine } from './parser.ts';

test('parses strategy declaration properties and dynamic inputs', () => {
  const meta = parsePine(`//@version=5
// input.int(99, "ignored")
strategy("EMA test", shorttitle="EMAT", overlay=true, initial_capital=25000,
  default_qty_type=strategy.percent_of_equity, default_qty_value=20, pyramiding=2)
fast = input.int(9, "Fast EMA", minval=1, maxval=100, step=1, group="Trend", tooltip="Fast length")
slow = input.int(21, "Slow EMA", minval=1, group="Trend")
direction = input.string("Both", "Direction", options=["Both", "Long", "Short"])
source = input.source(close, "Source")
`);
  assert.equal(meta.kind, 'strategy');
  assert.equal(meta.version, 5);
  assert.equal(meta.declaration?.title, 'EMA test');
  assert.equal(meta.declaration?.properties.initial_capital, 25000);
  assert.equal(meta.declaration?.properties.pyramiding, 2);
  assert.equal(meta.inputs.length, 4);
  assert.deepEqual(meta.inputs[0], {
    id: 'input:fast', variable: 'fast', type: 'int', defaultValue: 9, title: 'Fast EMA',
    min: 1, max: 100, step: 1, group: 'Trend', tooltip: 'Fast length',
  });
  assert.deepEqual(meta.inputs[2].options, ['Both', 'Long', 'Short']);
  assert.equal(meta.inputs[3].defaultValue, 'close');
});

test('reports missing declarations without evaluating code', () => {
  const meta = parsePine('length = input.int(20, "Length")\nplot(close)');
  assert.equal(meta.kind, 'unknown');
  assert.equal(meta.inputs[0].variable, 'length');
  assert.equal(meta.diagnostics.some((item) => item.severity === 'error'), true);
});
