import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { ChartEngine } from '../chart/ChartEngine.ts';
import { loadPineScripts, type PineScript } from '../pine/model.ts';
import { type PineInputMeta, type PineLiteral } from '../pine/parser.ts';
import { LS } from '../lib/storage.ts';
import {
  runBacktest,
  strategyCatalog,
  type BacktestConfig,
  type BacktestResult,
} from './engine.ts';
import type { Bars } from '../indicators/registry.ts';

type TesterTab = 'overview' | 'performance' | 'trades' | 'orders' | 'drawdown' | 'settings' | 'optimization' | 'robustness' | 'visual' | 'logs';
const TABS: [TesterTab, string][] = [
  ['overview', 'Overview'], ['performance', 'Performance'], ['trades', 'Trade History'], ['orders', 'Order History'],
  ['drawdown', 'Drawdown'], ['settings', 'Strategy Settings'], ['optimization', 'Optimization'],
  ['robustness', 'Robustness Testing'], ['visual', 'Visual Backtesting'], ['logs', 'Execution Logs'],
];

const DEFAULT_CONFIG: BacktestConfig = {
  initialCapital: 10000, positionSizePct: 100, commissionPct: 0.1, slippagePct: 0, spreadPct: 0,
  stopLossPct: 0, takeProfitPct: 0, allowLong: true, allowShort: true, executionModel: 'next-bar-open',
};

interface StoredReport {
  id: string;
  createdAt: number;
  symbol: string;
  timeframe: string;
  strategy: string;
  config: BacktestConfig;
  result: BacktestResult;
}

function asBars(source: ChartEngine['bars']): Bars {
  return {
    t: source.map((bar) => bar.t), o: source.map((bar) => bar.o), h: source.map((bar) => bar.h),
    l: source.map((bar) => bar.l), c: source.map((bar) => bar.c),
  };
}

function money(value: number) {
  if (!Number.isFinite(value)) return '—';
  return `${value < 0 ? '-' : value > 0 ? '+' : ''}$${Math.abs(value).toFixed(2)}`;
}

function percent(value: number) {
  return `${value < 0 ? '-' : value > 0 ? '+' : ''}${Math.abs(value).toFixed(2)}%`;
}

function dateValue(value: string): number | undefined {
  if (!value) return undefined;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time / 1000 : undefined;
}

function loadReports(): StoredReport[] {
  const saved = LS.get<unknown>('backtestReports', []);
  return Array.isArray(saved) ? saved.filter((item): item is StoredReport => !!item && typeof item === 'object' && typeof (item as StoredReport).id === 'string') : [];
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  URL.revokeObjectURL(url);
}

function csv(result: BacktestResult) {
  const header = 'Trade ID,Side,Entry Time,Exit Time,Entry Price,Exit Price,Quantity,Gross PnL,Net PnL,Commission,Spread,Slippage,Exit Reason\n';
  const rows = result.trades.map((trade) => [
    trade.id, trade.side, new Date(trade.entryTime * 1000).toISOString(), new Date(trade.exitTime * 1000).toISOString(),
    trade.entryPrice, trade.exitPrice, trade.quantity, trade.grossPnl, trade.pnl, trade.fees, trade.spreadCost,
    trade.slippageCost, trade.exitReason,
  ].map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','));
  return header + rows.join('\n');
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'dn' }) {
  return <div className="strategy-metric"><span>{label}</span><strong className={tone ?? ''}>{value}</strong></div>;
}

