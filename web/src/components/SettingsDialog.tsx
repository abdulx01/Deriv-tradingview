import { useRef, useState, type ReactNode } from 'react';
import type { ChartEngine } from '../chart/ChartEngine.ts';
import { CHART_TYPES, DEFAULTS, THEMES, TIMEZONES, applyUiTheme, sanitize, withTheme, type ChartSettings, type ThemeId } from '../chart/settings.ts';
import { tzLabel } from '../lib/time.ts';
import { Modal } from './Modal.tsx';

type Tab = 'symbol' | 'canvas' | 'scales' | 'time' | 'theme';
const MAX_IMPORT = 256 * 1024;

// Chart settings with live preview: every change applies at once, Cancel puts the old settings back.
export function SettingsDialog({ e, onClose }: { e: ChartEngine; onClose: () => void }) {
  const [orig] = useState(e.settings);
  const [s, setS] = useState(e.settings);
  const [tab, setTab] = useState<Tab>('symbol');
  const file = useRef<HTMLInputElement>(null);
  const put = (n: ChartSettings) => { setS(n); e.setSettings(n); applyUiTheme(n.theme); };
  const set = <K extends keyof ChartSettings>(k: K, v: ChartSettings[K]) => put({ ...s, [k]: v });
  const cancel = () => { put(orig); onClose(); };

  const color = (k: keyof ChartSettings, label: string) => (
    <label className="row"><span>{label}</span><input type="color" value={String(s[k])} onChange={(ev) => set(k, ev.target.value as never)} /></label>);
  const bool = (k: keyof ChartSettings, label: string) => (
    <label className="row"><span>{label}</span><input type="checkbox" checked={Boolean(s[k])} onChange={(ev) => set(k, ev.target.checked as never)} /></label>);
  const num = (k: keyof ChartSettings, label: string, min: number, max: number, step = 1) => (
    <label className="row"><span>{label}</span><input type="number" min={min} max={max} step={step} value={Number(s[k])}
      onChange={(ev) => { const v = parseFloat(ev.target.value); if (!Number.isNaN(v)) set(k, Math.min(max, Math.max(min, v)) as never); }} /></label>);
  const pick = (k: keyof ChartSettings, label: string, opts: [string | number, string][], numeric = false) => (
    <label className="row"><span>{label}</span>
      <select value={String(s[k])} onChange={(ev) => set(k, (numeric ? +ev.target.value : ev.target.value) as never)}>
        {opts.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>);
  const H = ({ children }: { children: ReactNode }) => <div className="lvh">{children}</div>;

  const exportJson = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' }));
    a.download = 'chart-settings.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const importJson = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_IMPORT) { e.toast('Settings file too large', true); return; }
    try { put(sanitize(JSON.parse(await f.text()))); e.toast('Settings imported'); setTimeout(() => e.toast(''), 1500); }
    catch { e.toast('Not a valid settings file', true); }
  };

  const footer = <>
    <button className="btn sm" onClick={() => put({ ...DEFAULTS })}>Reset defaults</button>
    <button className="btn sm" onClick={exportJson}>Export</button>
    <button className="btn sm" onClick={() => file.current?.click()}>Import</button>
    <input ref={file} type="file" accept="application/json,.json" hidden onChange={(ev) => { importJson(ev.target.files?.[0]); ev.target.value = ''; }} />
    <span className="grow" />
    <button className="btn sm" onClick={cancel}>Cancel</button>
    <button className="btn sm on" onClick={onClose}>OK</button>
  </>;
  return (
    <Modal title="Chart settings" onClose={cancel} footer={footer}>
      <div className="tabs">{(['symbol', 'canvas', 'scales', 'time', 'theme'] as Tab[]).map((t) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'symbol' && <>
        {pick('chartType', 'Chart type', CHART_TYPES)}
        <H>Candles and bars</H>
        {color('upColor', 'Up body')}{color('downColor', 'Down body')}
        {bool('borders', 'Borders')}{color('borderUp', 'Up border')}{color('borderDown', 'Down border')}
        {bool('wicks', 'Wicks')}{color('wickUp', 'Up wick')}{color('wickDown', 'Down wick')}
        <H>Line, area and step</H>
        {color('lineColor', 'Line color')}{pick('lineWidth', 'Line width', [[1, '1px'], [2, '2px'], [3, '3px'], [4, '4px']], true)}
        {pick('precision', 'Price precision', [[-1, 'From symbol'], ...[0, 1, 2, 3, 4, 5, 6].map((n): [number, string] => [n, `${n} decimals`])], true)}
      </>}
      {tab === 'canvas' && <>
        {color('bg', 'Background')}{color('text', 'Text')}{num('fontSize', 'Font size', 9, 18)}
        <H>Grid</H>{bool('gridV', 'Vertical lines')}{bool('gridH', 'Horizontal lines')}{color('gridColor', 'Grid color')}
        <H>Crosshair</H>
        {pick('crosshair', 'Mode', [['normal', 'Free'], ['magnet', 'Magnet (snap to close)'], ['hidden', 'Hidden']])}
        {color('crosshairColor', 'Color')}
        {pick('crosshairStyle', 'Style', [[0, 'Solid'], [1, 'Dotted'], [2, 'Dashed'], [3, 'Large dashed'], [4, 'Sparse dotted']], true)}
        <H>Other</H>{bool('watermark', 'Symbol watermark')}{num('barSpacing', 'Bar spacing (px)', 1, 50)}{num('rightOffset', 'Right margin (bars)', 0, 200)}
      </>}
      {tab === 'scales' && <>
        {pick('scaleMode', 'Price scale', [[0, 'Regular'], [1, 'Logarithmic'], [2, 'Percent'], [3, 'Indexed to 100']], true)}
        {pick('scaleSide', 'Position', [['right', 'Right'], ['left', 'Left']])}
        {bool('invert', 'Invert scale')}
        {bool('lastPrice', 'Last price line and label')}
        {bool('countdown', 'Countdown to bar close')}
        {bool('highLow', 'High / low of the visible bars')}
      </>}
      {tab === 'time' && <>
        {pick('timezone', 'Time zone', TIMEZONES.map((z): [string, string] => [z, z === 'local' ? `Local (${tzLabel('local')})` : z]))}
        <p className="muted small">Affects the time axis, the crosshair label, the legend and replay. Bars and drawings are stored in UTC.</p>
      </>}
      {tab === 'theme' && <div className="themes">
        {(Object.keys(THEMES) as ThemeId[]).map((id) => (
          <button key={id} className={'theme' + (s.theme === id ? ' on' : '')} onClick={() => put(withTheme(s, id))}
            style={{ background: THEMES[id].chart.bg, color: THEMES[id].chart.text, borderColor: THEMES[id].ui.border }}>
            <span style={{ color: s.upColor }}>▮</span><span style={{ color: s.downColor }}>▮</span> {THEMES[id].name}
          </button>
        ))}
        <p className="muted small">A theme sets the background, text, grid and crosshair colors and the app colors. Adjust any of them on the other tabs.</p>
      </div>}
    </Modal>
  );
}
