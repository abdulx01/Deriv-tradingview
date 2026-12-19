import { useEffect, useRef, useState } from 'react';
import type { ChartEngine } from '../chart/ChartEngine.ts';
import { GROUPS, TOOLS } from '../drawings/engine.js';
import { LS } from '../lib/storage.ts';
import { Icon } from './icons.tsx';
import { Flyout, Star } from './Flyout.tsx';

export const KEYS: Record<string, string> = { trend: 'Alt+T', hline: 'Alt+H', hray: 'Alt+J', vline: 'Alt+V', channel: 'Alt+C', pitchfork: 'Alt+P',
  rect: 'Alt+R', fib: 'Alt+F', fibote: 'Alt+O', long: 'Alt+L', short: 'Alt+S', measure: 'Alt+M', text: 'Alt+X', brush: 'Alt+B' };
const tip = (t: string) => TOOLS[t].name + (KEYS[t] ? ` (${KEYS[t]})` : '');

// Left toolbar: tool groups (› opens each group's menu), toggles, and the floating favorites bar.
export function Toolbar({ e }: { e: ChartEngine }) {
  const [groupTool, setGroupTool] = useState<Record<string, string>>(() => LS.get('groupTool', {}));
  const [favs, setFavs] = useState<string[]>(() => LS.get<string[]>('favTools', []).filter((t) => TOOLS[t]));
  const [fly, setFly] = useState<{ gid: string; left: number; top: number } | null>(null);
  const [armed, setArmed] = useState(false);
  const armTimer = useRef(0);
  useEffect(() => () => clearTimeout(armTimer.current), []);

  const pick = (t: string) => {
    const g = GROUPS.find((x) => x.tools.includes(t));
    if (g && groupTool[g.id] !== t) { const n = { ...groupTool, [g.id]: t }; setGroupTool(n); LS.set('groupTool', n); }
    e.draw.setTool(t);
    setFly(null);
  };
  const toggleFav = (t: string) => {
    const n = favs.includes(t) ? favs.filter((x) => x !== t) : [...favs, t];
    setFavs(n); LS.set('favTools', n);
  };
  const clearAll = () => {          // two clicks within 3 s remove every drawing on this symbol
    if (!e.draw.items.length) return;
    if (armed) {
      clearTimeout(armTimer.current); setArmed(false);
      e.draw.clear(); e.toast('Removed - Ctrl+Z brings them back'); setTimeout(() => e.toast(''), 2500);
    } else {
      setArmed(true); e.toast(`Click the trash again to remove all ${e.draw.items.length} drawings on ${e.sym}`);
      armTimer.current = window.setTimeout(() => { setArmed(false); e.toast(''); }, 3000);
    }
  };
  const tool = e.draw.tool;
  const flag = (k: 'magnet' | 'stay' | 'lockAll' | 'hideAll', icon: string, title: string) => (
    <button className={e.draw[k] ? 'on' : ''} title={title} onClick={() => e.setToolFlag(k)}><Icon k={icon} /></button>
  );
  const flyGroup = fly && GROUPS.find((g) => g.id === fly.gid);
  return (
    <>
      <nav id="tools">
        <button className={tool === 'cursor' ? 'on' : ''} title="Cursor (Esc)" onClick={() => pick('cursor')}><Icon k="cursor" /></button>
        <hr />
        {GROUPS.map((g) => {
          const cur = g.tools.includes(groupTool[g.id]) ? groupTool[g.id] : g.tools[0];
          return (
            <div className="tg" key={g.id}>
              <button className={g.tools.includes(tool) ? 'on' : ''} title={tip(g.tools.includes(tool) ? tool : cur)}
                onClick={() => pick(g.tools.includes(tool) ? tool : cur)}><Icon k={g.tools.includes(tool) ? tool : cur} /></button>
              {g.tools.length > 1 && (
                <button className="more" title={'More ' + g.name.toLowerCase()}
                  onClick={(ev) => { const r = ev.currentTarget.getBoundingClientRect(); setFly(fly?.gid === g.id ? null : { gid: g.id, left: r.right + 4, top: r.top - 20 }); }}>›</button>
              )}
            </div>
          );
        })}
        <hr />
        {flag('magnet', 'magnet', 'Magnet: snap to open / high / low / close (Alt+G)')}
        {flag('stay', 'stay', 'Stay in drawing mode')}
        {flag('lockAll', 'lock', 'Lock all drawings')}
        {flag('hideAll', 'eye', 'Hide all drawings')}
        <button className={armed ? 'arm' : ''} title="Remove all drawings on this symbol" onClick={clearAll}><Icon k="trash" /></button>
      </nav>
      {fly && flyGroup && (
        <Flyout at={fly} onClose={() => setFly(null)}>
          <div className="fh">{flyGroup.name}</div>
          {flyGroup.tools.map((t) => (
            <button key={t} className={t === tool ? 'on' : ''} onClick={() => pick(t)}>
              <Icon k={t} /><span>{TOOLS[t].name}</span><small>{KEYS[t] ?? ''}</small>
              <Star on={favs.includes(t)} onToggle={() => toggleFav(t)} />
            </button>
          ))}
        </Flyout>
      )}
      {favs.length > 0 && (
        <div id="favBar" title="Favorite tools: star them in the tool menus">
          {favs.map((t) => <button key={t} className={t === tool ? 'on' : ''} title={tip(t)} onClick={() => pick(t)}><Icon k={t} /></button>)}
        </div>
      )}
    </>
  );
}
