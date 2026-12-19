import { useEffect, useState } from 'react';
import type { ChartEngine } from '../chart/ChartEngine.ts';
import { fmtClock, tzLabel } from '../lib/time.ts';
import { Icon } from './icons.tsx';

// Right sidebar: indicators on the chart and favorite symbols.
export function Sidebar({ e, onEditInd }: { e: ChartEngine; onEditInd: (uid: string) => void }) {
  return (
    <aside id="side">
      <section>
        <h3>Indicators <span>{e.indicators.length || ''}</span></h3>
        <ul className="list">
          {e.indicators.map((inst) => (
            <li key={inst.uid} className={inst.hidden ? 'hid' : ''}>
              <Icon k="fx" /><span className="nm" onDoubleClick={() => onEditInd(inst.uid)}>{e.indicatorDef(inst)?.name ?? inst.id}</span>
              <button title="Settings" onClick={() => onEditInd(inst.uid)}><Icon k="gear" size={14} /></button>
              <button title={inst.hidden ? 'Show' : 'Hide'} onClick={() => e.updateIndicator({ ...inst, hidden: !inst.hidden })}><Icon k={inst.hidden ? 'eyeOff' : 'eye'} size={14} /></button>
              <button title="Remove" onClick={() => e.removeIndicator(inst.uid)}>×</button>
            </li>
          ))}
          {!e.indicators.length && <li className="muted">None yet. Click Indicators in the top bar.</li>}
        </ul>
      </section>
      <section>
        <h3>Favorites <span>{e.favSyms.length || ''}</span></h3>
        <ul className="list">
          {e.favSyms.map((sym) => {
            const info = e.symbols.find((x) => x.symbol === sym);
            return (
              <li key={sym} className={sym === e.sym ? 'sel' : ''} onClick={() => { if (sym !== e.sym) e.loadSymbol(sym); }}>
                <span className="nm">{info?.name ?? sym} <small>{sym}</small></span>
                {info && !info.open && <small className="dn">closed</small>}
                <button title="Remove from favorites" onClick={(ev) => { ev.stopPropagation(); e.toggleFavSym(sym); }}>×</button>
              </li>
            );
          })}
          {!e.favSyms.length && <li className="muted">No favorites yet. Star symbols in the symbol search (Ctrl+K).</li>}
        </ul>
      </section>
    </aside>
  );
}

export function StatusBar({ e }: { e: ChartEngine }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = e.symbol, tz = e.settings.timezone;
  return (
    <footer id="statusBar">
      <span className={'dot ' + e.status}>{e.status === 'live' ? 'Deriv live' : e.status}</span>
      {s && <span>{s.market} · {s.submarket}</span>}
      {s && !s.open && <span className="dn">market closed</span>}
      {e.replay.on && <span className="tag">REPLAY · future bars hidden</span>}
      <span className="grow" />
      <span title="Change it in chart settings">{tzLabel(tz)}</span>
      <span className="clock">{fmtClock(now, tz)}</span>
    </footer>
  );
}
