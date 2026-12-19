import { useState } from 'react';
import type { ChartEngine } from '../chart/ChartEngine.ts';
import { CHART_TYPES, type ChartType } from '../chart/settings.ts';
import { TFS } from '../lib/timeframes.ts';
import { LS } from '../lib/storage.ts';
import { Icon } from './icons.tsx';
import { Flyout, Star } from './Flyout.tsx';

export type DialogId = 'symbols' | 'indicators' | 'settings' | 'jump' | 'pine' | 'strategy' | 'alerts' | null;

export function TopBar({ e, open }: { e: ChartEngine; open: (d: DialogId) => void }) {
  const [favTfs, setFavTfs] = useState<number[]>(() => LS.get('favTfs', [60, 300, 900, 1800, 3600, 14400, 86400]));
  const [menu, setMenu] = useState<DOMRect | null>(null);
  const cur = e.pendingTf ?? e.tf.id;
  const toggleFav = (id: number) => {
    const next = favTfs.includes(id) ? favTfs.filter((x) => x !== id) : [...favTfs, id].sort((a, b) => a - b);
    setFavTfs(next); LS.set('favTfs', next);
  };
  const shown = TFS.filter((t) => t.id === cur || favTfs.includes(t.id));
  const groups = [...new Set(TFS.map((t) => t.group))];
  const replayOn = e.replay.on || e.replay.picking;
  return (
    <header id="top">
      <div className="brand">deriv<span>-chartview</span></div>
      <button className="btn sym" onClick={() => open('symbols')} title="Symbol search (Ctrl+K)">
        <Icon k="search" /> {e.symbol?.name ?? e.sym}
      </button>
      <div className="seg">
        {shown.map((t) => (
          <button key={t.id} className={t.id === cur ? 'on' : ''} onClick={() => e.setTf(t.id)}>{t.label}</button>
        ))}
        <button title="All timeframes (star to pin)" onClick={(ev) => setMenu(menu ? null : ev.currentTarget.getBoundingClientRect())}>▾</button>
      </div>
      {menu && (
        <Flyout at={{ left: menu.left, top: menu.bottom + 4 }} onClose={() => setMenu(null)}>
          {groups.map((g) => (
            <div key={g}>
              <div className="fh">{g}</div>
              {TFS.filter((t) => t.group === g).map((t) => (
                <button key={t.id} className={t.id === cur ? 'on' : ''} onClick={() => { setMenu(null); e.setTf(t.id); }}>
                  <span>{t.label}</span>{t.base && <small>built from {TFS.find((x) => x.id === t.base)?.label}</small>}
                  <Star on={favTfs.includes(t.id)} onToggle={() => toggleFav(t.id)} />
                </button>
              ))}
            </div>
          ))}
        </Flyout>
      )}
      <select title="Chart type" value={e.settings.chartType}
        onChange={(ev) => { ev.currentTarget.blur(); e.setSettings({ ...e.settings, chartType: ev.target.value as ChartType }); }}>
        {CHART_TYPES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      <button className="btn" onClick={() => open('indicators')} title="Indicators (Alt+I)"><Icon k="fx" /> Indicators</button>
      <button className="btn" onClick={() => open('pine')} title="Open Pine Script editor"><span className="pine-top-icon">&lt;/&gt;</span> Pine</button>
      <button className="btn" onClick={() => open('strategy')} title="Open Strategy Tester">▥ Tester</button>
      <button className="btn" onClick={() => open('alerts')} title="Configure signal alerts">♢ Alerts</button>
      <button className={'btn' + (replayOn ? ' on' : '')} title="Bar replay: pick a candle, then step / play forward"
        onClick={() => (replayOn ? e.exitReplay() : e.startPick())}><Icon k="replay" /> Replay</button>
      <div className="grow" />
      <button className="ib" title="Reset chart view (Alt+Z)" onClick={() => e.resetView()}><Icon k="reset" /></button>
      <button className="ib" title="Screenshot (PNG)" onClick={() => e.screenshot()}><Icon k="camera" /></button>
      <button className="ib" title="Fullscreen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}><Icon k="full" /></button>
      <button className="ib" title="Chart settings" onClick={() => open('settings')}><Icon k="gear" /></button>
    </header>
  );
}
