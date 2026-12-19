import { useEffect, useState } from 'react';
import { SPEEDS, type ChartEngine } from '../chart/ChartEngine.ts';
import { TOOLS } from '../drawings/engine.js';
import { barEnd } from '../lib/timeframes.ts';
import { fmtDuration } from '../lib/time.ts';
import { Icon } from './icons.tsx';

// Status line: symbol, timeframe, OHLC + change of the bar under the cursor (or the last bar), countdown,
// then one line per indicator with its inputs and values.
export function Legend({ e, onEditInd }: { e: ChartEngine; onEditInd: (uid: string) => void }) {
  const [idx, setIdx] = useState<number | null>(null);
  const [, tick] = useState(0);
  useEffect(() => e.onHover(setIdx), [e]);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  const i = idx ?? e.viewLen - 1, b = e.bars[i];
  const prev = i > 0 ? e.bars[i - 1] : undefined;
  const ch = b && prev ? b.c - prev.c : b ? b.c - b.o : 0;
  const cls = ch >= 0 ? 'up' : 'dn';
  const left = b && idx == null && !e.replay.on ? barEnd(b.t, e.tf) - Date.now() / 1000 : 0;
  return (
    <div id="legend" style={{ color: e.settings.text }}>
      <div className="l1">
        <b className="nm">{e.symbol?.name ?? e.sym} · {e.tf.label}</b>
        {e.settings.chartType === 'heikinashi' && <span className="tag" title="Heikin Ashi candles are averaged, not real prices. Legend values are real.">HA</span>}
        {b && <>
          <span>O <b className={cls}>{e.fmt(b.o)}</b></span><span>H <b className={cls}>{e.fmt(b.h)}</b></span>
          <span>L <b className={cls}>{e.fmt(b.l)}</b></span><span>C <b className={cls}>{e.fmt(b.c)}</b></span>
          <b className={cls}>{ch >= 0 ? '+' : ''}{e.fmt(ch)} ({prev ? ((ch / prev.c) * 100).toFixed(2) : '0.00'}%)</b>
          {idx != null && <span className="muted">{e.ft(b.t)}</span>}
          {left > 0 && <span className="muted" title="Time until this candle closes">closes in {fmtDuration(left)}</span>}
        </>}
      </div>
      {e.indicators.map((inst) => {
        const def = e.indicatorDef(inst), out = e.indicatorOut(inst.uid);
        if (!def) return null;
        const args = def.inputs.map((x) => inst.inputs[x.key]).filter((v) => v !== 'close').join(', ');
        return (
          <div key={inst.uid} className={'l2' + (inst.hidden ? ' hid' : '')} onDoubleClick={() => onEditInd(inst.uid)} title="Double-click for settings">
            <span className="nm">{def.short}{args ? ` (${args})` : ''}</span>
            {!inst.hidden && def.plots.map((p) => inst.plots[p.key]?.visible !== false && (
              <b key={p.key} style={{ color: inst.plots[p.key]?.color ?? p.color }}>{e.fmt(out?.[p.key]?.[i])}</b>
            ))}
          </div>
        );
      })}
    </div>
  );
}

export function ReplayBar({ e, onJump }: { e: ChartEngine; onJump: () => void }) {
  const r = e.replay;
  if (!r.on && !r.picking) return null;
  return (
    <div id="replayBar">
      <button title="Pick a new start bar" onClick={() => e.startPick()}><Icon k="pick" /></button>
      <button title="Jump to a date" onClick={onJump}><Icon k="calendar" /></button>
      <button title="Random start (blind practice)" onClick={() => e.randomStart()}><Icon k="dice" /></button>
      <button title="Step back (←)" onClick={() => { e.stopPlay(); e.step(-1); }}><Icon k="back" /></button>
      <button className="play" title="Play / pause (Space)" onClick={() => (r.playing ? e.stopPlay() : e.play())}><Icon k={r.playing ? 'pause' : 'play'} /></button>
      <button title="Step forward (→)" onClick={() => { e.stopPlay(); e.step(1); }}><Icon k="fwd" /></button>
      <select title="Replay speed" value={r.speed} onChange={(ev) => { ev.currentTarget.blur(); e.setSpeed(+ev.target.value); }}>
        {SPEEDS.map((s) => <option key={s} value={s}>{s} bar/s</option>)}
      </select>
      <span className="rpTime">{r.on && e.bars[r.idx] ? e.ft(e.bars[r.idx].t) : 'pick a bar'}</span>
      <button title="Exit replay - back to live" onClick={() => e.exitReplay()}><Icon k="close" /></button>
    </div>
  );
}

// Floating toolbar of the selected drawing: color, width, settings, lock, clone, delete.
export function SelBar({ e }: { e: ChartEngine }) {
  const d = e.draw.sel;
  if (!d) return null;
  const p = d.props, colorKey = 'color' in p ? 'color' : 'tpColor' in p ? 'tpColor' : 'upColor' in p ? 'upColor' : null;
  return (
    <div id="selBar">
      <span className="nm">{TOOLS[d.type].name}</span>
      {colorKey && <input type="color" title="Color" value={p[colorKey]} onChange={(ev) => {
        const v = ev.target.value;
        e.draw.update(d, (x) => { x.props[colorKey] = v; if (colorKey === 'color' && 'fillColor' in x.props) x.props.fillColor = v; });
      }} />}
      {'width' in p && (
        <select title="Line width" value={p.width} onChange={(ev) => { ev.currentTarget.blur(); const v = +ev.target.value; e.draw.update(d, (x) => { x.props.width = v; }); }}>
          {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}px</option>)}
        </select>
      )}
      <button title="Settings (double-click the drawing)" onClick={() => e.draw.openSettings(d)}><Icon k="gear" /></button>
      <button className={d.locked ? 'on' : ''} title={d.locked ? 'Unlock' : 'Lock'} onClick={() => e.draw.update(d, (x) => { x.locked = !x.locked; })}><Icon k="lock" /></button>
      <button title="Clone (Ctrl+D)" onClick={() => e.draw.duplicate(d)}><Icon k="clone" /></button>
      <button title="Delete (Del)" onClick={() => e.draw.remove(d)}><Icon k="trash" /></button>
    </div>
  );
}
