# deriv-chartview

A self-hosted charting, Pine research, strategy-testing, and alerting app for Deriv markets, built in phases from
[`plan.md`](plan.md). Market data comes straight from Deriv's public WebSocket in the browser. Trading is
paper/simulation only: the application never submits broker orders.

## Run

```bash
python3 -m venv .venv && .venv/bin/pip install -r backend/requirements.txt
cd web && npm install && npm run build && cd ..
.venv/bin/python -m backend          # http://localhost:8090   (python -m backend <port> <host>)
```

Development with hot reload: run the backend as above, then `cd web && npm run dev` (http://localhost:5173, proxies `/api`).

Telegram alerts:

```bash
cp .env.example .env
# TELEGRAM_BOT_TOKEN=123456:replace-with-your-token
# TELEGRAM_CHAT_ID=replace-with-your-chat-id
.venv/bin/python -m backend
```

The backend loads `.env` automatically. `TELEGRAM_BOT_TOKEN` may optionally include the leading `bot` prefix. Keep the
token server-side; it is never written to browser storage.

Tests: `cd web && npm test` (indicator, Pine parser, runtime, and backtest tests) · `.venv/bin/pytest backend` (storage
API tests) ·
`node research/fib/test/parity.mjs` (Fib engine parity).

## Status against plan.md

**Done (phase 1 + 2 core)**

- **Chart types**: candles, hollow candles, OHLC bars, Heikin Ashi (marked "HA"; the legend shows real prices), line, step
  line, area, baseline.
- **Timeframes**: 1m 2m 3m 5m 10m 15m 30m 45m · 1H 2H 3H 4H 6H 8H 12H · 1D 2D 3D · 1W (Monday) · 1M (calendar). Timeframes
  Deriv does not serve are built from a smaller one. Favorite timeframes, live candles, older history loads as you scroll.
- **Chart settings** (gear icon) with live preview: candle body/border/wick colors, line style, precision, background, text,
  font size, grid, crosshair mode/color/style, watermark, bar spacing, right margin, regular/log/percent/indexed-to-100 scale,
  invert, left/right axis, last-price line, countdown to bar close, visible high/low lines, time zone. Five themes (dark,
  light, AMOLED, midnight blue, high contrast). Reset, export and import as JSON.
- **Indicators** (registry in `web/src/indicators/`): SMA, EMA, WMA, HMA, DEMA, TEMA, RMA, Bollinger Bands, Keltner,
  Donchian, Supertrend, Parabolic SAR, RSI, MACD, Stochastic, Stochastic RSI, CCI, Williams %R, ROC, Momentum, Awesome
  Oscillator, ADX/DMI, ATR, Standard Deviation. Searchable picker with categories and favorites, multiple instances, own
  panes (resizable), settings with Inputs / Style / Visibility (per-timeframe) tabs, values in the status line.
- **Drawing tools**: everything from the first version, plus pitchfork, a Fib OTE preset (0.618 / 0.706 / 0.79) and
  Ctrl+C / Ctrl+V / Ctrl+D. Drawings are stored in time/price space.
- **Bar replay**: pick a bar, jump to a date, or random start; step, play at 0.5-64 bars/s. Indicators only see bars up
  to the replay bar; switching timeframe keeps the replay time and shows only closed bars.
- **Workspace**: symbol search (filters, favorites, recent), object tree (drawings + indicators), status bar (connection,
  market, time zone, clock), screenshot PNG, fullscreen, and a Pine Script editor with saved scripts, starter template,
  duplicate/delete actions, local/backend persistence, basic structure diagnostics, and a Run on chart action for
  supported scripts (currently Daily High & Low).
- **Strategy tester**: the Tester button runs the existing Daily Level Reversal Pine signal plus EMA, RSI and MACD
  strategies over loaded candles. It includes next-bar execution, long/short filters, capital sizing, commission,
  spread, slippage, stop/target exits, date ranges, equity curve, drawdown, profit factor, Sharpe, order history,
  execution logs, saved reports, JSON exports, and CSV trade exports.
- **Daily Level Reversal Signals**: on a 1H chart, a sweep of the previous UTC daily high/low arms a setup. A later
  bullish/bearish doji or engulfing candle confirms the reversal. The confirmation window defaults to 24 bars and is
  editable in indicator settings; set it to `0` for same-candle confirmation.
- **Pine inputs**: the Daily Level Reversal adapter exposes level visibility, doji/engulfing confirmation, doji percentage,
  ATR length/buffer, reward/risk, confirmation window, signal box width, and recent-signal count.
- **Alerts**: the Alerts button can send confirmed 1H reversal signals plus follow-up TP/SL events to Telegram.
  Configure R targets such as `1,2,3,4`, enable signal/target/stop alerts, and customize message templates with
  `{symbol}`, `{timeframe}`, `{side}`, `{entry}`, `{stop}`, `{price}`, `{r}`, and `{target1}` placeholders.
- **Storage**: settings, drawings and indicators in the browser, mirrored per key to SQLite (`data/deriv-chartview.db`) by the
  backend. Two open tabs no longer overwrite each other. The first start imports the old app's `data/storage.json`.

**Not yet (later phases)**: Renko / Kagi / line break / P&F / range bars / tick and seconds charts, multi-chart layouts,
watchlists, replay trade log and statistics, paper trading, full Pine execution, screener, synthetic-index
research module, more drawing tools (Gann, harmonic patterns, Elliott, regression channel...), keyboard-shortcut editor.

## Files

| Path | |
|---|---|
| `web/src/chart/ChartEngine.ts` | the chart: data, timeframes, chart types, indicators, replay, drawing input |
| `web/src/chart/settings.ts` | settings schema, defaults, themes |
| `web/src/drawings/engine.js` | drawing tools (ported from the first app), types in `engine.d.ts` |
| `web/src/indicators/` | `ta.ts` math, `registry.ts` indicator definitions |
| `web/src/pine/` | Pine Script editor, saved-script model, and editor diagnostics |
| `web/src/pine/runtime.ts` | Safe adapters for supported Pine overlays |
| `web/src/backtesting/` | Signal adapters, OHLC backtest engine, tester UI and unit tests |
| `web/src/alerts/` | Alert settings, Telegram delivery, and trade-follow-up message templates |
| `web/src/lib/` | Deriv client, timeframe aggregation, time zones, storage sync |
| `web/src/components/` | React UI |
| `backend/` | FastAPI: per-key storage API (SQLite) + serves `web/dist` |
| `research/fib/` | Fib structure engine and its parity test (becomes an example strategy with the script engine) |

Times are stored in UTC. Deriv returns up to 2000 candles per request; synthetic indices have no volume data, so no volume
indicators are offered.

## Screenshots

![Deriv ChartView 1H strategy chart](./R_75_15m_2026-12-18-13-12.png)

![Deriv ChartView reversal indicator](./Screenshot%202026-12-19%20194738.png)

## Credits

Charts by [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/) (Apache 2.0); the logo shown
on the chart is the attribution its license asks for. This project is not affiliated with TradingView or Deriv.
