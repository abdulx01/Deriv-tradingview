import { useMemo, useState } from 'react';
import type { ChartEngine, IndInst } from '../chart/ChartEngine.ts';
import { CATEGORIES, INDICATORS, SOURCES, defaultInputs } from '../indicators/registry.ts';
import { LS } from '../lib/storage.ts';
import { TFS } from '../lib/timeframes.ts';
import { Modal } from './Modal.tsx';
import { Star } from './Flyout.tsx';

// ---------------------------------------------------------------- symbol search
export function SymbolSearch({ e, onClose }: { e: ChartEngine; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [market, setMarket] = useState('All');
  const favs = e.favSyms;
  const recent = LS.get<string[]>('recentSyms', []);
  const markets = ['All', 'Favorites', ...new Set(e.symbols.map((s) => s.market))];
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return e.symbols
      .filter((s) => (market === 'All' || (market === 'Favorites' ? favs.includes(s.symbol) : s.market === market)))
      .filter((s) => words.every((w) => `${s.name} ${s.symbol} ${s.submarket}`.toLowerCase().includes(w)))
      .sort((a, b) => Number(b.derived) - Number(a.derived) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  }, [e.symbols, q, market, favs]);
  const choose = (sym: string) => { onClose(); e.loadSymbol(sym); };
  const toggle = (sym: string) => e.toggleFavSym(sym);
  return (
    <Modal title="Symbol search" onClose={onClose} wide>
      <input className="search" autoFocus placeholder="Search name or code, e.g. volatility 75, EURUSD, boom"
        value={q} onChange={(ev) => setQ(ev.target.value)} onKeyDown={(ev) => { if (ev.key === 'Enter' && list[0]) choose(list[0].symbol); }} />
      <div className="chips">{markets.map((m) => <button key={m} className={m === market ? 'on' : ''} onClick={() => setMarket(m)}>{m}</button>)}</div>
      {!q && recent.length > 0 && <div className="chips recent">Recent: {recent.map((r) => <button key={r} onClick={() => choose(r)}>{e.symbols.find((s) => s.symbol === r)?.name ?? r}</button>)}</div>}
      <ul className="rows">
        {list.slice(0, 300).map((s) => (
          <li key={s.symbol} className={s.symbol === e.sym ? 'on' : ''} onClick={() => choose(s.symbol)}>
            <Star on={favs.includes(s.symbol)} onToggle={() => toggle(s.symbol)} />
            <span className="nm">{s.name}</span><code>{s.symbol}</code><small>{s.market} · {s.submarket}</small>
            {!s.open && <small className="dn">closed</small>}
          </li>
        ))}
        {!list.length && <li className="muted">{e.symbols.length ? 'No match' : 'Symbol list not loaded (offline?)'}</li>}
      </ul>
    </Modal>
  );
}

