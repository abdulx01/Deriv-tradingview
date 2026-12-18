# MSNR Chart

A free, self-hosted charting app for Deriv markets, with **bar replay** for manual backtesting and a full set of
**drawing tools** whose settings you can edit. It is a static web page: the browser fetches market data straight from
Deriv's public WebSocket. There is no backend, no account and no token.

Work in progress. The roadmap is built-in indicators, custom indicators in a Pine-compatible script language, a
strategy tester and alerts.

## Run

```bash
cd msnr-chart
python3 server.py            # port 8090; or: python3 server.py <port>
```

Open <http://localhost:8090>. `server.py` saves drawings and tool settings to `data/storage.json`, so they survive
server restarts, port changes and cleared browser data. Any static file server also works, but then settings live only
in that browser's localStorage for that exact host and port.

## Features

- **Chart**
  - Every Deriv symbol, grouped (Derived, Forex, Stock indices, ...).
  - Timeframes 1m / 5m / 15m / 30m / 1H / 4H / 1D, with live candles.
  - **Favorite timeframes**: ▾ lists every timeframe; star (☆/★) the ones to keep in the top bar.
  - Older history loads as you scroll left.
- **Bar replay** (manual backtesting)
  - Click Replay, then a candle. Step with → / ← or play with Space, with a speed selector.
  - Future candles stay hidden.
  - Change timeframe mid-replay and the replay time is kept.
  - Long / short position tools show live whether the stop or the target was hit first.
- **Drawing tools**, grouped in the left toolbar (› opens each group's menu):
  - Lines: trend line, ray, extended line, arrow, horizontal line, horizontal ray, vertical line, cross line, parallel channel
  - Fibonacci: fib retracement, trend-based fib extension
  - Shapes: rectangle, ellipse, brush
  - Positions & measure: long position, short position, price & date range
  - Text
- **Favorite tools**: star any tool in its group menu (›) to add it to the floating favorites bar on the chart.
- **Editing drawings**
  - Double-click a drawing (or ⚙ in its toolbar) to open its settings: colors, width, style, extend left/right,
    background, labels, text.
  - Fib tools have a levels table: add, remove or recolor levels, and enter your own values (e.g. 0.654, 0.822).
  - Position tools: R multiple, account size and risk %, which give the quantity.
  - **Save as default** makes every new drawing of that tool start with your settings; **Reset** restores the
    built-in ones.
  - Drag a drawing or its handles. The floating toolbar has color, width, lock, clone and delete. Undo / redo with
    Ctrl+Z / Ctrl+Y.
  - Object list: select, hide, lock or delete any drawing.
  - Toolbar toggles: magnet (snap to OHLC), stay in drawing mode, lock all, hide all, remove all.
- **Storage**: drawings (per symbol), tool defaults and UI settings are saved in the browser and, with `server.py`, in
  `data/storage.json`. Drawings stay in place across timeframes.

Times are UTC. Deriv returns up to 2000 candles per request; synthetic indices have no volume data.

## Files

| File | |
|---|---|
| `index.html`, `style.css` | page and layout |
| `js/data.js` | Deriv WebSocket client: paced requests, retries, live subscriptions, reconnect |
| `js/drawings.js` | drawing tools: tool registry, geometry, rendering, settings dialog, undo |
| `js/app.js` | chart, replay, toolbar, object list |
| `js/fib.js`, `test/` | a Fib structure engine and its parity test. It becomes an example strategy script once the script engine lands. |

## Credits

Charts by [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/) (Apache 2.0); the logo
shown on the chart is the attribution its license asks for. This project is not affiliated with TradingView or Deriv.
