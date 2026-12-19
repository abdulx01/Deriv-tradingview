import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ChartEngine } from './chart/ChartEngine.ts';
import { applyUiTheme, sanitize } from './chart/settings.ts';
import { LS } from './lib/storage.ts';
import { TopBar, type DialogId } from './components/TopBar.tsx';
import { Toolbar } from './components/Toolbar.tsx';
import { Legend, ReplayBar, SelBar } from './components/ChartOverlays.tsx';
import { Sidebar, StatusBar } from './components/Sidebar.tsx';
import { IndicatorPicker, IndicatorSettings, JumpDialog, SymbolSearch } from './components/Dialogs.tsx';
import { SettingsDialog } from './components/SettingsDialog.tsx';
import { PineEditor } from './pine/PineEditor.tsx';
import { StrategyTester } from './backtesting/StrategyTester.tsx';
import { AlertDialog } from './alerts/AlertDialog.tsx';

const none = () => () => {};

export function App() {
  const chartRef = useRef<HTMLDivElement>(null), wrapRef = useRef<HTMLDivElement>(null);
  const [e, setE] = useState<ChartEngine | null>(null);
  const [dialog, setDialog] = useState<DialogId>(null);
  const [editInd, setEditInd] = useState<string | null>(null);
  useSyncExternalStore(e?.subscribe ?? none, () => e?.version ?? 0);

  useEffect(() => {      // one engine for the page's lifetime (no StrictMode: the chart and socket are not double-mount safe)
    const s = sanitize(LS.get('chart', null));
    applyUiTheme(s.theme);
    const eng = new ChartEngine(chartRef.current!, wrapRef.current!, s);
    setE(eng);
    eng.init();
    (window as unknown as { chartview: ChartEngine }).chartview = eng;   // for debugging in the console
  }, []);

  useEffect(() => {
    if (!e) return;
    const key = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || document.querySelector('.dlg-back')) return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { setDialog('symbols'); ev.preventDefault(); return; }
      if (ev.altKey && ev.key.toLowerCase() === 'i') { setDialog('indicators'); ev.preventDefault(); return; }
      if (e.key(ev)) ev.preventDefault();
    };
    // buttons must not keep focus, or Space / Enter would press them again instead of driving the replay
    const click = (ev: MouseEvent) => (ev.target as HTMLElement).closest?.('button')?.blur();
    document.addEventListener('keydown', key);
    document.addEventListener('click', click);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('click', click); };
  }, [e]);

  const close = () => setDialog(null);
  const ind = e && editInd ? e.indicators.find((i) => i.uid === editInd) : undefined;
  return (
    <>
      {e ? <TopBar e={e} open={setDialog} /> : <header id="top" />}
      <div id="main">
        {e && <Toolbar e={e} />}
        <div id="chartWrap" ref={wrapRef}>
          <div id="chart" ref={chartRef} />
          {e && <>
            <Legend e={e} onEditInd={setEditInd} />
            {e.toastMsg.text && <div id="toast" className={e.toastMsg.err ? 'err' : ''}>{e.toastMsg.text}</div>}
            <SelBar e={e} />
            <ReplayBar e={e} onJump={() => setDialog('jump')} />
          </>}
        </div>
        {e && <Sidebar e={e} onEditInd={setEditInd} />}
      </div>
      {e && dialog === 'strategy' && <StrategyTester e={e} onClose={close} />}
      {e && <StatusBar e={e} />}
      {e && dialog === 'symbols' && <SymbolSearch e={e} onClose={close} />}
      {e && dialog === 'indicators' && <IndicatorPicker e={e} onClose={close} />}
      {e && dialog === 'settings' && <SettingsDialog e={e} onClose={close} />}
      {e && dialog === 'alerts' && <AlertDialog onClose={close} />}
      {e && dialog === 'pine' && <PineEditor e={e} onClose={close} />}
      {e && dialog === 'jump' && <JumpDialog e={e} onClose={close} />}
      {e && ind && <IndicatorSettings key={ind.uid} e={e} inst={ind} onClose={() => setEditInd(null)} />}
    </>
  );
}