function EquityChart({ result }: { result: BacktestResult }) {
  if (result.equity.length < 2) return <div className="strategy-empty-chart">Not enough candles for an equity curve.</div>;
  const width = 720, height = 178, pad = 12;
  const values = result.equity.map((point) => point.value), lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const points = result.equity.map((point, index) => {
    const x = pad + (index / Math.max(1, result.equity.length - 1)) * (width - pad * 2);
    const y = height - pad - ((point.value - lo) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return (
    <div className="strategy-equity-chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Equity curve">
        <line x1={pad} x2={width - pad} y1={height - pad} y2={height - pad} className="strategy-grid-line" />
        <polyline points={points} fill="none" className={`strategy-line ${result.endingCapital >= result.initialCapital ? 'up' : 'dn'}`} />
      </svg>
      <div className="strategy-chart-labels"><span>${hi.toFixed(0)}</span><span>${lo.toFixed(0)}</span></div>
    </div>
  );
}

function Field({ label, value, onChange, suffix, step = '0.1' }: {
  label: string; value: number; onChange: (value: number) => void; suffix?: string; step?: string;
}) {
  return <label className="strategy-field"><span>{label}</span><div><input type="number" value={value} min="0" step={step} onChange={(event) => onChange(Number(event.target.value))} />{suffix && <em>{suffix}</em>}</div></label>;
}

function PineInput({ meta, value, onChange }: { meta: PineInputMeta; value: PineLiteral; onChange: (value: PineLiteral) => void }) {
  const numberType = meta.type === 'int' || meta.type === 'float';
  if (numberType) return <label className="strategy-field"><span title={meta.tooltip}>{meta.title}</span><input type="number" value={typeof value === 'number' ? value : ''} min={meta.min} max={meta.max} step={meta.step ?? (meta.type === 'int' ? 1 : 0.01)} onChange={(event) => onChange(meta.type === 'int' ? Number.parseInt(event.target.value, 10) : Number(event.target.value))} /></label>;
  if (meta.type === 'bool') return <label className="strategy-check-label"><input type="checkbox" checked={value === true} onChange={(event) => onChange(event.target.checked)} /> {meta.title}</label>;
  if (meta.options?.length) return <label className="strategy-field"><span>{meta.title}</span><select value={String(value ?? '')} onChange={(event) => onChange(event.target.value)}>{meta.options.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>;
  return <label className="strategy-field"><span title={meta.tooltip}>{meta.title}</span><input type="text" value={String(value ?? '')} onChange={(event) => onChange(event.target.value)} /></label>;
}

function ReportEmpty({ title, detail }: { title: string; detail: string }) {
  return <div className="strategy-empty"><strong>{title}</strong><span>{detail}</span></div>;
}

function UnsupportedTab({ tab }: { tab: string }) {
  return <ReportEmpty title={`${tab} is not enabled yet`} detail="This surface is reserved for a later execution-engine phase. No simulated values are shown here." />;
}

export function StrategyTester({ e, onClose }: { e: ChartEngine; onClose: () => void }) {
  const [scripts] = useState<PineScript[]>(loadPineScripts);
  const [selectedId, setSelectedId] = useState('pine:daily-reversal');
  const [config, setConfig] = useState<BacktestConfig>(DEFAULT_CONFIG);
  const [inputValues, setInputValues] = useState<Record<string, PineLiteral>>({});
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const [tab, setTab] = useState<TesterTab>('overview');
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [reports, setReports] = useState<StoredReport[]>(loadReports);
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [height, setHeight] = useState(() => LS.get('strategyPanelHeight', 430));
  const cancelRef = useRef(0);
  const catalog = useMemo(() => strategyCatalog(scripts.map(({ id, name, code }) => ({ id, name, code }))), [scripts]);
  const strategy = catalog.find((item) => item.id === selectedId) ?? catalog[0];
  const bars = useMemo(() => asBars(e.bars), [e.version]);
  const builtIns = catalog.filter((item) => item.source === 'built-in');
  const pine = catalog.filter((item) => item.source === 'pine');
  const metadata = strategy?.metadata;

  useEffect(() => {
    const defaults = Object.fromEntries((metadata?.inputs ?? []).map((input) => [input.id, input.defaultValue]));
    setInputValues(defaults);
    setResult(null);
  }, [metadata, selectedId]);

  const update = (patch: Partial<BacktestConfig>) => { setConfig((current) => ({ ...current, ...patch })); setResult(null); };
  const run = useCallback(() => {
    const id = ++cancelRef.current;
    if (!strategy || !strategy.compatible || bars.c.length < 2) return;
    setRunning(true); setProgress(8); setResult(null);
    const started = performance.now();
    window.setTimeout(() => {
      if (cancelRef.current !== id) return;
      setProgress(35);
      const next = runBacktest(bars, strategy, {
        ...config, inputOverrides: inputValues, from: dateValue(fromText), to: dateValue(toText),
      });
      if (cancelRef.current !== id) return;
      setProgress(100); setElapsed(performance.now() - started); setResult(next); setRunning(false);
    }, 0);
  }, [bars, config, fromText, inputValues, strategy, toText]);

  useEffect(() => {
    const timer = window.setTimeout(run, 0);
    return () => window.clearTimeout(timer);
  }, [e.sym, e.tf.id, bars.c.length]); // rerun when a dataset/bar is available, not on every live tick update

  const cancel = () => { cancelRef.current++; setRunning(false); setProgress(0); };
  const saveReport = () => {
    if (!result || !strategy) return;
    const report: StoredReport = {
      id: `backtest-${Date.now().toString(36)}`, createdAt: Date.now(), symbol: e.sym, timeframe: e.tf.label,
      strategy: strategy.name, config, result,
    };
    const next = [report, ...reports].slice(0, 20);
    setReports(next); LS.set('backtestReports', next);
  };
  const exportJson = () => result && download(`${e.sym}-${e.tf.label}-backtest.json`, JSON.stringify({ strategy: strategy?.name, symbol: e.sym, timeframe: e.tf.label, config, result }, null, 2), 'application/json');
  const exportCsv = () => result && download(`${e.sym}-${e.tf.label}-trades.csv`, csv(result), 'text/csv');
  const reset = () => { cancel(); setResult(null); setElapsed(0); setTab('overview'); };
  const beginResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (maximized) return;
    const startY = event.clientY, startHeight = height;
    const move = (next: PointerEvent) => {
      const nextHeight = Math.max(260, Math.min(window.innerHeight - 100, startHeight - (next.clientY - startY)));
      setHeight(nextHeight); LS.set('strategyPanelHeight', nextHeight);
    };
    const end = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end);
  };

  const metrics = result ? (
    <div className="strategy-metrics">
      <Metric label="Net profit" value={money(result.netProfit)} tone={result.netProfit >= 0 ? 'up' : 'dn'} />
      <Metric label="Return" value={percent(result.netProfitPct)} tone={result.netProfitPct >= 0 ? 'up' : 'dn'} />
      <Metric label="Max drawdown" value={percent(-result.maxDrawdownPct)} tone="dn" />
      <Metric label="Win rate" value={`${result.winRate.toFixed(1)}%`} />
      <Metric label="Profit factor" value={result.profitFactor === Infinity ? '∞' : result.profitFactor.toFixed(2)} />
      <Metric label="Total trades" value={String(result.totalTrades)} />
    </div>
  ) : null;

  const content = !strategy?.compatible
    ? <ReportEmpty title="This script cannot be executed by the safe adapter." detail="Only strategy() scripts with a supported adapter are eligible. The script was not silently treated as a successful backtest." />
    : !result
      ? <ReportEmpty title={running ? 'Running backtest…' : 'No results yet'} detail={running ? `${progress}% · ${bars.c.length.toLocaleString()} candles queued` : 'Configure the strategy and press Run backtest.'} />
      : tab === 'overview'
        ? <><div className="strategy-report-head"><div><h2>{strategy.name}</h2><p>{e.symbol?.name ?? e.sym} · {e.tf.label} · {bars.c.length.toLocaleString()} candles</p></div><span className="strategy-data-badge">{result.executionModel}</span></div>{metrics}<div className="strategy-card"><div className="strategy-card-head"><h3>Equity curve</h3><span>Ending balance <b>{money(result.endingCapital)}</b></span></div><EquityChart result={result} /></div></>
        : tab === 'performance'
          ? <><div className="strategy-report-head"><div><h2>Performance</h2><p>Calculated from the execution ledger, not hardcoded values.</p></div></div>{metrics}<div className="strategy-stat-list strategy-wide-stat"><h3>Cost and risk reconciliation</h3><div><span>Commission paid</span><b>{money(-result.commissionPaid)}</b></div><div><span>Spread cost</span><b>{money(-result.spreadCost)}</b></div><div><span>Slippage cost</span><b>{money(-result.slippageCost)}</b></div><div><span>Average trade</span><b>{money(result.averageTrade)}</b></div><div><span>Sharpe ratio</span><b>{result.sharpe.toFixed(2)}</b></div><div><span>Long / short trades</span><b>{result.longTrades} / {result.shortTrades}</b></div></div></>
          : tab === 'trades'
            ? <div className="strategy-trades strategy-trades-full"><div className="strategy-card-head"><h3>Closed trades</h3><span>{result.totalTrades} closed</span></div><div className="strategy-table-wrap"><table><thead><tr><th>ID</th><th>Side</th><th>Entry</th><th>Exit</th><th>Qty</th><th>Gross</th><th>Net</th><th>Exit reason</th></tr></thead><tbody>{result.trades.map((trade) => <tr key={trade.id}><td>{trade.id}</td><td className={trade.side === 'long' ? 'up' : 'dn'}>{trade.side.toUpperCase()}</td><td>{new Date(trade.entryTime * 1000).toLocaleString()}</td><td>{new Date(trade.exitTime * 1000).toLocaleString()}</td><td>{trade.quantity.toFixed(4)}</td><td>{money(trade.grossPnl)}</td><td className={trade.pnl >= 0 ? 'up' : 'dn'}>{money(trade.pnl)}</td><td>{trade.exitReason}</td></tr>)}</tbody></table></div></div>
            : tab === 'orders'
              ? <div className="strategy-trades strategy-trades-full"><div className="strategy-card-head"><h3>Order history</h3><span>{result.orders.length} orders · {result.executions.length} fills</span></div><div className="strategy-table-wrap"><table><thead><tr><th>ID</th><th>Type</th><th>Side</th><th>Qty</th><th>Status</th><th>Fill price</th><th>Time</th></tr></thead><tbody>{result.orders.map((order) => { const fill = result.executions.find((item) => item.orderId === order.id); return <tr key={order.id}><td>{order.id}</td><td>{order.type}</td><td className={order.side === 'long' ? 'up' : 'dn'}>{order.side}</td><td>{order.quantity.toFixed(4)}</td><td>{order.status}</td><td>{fill?.price.toFixed(4) ?? '—'}</td><td>{fill ? new Date(fill.time * 1000).toLocaleString() : '—'}</td></tr>; })}</tbody></table></div></div>
              : tab === 'drawdown'
                ? <><div className="strategy-report-head"><div><h2>Drawdown</h2><p>Underwater values are derived from the marked-to-market equity series.</p></div></div><div className="strategy-card"><EquityChart result={result} /></div><div className="strategy-stat-list strategy-wide-stat"><div><span>Maximum drawdown</span><b className="dn">{money(-result.maxDrawdown)}</b></div><div><span>Relative drawdown</span><b className="dn">{percent(-result.maxDrawdownPct)}</b></div></div></>
                : tab === 'settings'
                  ? <ReportEmpty title="Strategy settings are in the left panel." detail="Parsed Pine inputs are shown below the execution settings. Script properties are reported without being silently applied unless the adapter supports them." />
                  : tab === 'logs'
                    ? <div className="strategy-trades strategy-trades-full"><div className="strategy-card-head"><h3>Execution logs</h3><span>{result.events.length} events</span></div>{result.warnings.map((warning) => <div className="strategy-log warning" key={warning}>WARNING · {warning}</div>)}<div className="strategy-table-wrap"><table><thead><tr><th>Time</th><th>Event</th><th>Message</th></tr></thead><tbody>{result.events.slice(-500).map((event, index) => <tr key={`${event.time}-${index}`}><td>{new Date(event.time * 1000).toLocaleString()}</td><td>{event.type}</td><td>{event.message}</td></tr>)}</tbody></table></div></div>
                    : <UnsupportedTab tab={TABS.find(([id]) => id === tab)?.[1] ?? tab} />;

  return (
    <section className={`tester-panel${maximized ? ' maximized' : ''}${minimized ? ' minimized' : ''}`} style={maximized ? undefined : { height }} aria-label="Strategy Tester">
      <div className="tester-resize-handle" onPointerDown={beginResize} />
      <header className="tester-header">
        <div className="tester-title"><strong>Strategy Tester</strong><span>{strategy?.name ?? 'No strategy'} · {e.sym} · {e.tf.label}</span></div>
        <div className="tester-status">{running ? `Running ${progress}%` : result ? `${result.totalTrades} trades · ${(elapsed / 1000).toFixed(2)}s` : 'Ready'}</div>
        <div className="tester-actions">
          <button className="btn sm on" onClick={run} disabled={running || !strategy?.compatible}>▶ Run backtest</button>
          {running && <button className="btn sm" onClick={cancel}>Stop</button>}
          <button className="btn sm" onClick={reset}>Reset</button>
          <button className="btn sm" onClick={saveReport} disabled={!result}>Save report</button>
          <button className="btn sm" onClick={exportJson} disabled={!result}>JSON</button>
          <button className="btn sm" onClick={exportCsv} disabled={!result}>CSV</button>
          <button className="ib" title={minimized ? 'Restore panel' : 'Minimize panel'} onClick={() => setMinimized((value) => !value)}>{minimized ? '□' : '—'}</button>
          <button className="ib" title={maximized ? 'Restore size' : 'Fullscreen'} onClick={() => setMaximized((value) => !value)}>□</button>
          <button className="ib" title="Close tester" onClick={onClose}>×</button>
        </div>
      </header>
      {!minimized && <div className="tester-body">
        <aside className="strategy-controls">
          <div className="strategy-section">
            <label className="strategy-select-label"><span>Strategy</span><select value={strategy?.id ?? ''} onChange={(event) => setSelectedId(event.target.value)}><optgroup label="Built-in strategies">{builtIns.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>{pine.length > 0 && <optgroup label="Pine strategy scripts">{pine.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>}</select></label>
            <p className="strategy-description">{strategy?.description}</p>
            {metadata && <div className="strategy-support supported">✓ Pine v{metadata.version ?? '?'} {metadata.kind} · {metadata.inputs.length} inputs · source {metadata.sourceHash}</div>}
          </div>
          <div className="strategy-section"><h3>Capital & sizing</h3><Field label="Initial capital" value={config.initialCapital} step="100" onChange={(value) => update({ initialCapital: value })} /><Field label="Position size" value={config.positionSizePct} suffix="%" onChange={(value) => update({ positionSizePct: value })} /></div>
          <div className="strategy-section"><h3>Execution</h3><label className="strategy-field"><span>Model</span><select value={config.executionModel} onChange={(event) => update({ executionModel: event.target.value as BacktestConfig['executionModel'] })}><option value="next-bar-open">Next bar open</option><option value="bar-close">Bar close</option></select></label><Field label="Commission" value={config.commissionPct} suffix="%" onChange={(value) => update({ commissionPct: value })} /><Field label="Spread" value={config.spreadPct ?? 0} suffix="%" onChange={(value) => update({ spreadPct: value })} /><Field label="Slippage" value={config.slippagePct} suffix="%" onChange={(value) => update({ slippagePct: value })} /></div>
          <div className="strategy-section"><h3>Risk exits <small>0 = off</small></h3><Field label="Stop loss" value={config.stopLossPct} suffix="%" onChange={(value) => update({ stopLossPct: value })} /><Field label="Take profit" value={config.takeProfitPct} suffix="%" onChange={(value) => update({ takeProfitPct: value })} /></div>
          <div className="strategy-section"><h3>Date range</h3><label className="strategy-field"><span>From</span><input type="datetime-local" value={fromText} onChange={(event) => { setFromText(event.target.value); setResult(null); }} /></label><label className="strategy-field"><span>To</span><input type="datetime-local" value={toText} onChange={(event) => { setToText(event.target.value); setResult(null); }} /></label></div>
          <div className="strategy-section strategy-checks"><label><input type="checkbox" checked={config.allowLong} onChange={(event) => update({ allowLong: event.target.checked })} /> Long trades</label><label><input type="checkbox" checked={config.allowShort} onChange={(event) => update({ allowShort: event.target.checked })} /> Short trades</label></div>
          {metadata?.inputs.length ? <div className="strategy-section"><h3>Pine inputs</h3>{metadata.inputs.map((input) => <PineInput key={input.id} meta={input} value={inputValues[input.id] ?? input.defaultValue} onChange={(value) => { setInputValues((current) => ({ ...current, [input.id]: value })); setResult(null); }} />)}</div> : null}
          <div className="strategy-section"><h3>Saved reports <small>{reports.length}</small></h3>{reports.slice(0, 5).map((report) => <button className="strategy-report-row" key={report.id} onClick={() => setResult(report.result)}><span>{report.strategy}</span><small>{new Date(report.createdAt).toLocaleString()}</small></button>)}{!reports.length && <span className="muted small">No saved reports.</span>}</div>
          <p className="strategy-note">Candle simulation uses loaded historical OHLC only. Modeled spread/slippage are assumptions; no broker orders are submitted.</p>
        </aside>
        <main className="strategy-report"><nav className="tester-tabs">{TABS.map(([id, label]) => <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>)}</nav>{content}</main>
      </div>}
    </section>
  );
}