// ---------------------------------------------------------------- indicator picker
export function IndicatorPicker({ e, onClose }: { e: ChartEngine; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [favs, setFavs] = useState<string[]>(() => LS.get('favInds', []));
  const toggle = (id: string) => { const n = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id]; setFavs(n); LS.set('favInds', n); };
  const list = INDICATORS.filter((d) => (cat === 'All' || (cat === 'Favorites' ? favs.includes(d.id) : d.category === cat)) &&
    `${d.name} ${d.short}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Modal title="Indicators" onClose={onClose} wide>
      <input className="search" autoFocus placeholder="Search, e.g. RSI, moving average, bands" value={q} onChange={(ev) => setQ(ev.target.value)} />
      <div className="chips">{['All', 'Favorites', ...CATEGORIES].map((c) => <button key={c} className={c === cat ? 'on' : ''} onClick={() => setCat(c)}>{c}</button>)}</div>
      <ul className="rows">
        {list.map((d) => (
          <li key={d.id} onClick={() => { e.addIndicator(d.id); e.toast(`${d.name} added`); setTimeout(() => e.toast(''), 1500); }}>
            <Star on={favs.includes(d.id)} onToggle={() => toggle(d.id)} />
            <span className="nm">{d.name}</span><small>{d.category} · {d.overlay ? 'on the chart' : 'own pane'}</small>
          </li>
        ))}
      </ul>
      <p className="muted small">Click to add; add the same one again for another instance. Values use only the bars on the chart, so in replay they never see the future.</p>
    </Modal>
  );
}

// ---------------------------------------------------------------- indicator settings: inputs / style / visibility
export function IndicatorSettings({ e, inst, onClose }: { e: ChartEngine; inst: IndInst; onClose: () => void }) {
  const def = e.indicatorDef(inst);
  if (!def) return null;
  const [tab, setTab] = useState<'inputs' | 'style' | 'visibility'>('inputs');
  const normalized = { ...inst, inputs: { ...defaultInputs(def), ...inst.inputs } };
  const [orig] = useState(normalized);
  const [cur, setCur] = useState(normalized);
  const put = (n: IndInst) => { setCur(n); e.updateIndicator(n); };    // live preview; Cancel restores
  const footer = <>
    <button className="btn sm" onClick={() => put({ ...cur, inputs: defaultInputs(def) })}>Defaults</button>
    <button className="btn sm" title="Copy this configuration as JSON" onClick={() => navigator.clipboard?.writeText(JSON.stringify({ id: cur.id, inputs: cur.inputs, plots: cur.plots }))}>Copy</button>
    <span className="grow" />
    <button className="btn sm" onClick={() => { e.updateIndicator(orig); onClose(); }}>Cancel</button>
    <button className="btn sm on" onClick={onClose}>OK</button>
  </>;
  return (
    <Modal title={def.name} onClose={() => { e.updateIndicator(orig); onClose(); }} footer={footer}>
      <div className="tabs">{(['inputs', 'style', 'visibility'] as const).map((t) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'inputs' && (def.inputs.length ? def.inputs.map((i) => (
        <label key={i.key} className="row"><span>{i.label}</span>
          {i.type === 'source'
            ? <select value={String(cur.inputs[i.key])} onChange={(ev) => put({ ...cur, inputs: { ...cur.inputs, [i.key]: ev.target.value } })}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select>
            : i.type === 'bool'
              ? <input type="checkbox" checked={Boolean(cur.inputs[i.key])}
                  onChange={(ev) => put({ ...cur, inputs: { ...cur.inputs, [i.key]: ev.target.checked } })} />
            : <input type="number" min={i.min} max={i.max} step={i.step ?? (i.type === 'int' ? 1 : 'any')} value={Number(cur.inputs[i.key])}
                onChange={(ev) => {
                  let v = parseFloat(ev.target.value);
                  if (Number.isNaN(v)) return;
                  if (i.type === 'int') v = Math.round(v);
                  v = Math.min(i.max ?? Infinity, Math.max(i.min ?? -Infinity, v));
                  put({ ...cur, inputs: { ...cur.inputs, [i.key]: v } });
                }} />}
        </label>
      )) : <p className="muted">This indicator has no inputs.</p>)}
      {tab === 'style' && def.plots.map((p) => {
        const st = cur.plots[p.key] ?? { color: p.color, width: 1, visible: true };   // saved before this plot existed
        const set = (k: string, v: unknown) => put({ ...cur, plots: { ...cur.plots, [p.key]: { ...st, [k]: v } } });
        return (
          <div key={p.key} className="row">
            <label className="chk"><input type="checkbox" checked={st.visible} onChange={(ev) => set('visible', ev.target.checked)} /> {p.label}</label>
            <span className="grow" />
            <input type="color" value={st.color} onChange={(ev) => set('color', ev.target.value)} />
            {p.kind !== 'histogram' && <select value={st.width} onChange={(ev) => set('width', +ev.target.value)}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}px</option>)}</select>}
          </div>
        );
      })}
      {tab === 'visibility' && <>
        <p className="muted small">Show this indicator on these timeframes (none checked = all).</p>
        <div className="tfgrid">{TFS.map((t) => (
          <label key={t.id} className="chk"><input type="checkbox" checked={cur.tfs.includes(t.id)}
            onChange={(ev) => put({ ...cur, tfs: ev.target.checked ? [...cur.tfs, t.id] : cur.tfs.filter((x) => x !== t.id) })} /> {t.label}</label>
        ))}</div>
      </>}
    </Modal>
  );
}

// ---------------------------------------------------------------- replay: jump to a date
export function JumpDialog({ e, onClose }: { e: ChartEngine; onClose: () => void }) {
  const first = e.bars[0]?.t ?? Date.now() / 1000;
  const [v, setV] = useState(() => new Date((first + (Date.now() / 1000 - first) / 2) * 1000).toISOString().slice(0, 16));
  const go = () => { const t = Date.parse(v + ':00Z') / 1000; if (Number.isFinite(t)) { onClose(); e.jumpTo(t); } };
  return (
    <Modal title="Start replay at" onClose={onClose} footer={<><span className="grow" /><button className="btn sm" onClick={onClose}>Cancel</button><button className="btn sm on" onClick={go}>Start</button></>}>
      <label className="row"><span>Date and time (UTC)</span>
        <input type="datetime-local" autoFocus value={v} onChange={(ev) => setV(ev.target.value)} onKeyDown={(ev) => ev.key === 'Enter' && go()} /></label>
      <p className="muted small">Older history is loaded as needed. Bars after this time stay hidden.</p>
    </Modal>
  );
}
