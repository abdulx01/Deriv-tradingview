// Parity check, step 2: run research/fib/fib.js on the candles in research/fib/test/parity_<SYM>.json and compare every fib and
// signal with the Python fib_engine results stored there.   node research/fib/test/parity.mjs R_25 R_10 R_50
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { FibEngine } = require('../fib.js');

const syms = process.argv.slice(2).length ? process.argv.slice(2) : ['R_25', 'R_10', 'R_50'];
const close = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
let bad = 0;
for (const sym of syms) {
  const d = JSON.parse(readFileSync(new URL(`./parity_${sym}.json`, import.meta.url)));
  for (const gate of [false, true]) {
    const py = d[gate ? 'gate_on' : 'gate_off'];
    const e = FibEngine.run(d.h1, d.m15, null, { mss15: gate });
    const js = e.fibs.map(f => ({ dir: f.dir, i1: f.i1, i0: f.i0, p1: f.p1, p0: f.p0, bos_idx: f.bosIdx, mss_idx: f.mssIdx,
                                  mss_px: f.mssPx, n_ext: f.nExt, n_sig: f.nSig, end_idx: f.endIdx }));
    let diff = js.length !== py.fibs.length ? [`fib count js ${js.length} py ${py.fibs.length}`] : [];
    for (let k = 0; k < Math.min(js.length, py.fibs.length); k++)
      for (const key of Object.keys(py.fibs[k])) {
        const a = js[k][key], b = py.fibs[k][key];
        if (typeof b === 'number' ? !close(a, b) : a !== b) { diff.push(`fib ${k} ${key}: js ${a} py ${b}`); break; }
      }
    const jsSig = e.signals.map(s => ({ t: s.t, side: s.side, entry: s.entry, sl: s.sl, tp: s.tp, mss15_t: s.mss15T }));
    if (jsSig.length !== py.signals.length) diff.push(`signal count js ${jsSig.length} py ${py.signals.length}`);
    for (let k = 0; k < Math.min(jsSig.length, py.signals.length); k++)
      for (const key of Object.keys(py.signals[k])) {
        const a = jsSig[k][key], b = py.signals[k][key];
        if (typeof b === 'number' ? !close(a, b) : a !== b) { diff.push(`signal ${k} ${key}: js ${a} py ${b}`); break; }
      }
    console.log(`${sym} gate ${gate ? 'ON ' : 'OFF'}: ${js.length} fibs, ${jsSig.length} signals -> ${diff.length ? 'MISMATCH' : 'identical'}`);
    diff.slice(0, 5).forEach(x => console.log('   ' + x));
    bad += diff.length;
  }
}
process.exit(bad ? 1 : 0);
