# **TradingView Clone – Complete Feature & Customization Specification**

If you're building a TradingView alternative, aim to build a **professional charting, technical analysis, market research, backtesting and trading terminal**, rather than just a candlestick chart application.

I'm assuming you want a fully functional, real-world application with live market data, working drawing tools, indicators, persistent settings, alerts, strategy execution and broker integration — not a static UI clone.

The following can serve as a master development specification for your coding agent.

## **1. Main application layout**

Proposed desktop terminal layout — illustrative market values, not live data.

| Interface area   | Purpose                                                    |
| ---------------- | ---------------------------------------------------------- |
| Top toolbar      | Symbol, timeframe, chart type, indicators, alerts, layouts |
| Left toolbar     | Drawing and technical analysis tools                       |
| Center workspace | Interactive charts and indicator panes                     |
| Right sidebar    | Watchlist, alerts, news, instrument details                |
| Bottom panel     | Script editor, strategy tester, screener, trading terminal |
| Status bar       | Connection status, timezone, session and clock             |

Every panel should support resizing, collapsing, fullscreen, docking and persistent layout preferences.

TradingView's official feature catalog includes hundreds of built-in studies, over 90 drawing tools, scripting, historical replay, cloud alerts and financial analysis. Those are useful benchmarks for your application.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://www.tradingview.com\&sz=32)

Power Up Your Analysis & Trading+1



# **2. Advanced charting engine**

## **2.1 Chart types**

Candlestick

Hollow candles

OHLC bars

Line

Area

Baseline

Heikin Ashi

Renko

Line break

Kagi

Point & Figure

Range bars

Step line

High-Low

Volume candles

Footprint

TPO profile

Tick chart

Each chart type should have its own calculation logic and configuration. Renko, Heikin Ashi and other synthetic chart representations must not be mistaken for actual executable market prices.

## **2.2 Timeframes**

| Category | Supported intervals                     |
| -------- | --------------------------------------- |
| Tick     | 1T, 10T, 100T, 1,000T                   |
| Seconds  | 1s, 5s, 10s, 15s, 30s, 45s              |
| Minutes  | 1m, 2m, 3m, 5m, 10m, 15m, 20m, 30m, 45m |
| Hours    | 1H, 2H, 3H, 4H, 6H, 8H, 12H             |
| Days     | 1D, 2D, 3D                              |
| Weeks    | 1W, 2W                                  |
| Months   | 1M, 3M, 6M, 12M                         |
| Custom   | User-defined tick or time interval      |

Support favorite timeframes, keyboard switching, custom session boundaries and real-time candle aggregation.

## **2.3 Chart interactions**

- Smooth horizontal and vertical scrolling.
- Mouse-wheel and pinch zoom.
- Drag-to-pan navigation.
- Automatic and manual price scaling.
- Infinite historical scrolling with lazy loading.
- Crosshair synchronization.
- Jump to specific date and time.
- Reset chart position.
- Return to latest candle.
- Fullscreen and distraction-free mode.
- Multiple indicator panes.
- Resizable indicator panes.
- Symbol comparison and overlays.
- Independent price scales.
- Countdown to candle close.
- Bid, ask and spread visualization.
- Market session separators.
- Historical gaps and missing-data indicators.

# **3. Complete chart customization**

The settings system should allow users to customize virtually every visual element.

### **Interactive chart customization example**

CandlesBarsLine

Background

Bullish candles

Bearish candles

Bar spacing

13px

Grid lines

Candle wicks

Candle borders

Crosshair

Volume

Last price line

Reset defaults Copy settings JSON

## **3.1 Symbol settings**

| Setting        | Customization                                     |
| -------------- | ------------------------------------------------- |
| Candle body    | Bullish and bearish colors, opacity               |
| Candle borders | Color, thickness, visibility                      |
| Wicks          | Independent bullish and bearish colors            |
| Bar width      | Width and spacing                                 |
| Price source   | Bid, ask, mid, last traded price                  |
| Precision      | Automatic or custom decimal places                |
| Session        | Regular, extended, custom                         |
| Adjustment     | Dividends, splits, continuous futures adjustments |

## **3.2 Canvas settings**

| Setting             | Customization                      |
| ------------------- | ---------------------------------- |
| Background          | Solid, gradient, custom color      |
| Vertical grid       | Color, opacity, visibility         |
| Horizontal grid     | Color, opacity, visibility         |
| Crosshair           | Color, width, solid/dashed/dotted  |
| Watermark           | Symbol, timeframe, custom text     |
| Typography          | Font family, size, color           |
| Pane separators     | Color and thickness                |
| Chart margins       | Top, bottom and right spacing      |
| Session background  | Custom colors for trading sessions |
| Navigation controls | Always show, hover, hidden         |

## **3.3 Price scale settings**

- Linear, logarithmic, percentage and indexed-to-100 scales.
- Inverted price scale.
- Left or right axis placement.
- Multiple independent scales.
- Lock price-to-bar ratio.
- Scale labels for indicators and drawings.
- Bid/ask price labels.
- High and low price labels.
- Previous close line.
- Last traded price line.
- Countdown timer.
- Automatic price formatting.
- Custom currency and unit display.

## **3.4 Status line settings**

Symbol name, exchange, market status, timeframe, OHLC values, percentage change, absolute change, volume, indicator names, indicator inputs and indicator values should all be individually configurable.

## **3.5 Application themes**

Provide dark, light, AMOLED black, midnight blue, high-contrast and custom themes. Allow users to import and export theme JSON files, save presets and synchronize themes across devices.

# **4. Drawing tools — comprehensive library**

## **4.1 Trendline tools**

Trend line

Ray

Horizontal line

Horizontal ray

Vertical line

Cross line

Extended line

Parallel channel

Regression channel

Flat channel

Disjoint channel

Pitchfork

Additional tools: info line, trend angle, Schiff pitchfork, modified Schiff pitchfork and inside pitchfork.

## **4.2 Fibonacci and Gann tools**

**Fib retracement**

**Gann / Fibonacci fan**

| Fibonacci tools                | Gann tools         |
| ------------------------------ | ------------------ |
| Fibonacci retracement          | Gann box           |
| Trend-based Fib extension      | Gann square        |
| Fibonacci channel              | Gann square fixed  |
| Fibonacci time zone            | Gann fan           |
| Fibonacci speed resistance fan | Custom Gann angles |
| Fibonacci arcs                 | Gann time cycles   |
| Fibonacci circles              |                    |
| Fibonacci spiral               |                    |
| Trend-based Fib time           |                    |
| Fibonacci wedge                |                    |

Fibonacci settings must support unlimited custom levels, individual level colors, line thickness, opacity, reverse mode, logarithmic calculations, extensions, price labels and percentage labels.

Include a custom retracement preset containing **0.618, 0.706 and 0.79**, which matches your existing Fibonacci trading approach.

## **4.3 Pattern tools**

| Category     | Tools                                                                 |
| ------------ | --------------------------------------------------------------------- |
| Harmonic     | XABCD, ABCD, Cypher, Gartley, Bat, Butterfly, Crab, Shark             |
| Elliott Wave | Impulse, correction, triangle, double combination, triple combination |
| Classical    | Head and shoulders, inverse head and shoulders, triangle              |
| Cycles       | Time cycles, cyclic lines, sine wave                                  |
| Custom       | User-defined multi-point patterns                                     |

## **4.4 Forecasting and measurement tools**

**Long position**

**Short position**

Support long position, short position, price range, date range, combined date and price range, projection, forecast, bar pattern, ghost feed, anchored VWAP, anchored volume profile and fixed-range volume profile.

Position tools should calculate quantity, monetary risk, account percentage risk, reward-to-risk ratio, ticks, points, pips, fees and estimated margin using the selected instrument's contract specifications.

## **4.5 Shapes and annotations**

| Shapes            | Annotation tools |
| ----------------- | ---------------- |
| Rectangle         | Text             |
| Rotated rectangle | Anchored text    |
| Circle            | Note             |
| Ellipse           | Price note       |
| Triangle          | Price label      |
| Polyline          | Callout          |
| Path              | Comment          |
| Arc               | Pin              |
| Curve             | Signpost         |
| Double curve      | Table            |
| Brush             | Image            |
| Highlighter       | Emoji and icons  |
| Arrow             | Custom markers   |

## **4.6 Drawing object customization**

Every drawing must support the following where applicable:

- Line color, fill color and opacity.
- Line width and dash style.
- Exact price and timestamp coordinates.
- Editable control points.
- Left and right extensions.
- Text, font size, alignment and rotation.
- Price and time labels.
- Timeframe-specific visibility.
- Lock, unlock, hide and show.
- Duplicate, copy and paste.
- Bring forward and send backward.
- Group and ungroup.
- Rename objects.
- Save drawing templates.
- Attach alerts.
- Snap to OHLC or indicator values.
- Synchronize across layouts.
- Undo and redo.
- Multi-object selection and deletion.

Drawing coordinates must be stored in **price and time space**, not screen pixels, so objects remain correctly positioned during zooming, resizing and timeframe changes.

# **5. Technical indicator library**

TradingView has hundreds of native studies and a much larger community ecosystem. For your implementation, create an extensible indicator registry rather than hardcoding each indicator into the chart component.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://www.tradingview.com\&sz=32)

Power Up Your Analysis & Trading



| Category             | Indicators                                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Moving averages      | SMA, EMA, WMA, HMA, DEMA, TEMA, RMA, VWMA, ALMA, KAMA, ZLEMA, T3                                                  |
| Momentum             | RSI, Stochastic, Stochastic RSI, MACD, ROC, Momentum, CCI, Williams %R, TSI, TRIX                                 |
| Trend                | Supertrend, ADX, DMI, Aroon, Ichimoku, Parabolic SAR, Vortex                                                      |
| Volatility           | ATR, Bollinger Bands, Keltner Channels, Donchian Channels, Standard Deviation, Historical Volatility              |
| Volume               | Volume, OBV, MFI, CMF, VWAP, Anchored VWAP, Accumulation/Distribution, PVT                                        |
| Oscillators          | Awesome Oscillator, Ultimate Oscillator, Fisher Transform, Detrended Price Oscillator, Chande Momentum Oscillator |
| Support/resistance   | Pivot Points, CPR, fractals, ZigZag, previous highs/lows, session highs/lows                                      |
| Statistical          | Linear Regression, correlation, covariance, Z-score, beta, variance                                               |
| Order flow           | Cumulative Volume Delta, footprint, volume imbalance, delta divergence, open interest                             |
| Market structure     | BOS, CHoCH, MSS, swing highs/lows, liquidity sweeps                                                               |
| Smart Money Concepts | Order blocks, breaker blocks, FVG, inverse FVG, mitigation blocks, premium/discount zones                         |
| Pattern recognition  | Engulfing, doji, hammer, shooting star, morning star, evening star, inside bar                                    |
| Session analysis     | Asian, London, New York, opening range, session VWAP                                                              |
| Volume profile       | Visible-range, fixed-range, session, periodic and anchored volume profile                                         |

SMC and other automated pattern indicators should use explicitly defined, configurable detection rules because there is no universally accepted implementation.

## **5.1 Indicator settings**

Every indicator should open a configuration dialog with four tabs.

### **Moving Average**

InputsStyleVisibilityAlerts

Length

Source

Close

Offset

Timeframe

Chart

DefaultsCopy configuration

## **5.2 Indicator management**

Include searchable indicator dialogs, categories, favorites, recently used indicators, indicator templates, multiple instances of the same indicator, indicator-on-indicator calculations, custom data sources, separate panes and multi-timeframe calculations.

Indicators must distinguish confirmed candle values from intrabar values and disclose repainting behavior.

# **6. Multi-chart workspace**

1 chart

2 charts

2 charts

3 charts

4 charts

6 charts

8 charts

16 charts

| Feature              | Functionality                      |
| -------------------- | ---------------------------------- |
| Layouts              | Single chart through 16-chart grid |
| Symbol sync          | Same symbol across selected charts |
| Timeframe sync       | Same interval across charts        |
| Crosshair sync       | Match cursor timestamps            |
| Drawing sync         | Share compatible drawings          |
| Date range sync      | Match visible time ranges          |
| Replay sync          | Replay several charts together     |
| Independent settings | Separate indicators and styles     |
| Custom layouts       | Drag, resize, maximize, reorder    |
| Cloud storage        | Named layouts with autosave        |
| Sharing              | Read-only or collaborative links   |

# **7. Watchlist and instrument search**

Support stocks, forex, cryptocurrency, futures, options, commodities, indices, ETFs, bonds and synthetic indices.

| Watchlist feature   | Details                                         |
| ------------------- | ----------------------------------------------- |
| Multiple watchlists | Create, rename, duplicate and delete            |
| Organization        | Groups, sections, drag-and-drop sorting         |
| Custom columns      | Last price, change, spread, volume, bid, ask    |
| Color flags         | Custom symbol tags                              |
| Import/export       | CSV, TXT, JSON                                  |
| Live updates        | Streaming quotes                                |
| Search              | Symbol, name, exchange, asset type              |
| Filters             | Market, provider, country, currency             |
| Alerts              | Monitor selected or all symbols                 |
| Quick chart         | Mini chart on hover                             |
| Context menu        | Open chart, trade, compare, add alert           |
| Instrument details  | Contract size, tick size, trading hours, margin |

# **8. Real-time market data infrastructure**

This is one of the most important parts of the application. A professional terminal cannot rely on randomly generated candles.

## **8.1 Data providers**

| Provider                | Intended market                                      |
| ----------------------- | ---------------------------------------------------- |
| Binance API             | Cryptocurrency                                       |
| Coinbase API            | Cryptocurrency                                       |
| Kraken API              | Cryptocurrency                                       |
| Deriv API               | Supported synthetic and financial market instruments |
| MetaTrader 5 bridge     | Broker-provided instruments                          |
| OANDA API               | Forex and supported CFDs                             |
| Interactive Brokers API | Multi-asset markets                                  |
| Alpaca API              | Supported stocks and crypto                          |
| Licensed exchange feeds | Equities, futures, options                           |
| CSV/Parquet import      | Offline research and backtesting                     |

Access, redistribution rights, historical coverage and available trading endpoints vary by provider.

## **8.2 Market data requirements**

- Historical tick and OHLCV retrieval.
- Real-time WebSocket subscriptions.
- Incremental candle updates.
- Bid and ask tick storage.
- Automatic reconnection with backoff.
- Missing-data backfill.
- Duplicate and out-of-order tick handling.
- Exchange timestamp normalization.
- Market holiday and session handling.
- Tick-to-candle aggregation.
- Historical data pagination.
- Data integrity validation.
- Provider rate-limit handling.
- Live, delayed, disconnected and stale-data status.
- Data export in CSV, JSON and Parquet.
- Market depth and trade streams where available.

# **9. Alert system**

Alerts should execute on the backend even when the user's browser is closed.

| Alert type      | Conditions                                            |
| --------------- | ----------------------------------------------------- |
| Price           | Above, below, crossing, entering range, exiting range |
| Percentage      | Price change by specified percentage                  |
| Indicator       | Crossovers, thresholds, custom signals                |
| Drawing         | Trendline break, channel break, level crossing        |
| Candle          | Candle close, pattern confirmation                    |
| Strategy        | Entry, exit, stop loss, take profit                   |
| Watchlist       | Condition on multiple instruments                     |
| Volume          | Spike, threshold, abnormal volume                     |
| Multi-condition | AND/OR combinations                                   |
| Custom          | Script-defined logic                                  |

Alert configuration should include expiration, one-time or recurring execution, once-per-bar or bar-close triggers, cooldown, custom messages, sound, browser notifications, mobile push, email, Telegram, Discord and signed webhook delivery.

Include an alert history, delivery logs, retry policy, pause/resume controls and duplicate-trigger prevention.

# **10. Bar Replay and historical simulation**

### **Bar Replay**

Illustrative controls

1×

| Feature           | Requirement                           |
| ----------------- | ------------------------------------- |
| Start point       | Select historical candle or timestamp |
| Playback          | Play, pause, next bar, previous state |
| Speed             | 0.1× through 100×                     |
| Modes             | Candle-by-candle and tick-by-tick     |
| Random start      | Blind strategy practice               |
| Future data       | Hidden from chart and indicators      |
| Simulated trading | Market, limit and stop orders         |
| Multi-timeframe   | Synchronized replay                   |
| Session saving    | Resume previous replay                |
| Results           | Trade history and performance metrics |

Prevent future-data leakage into indicators, higher-timeframe candles and simulated orders.

# **11. Pine Script alternative and code editor**

Build a scripting environment that allows users to create their own indicators, strategies and alerts.

## **Editor features**

- Monaco-based code editor.
- Syntax highlighting and autocomplete.
- Error diagnostics with line numbers.
- Hover documentation.
- Function signatures.
- Code formatting.
- Find and replace.
- Script version history.
- Save, rename, duplicate and delete.
- Import and export.
- Add to chart.
- Live recompilation.
- Debug console.
- Execution profiling.
- Public and private scripts.

## **Custom scripting language**

Your runtime should support OHLCV series, historical indexing, arithmetic, conditions, loops, arrays, maps, functions, user-defined types, persistent variables and multi-timeframe requests.

For example, a Pine-inspired language could look like:

```
indicator("Custom EMA Strategy", {
    overlay: true
});

const fast = ta.ema(close, 9);
const slow = ta.ema(close, 21);

plot(fast, { color: "#2962ff" });
plot(slow, { color: "#ef5350" });

const buy = ta.crossover(fast, slow);
const sell = ta.crossunder(fast, slow);

plotshape(buy, {
    location: "belowbar",
    text: "BUY",
    color: "green"
});

alertcondition(buy, "Buy Signal");
alertcondition(sell, "Sell Signal");
```

This is an illustrative API for your own language, not an existing executable library.

Do not assume Pine Script compatibility comes automatically with a charting library. A compatible compiler and runtime would be a substantial independent engineering project.

# **12. Strategy tester and backtesting engine**

## **12.1 Backtest configuration**

| Parameter        | Options                                  |
| ---------------- | ---------------------------------------- |
| Initial capital  | Custom account balance                   |
| Account currency | USD, INR, EUR, others                    |
| Position sizing  | Fixed lot, fixed cash, percentage equity |
| Commission       | Fixed, percentage, per contract          |
| Spread           | Fixed or historical                      |
| Slippage         | Fixed, stochastic or modeled             |
| Leverage         | Instrument-specific                      |
| Pyramiding       | Configurable                             |
| Order execution  | Next tick, next bar, modeled bar close   |
| Date range       | Custom historical interval               |
| Resolution       | OHLC or tick-based                       |
| Stop loss        | Fixed, ATR, trailing, custom             |
| Take profit      | Fixed, multiple targets, custom          |
| Margin           | Initial and maintenance margin           |
| Execution model  | Partial fills, latency, rejected orders  |

## **12.2 Performance dashboard**

Example strategy report — simulated values

Net profit

# **+$2,480**

+24.8%

Maximum drawdown

# **8.42%**

Win rate

# **58.4%**

Profit factor

# **1.68**

Total trades

# **250**

Sharpe ratio

# **1.42**

$9.8K$10.5K$11.2K$11.9K$12.6K0255075100125150175200225250

## **12.3 Complete performance metrics**

Include net and gross profit, gross loss, profit factor, win rate, average win/loss, expectancy, maximum drawdown, recovery factor, Sharpe ratio, Sortino ratio, Calmar ratio, maximum adverse excursion, maximum favorable excursion, consecutive wins/losses, exposure, holding time, fees, slippage, monthly returns and long-versus-short performance.

## **12.4 Advanced quantitative research**

Support parameter optimization, grid search, random search, walk-forward testing, out-of-sample validation, Monte Carlo simulation, shuffled-return benchmarks, sensitivity analysis, market regime analysis, transaction cost stress testing and multiple-testing correction.

This would make your terminal more useful for quantitative strategy development than a basic TradingView clone.

# **13. Paper trading and live trading terminal**

## **13.1 Order types**

| Order         | Function                               |
| ------------- | -------------------------------------- |
| Market        | Execute at available market price      |
| Limit         | Execute at specified price or better   |
| Stop          | Activate when trigger price is reached |
| Stop-limit    | Submit limit order after trigger       |
| Trailing stop | Follow favorable price movement        |
| Bracket       | Entry with SL and TP                   |
| OCO           | One cancels the other                  |
| Reduce-only   | Reduce existing exposure               |
| Partial close | Close selected quantity                |

Only expose order types actually supported by the selected broker or simulation engine.

## **13.2 Trading panel**

### **Order ticket**

Paper trading example

Buy / LongSell / Short

Account balance ($)

Risk (%)

Entry price

Stop loss

Take profit

$ per point per lot

Risk amount

# **$10.00**

Calculated lot size

# **1.0000**

Reward-to-risk

## **2.00 : 1**

Potential gross reward

## **$20.00**

Copy simulated orderDemonstration only. Actual sizing must account for contract specifications, lot increments, currency conversion, spread and fees. No order is transmitted.

## **13.3 Account management**

Support balance, equity, used margin, free margin, margin level, realized and unrealized P&L, open positions, pending orders, execution history, multiple accounts, demo/live switching, broker reconciliation and account statements.

## **13.4 Chart trading**

Enable draggable entry, stop-loss and take-profit lines, position markers, real-time P&L labels, right-click order placement, order modification, partial closing, breakeven adjustment and trailing stops.

Live trading should require explicit activation, secure authentication, order validation and configurable confirmation dialogs.

# **14. Market screener**

| Filter category | Available filters                             |
| --------------- | --------------------------------------------- |
| Price           | Price range, change, gap, volatility          |
| Volume          | Average volume, relative volume, volume spike |
| Trend           | Above/below EMA, SMA crossover, ADX           |
| Momentum        | RSI, MACD, Stochastic                         |
| Patterns        | Engulfing, breakout, reversal                 |
| Structure       | BOS, CHoCH, liquidity sweep                   |
| Fundamentals    | Market cap, P/E, EPS, revenue growth          |
| Crypto          | Market cap, funding rate, open interest       |
| Forex           | Spread, session, ATR, currency                |
| Synthetic       | Tick volatility, drift, range, regime         |
| Custom          | User-defined indicator or script conditions   |

The screener should support sortable columns, saved filters, live refresh, multi-timeframe scanning, custom formulas, heatmaps, CSV export and alerts on newly matching instruments.

# **15. Additional professional features**

| Module               | Features                                             |
| -------------------- | ---------------------------------------------------- |
| Object tree          | Manage, group, lock and reorder chart objects        |
| Data window          | Exact OHLCV and indicator values at cursor           |
| Market heatmap       | Performance, volume and sector visualization         |
| Economic calendar    | Events, importance, actual/forecast/previous         |
| Earnings calendar    | Earnings dates, estimates and results                |
| News feed            | Symbol-specific news and filters                     |
| Fundamental analysis | Balance sheets, cash flow, ratios                    |
| Options analysis     | Options chain, Greeks, implied volatility            |
| Portfolio            | Holdings, allocation, performance and risk           |
| DOM                  | Depth of market and order-book ladder                |
| Time and sales       | Individual executed trades                           |
| Trading journal      | Screenshots, notes, tags and trade statistics        |
| Screenshot           | PNG export, clipboard and shareable links            |
| Community            | Profiles, trading ideas, comments, public scripts    |
| Marketplace          | Paid indicators and strategy subscriptions           |
| Notifications        | System, alerts, trades and community events          |
| AI assistant         | Indicator explanations, code generation and research |
| Automation           | Webhooks, strategy signals and external integrations |

# **16. Synthetic indices — dedicated module**

Since you work with Deriv volatility indices, I would include a separate synthetic market research workspace rather than treating these instruments exactly like forex or stocks.

| Feature               | Implementation                                                     |
| --------------------- | ------------------------------------------------------------------ |
| Instruments           | Supported Volatility, Boom/Crash, Jump and other available indices |
| Tick collector        | Continuous historical and live tick collection                     |
| Tick charts           | Raw tick and aggregated tick charts                                |
| Custom candles        | Seconds, minutes and tick-count candles                            |
| Statistical dashboard | Mean, variance, skewness, kurtosis                                 |
| Autocorrelation       | ACF and PACF analysis                                              |
| Probability engine    | Conditional movement probabilities                                 |
| Mutual information    | Nonlinear dependency analysis                                      |
| Randomness tests      | Runs tests, Ljung-Box and distribution tests                       |
| Regime detection      | Volatility and momentum regimes                                    |
| Benchmarking          | Shuffled returns and random-walk comparisons                       |
| Research export       | CSV, Parquet and JSON datasets                                     |
| MT5 integration       | Broker-specific prices, positions and order execution              |
| Strategy testing      | Tick-based execution with realistic costs                          |
| Scalping workspace    | Favorite 5-minute timeframe and custom presets                     |

Important: where real exchange volume or order-book information does not exist, do not fabricate it. Tick activity should be labeled as tick activity, not actual traded volume.

# **17. Keyboard shortcuts**

| Shortcut         | Action                    |
| ---------------- | ------------------------- |
| Ctrl + S         | Save layout               |
| Ctrl + Z         | Undo                      |
| Ctrl + Shift + Z | Redo                      |
| Ctrl + C         | Copy selected drawing     |
| Ctrl + V         | Paste drawing             |
| Ctrl + D         | Duplicate selected object |
| Delete           | Delete selected drawing   |
| Esc              | Cancel current operation  |
| Alt + T          | Trendline                 |
| Alt + H          | Horizontal line           |
| Alt + V          | Vertical line             |
| Alt + F          | Fibonacci retracement     |
| Alt + R          | Reset chart view          |
| Alt + A          | Create alert              |
| Alt + M          | Toggle magnet             |
| Space            | Next watchlist symbol     |
| Shift + Space    | Previous watchlist symbol |
| F11              | Fullscreen                |
| Ctrl + K         | Command palette           |

These are proposed defaults. Include a keyboard shortcut editor with conflict detection and platform-specific handling.

# **18. Recommended technology stack**

| Layer                       | Technology                         |
| --------------------------- | ---------------------------------- |
| Frontend                    | React + TypeScript                 |
| Application framework       | Next.js or Vite                    |
| Chart rendering             | Canvas 2D / WebGL                  |
| Initial chart library       | Lightweight Charts                 |
| Custom drawing layer        | Canvas overlay with hit testing    |
| Styling                     | Tailwind CSS                       |
| UI components               | Radix UI / shadcn/ui               |
| State management            | Zustand                            |
| Data fetching               | TanStack Query                     |
| Script editor               | Monaco Editor                      |
| Backend                     | FastAPI or Rust Axum               |
| Quantitative engine         | Python, NumPy, Polars, Numba       |
| Performance-critical engine | Rust / WebAssembly                 |
| Primary database            | PostgreSQL                         |
| Time-series database        | TimescaleDB                        |
| Large analytical datasets   | ClickHouse or Parquet              |
| Cache                       | Redis                              |
| Live streaming              | WebSocket                          |
| Event processing            | NATS or Kafka when required        |
| Object storage              | S3-compatible storage              |
| Authentication              | OAuth 2.0 / OpenID Connect         |
| Deployment                  | Docker, reverse proxy              |
| Monitoring                  | OpenTelemetry, Prometheus, Grafana |
| Testing                     | Vitest, Playwright, Pytest         |

**Recommended approach:** start with Lightweight Charts and implement your own drawing engine, indicator engine and trading layer. Move performance-critical components to Rust or WebAssembly only when profiling demonstrates a need.

Lightweight Charts alone will not provide complete TradingView feature parity.

# **19. System architecture**

Start with a modular monolith for the backend. Split into independent services when load, deployment or isolation requirements justify it.

# **20. Suggested project folder structure**

```
trading-terminal/
├── apps/
│   ├── web/
│   ├── desktop/
│   └── mobile/
├── packages/
│   ├── chart-engine/
│   │   ├── renderer/
│   │   ├── scales/
│   │   ├── series/
│   │   ├── interactions/
│   │   └── primitives/
│   ├── drawing-engine/
│   │   ├── trend/
│   │   ├── fibonacci/
│   │   ├── patterns/
│   │   ├── shapes/
│   │   └── measurements/
│   ├── indicators/
│   ├── strategy-runtime/
│   ├── script-compiler/
│   ├── market-data/
│   ├── broker-adapters/
│   ├── ui/
│   ├── themes/
│   └── shared-types/
├── backend/
│   ├── api/
│   ├── authentication/
│   ├── market-data/
│   ├── websocket/
│   ├── candle-aggregator/
│   ├── backtesting/
│   ├── alerts/
│   ├── orders/
│   ├── risk-engine/
│   ├── portfolios/
│   └── research/
├── database/
│   ├── schemas/
│   └── migrations/
├── infrastructure/
├── tests/
├── docs/
└── docker-compose.yml
```

# **21. Database entities**

| Entity              | Stores                                           |
| ------------------- | ------------------------------------------------ |
| Users               | Identity and account preferences                 |
| Instruments         | Symbol metadata and contract specifications      |
| Ticks               | Timestamped quotes and trades                    |
| Candles             | Aggregated OHLCV data                            |
| Layouts             | Saved workspaces                                 |
| Chart settings      | Appearance and scale settings                    |
| Drawings            | Coordinates, styles and visibility               |
| Indicator instances | Inputs, settings and chart associations          |
| Templates           | Drawing, indicator and layout presets            |
| Watchlists          | Symbol collections                               |
| Alerts              | Conditions and execution state                   |
| Alert events        | Trigger and delivery history                     |
| Scripts             | Source code and permissions                      |
| Script versions     | Revision history                                 |
| Strategies          | Trading logic and configurations                 |
| Backtest runs       | Parameters, results and reproducibility metadata |
| Orders              | Order lifecycle                                  |
| Executions          | Actual or simulated fills                        |
| Positions           | Current exposure                                 |
| Accounts            | Paper and connected broker accounts              |
| Journal entries     | Trade notes and screenshots                      |
| Audit logs          | Security and sensitive actions                   |

# **22. Security requirements**

Because this application handles broker credentials, user scripts and potentially real money, security must be part of the architecture.

| Security area      | Requirement                                       |
| ------------------ | ------------------------------------------------- |
| Authentication     | MFA, passkeys, secure sessions                    |
| Authorization      | RBAC and object-level access checks               |
| Broker credentials | Server-side encrypted storage                     |
| API keys           | Scoped permissions, rotation and revocation       |
| Trading API        | Idempotency and order validation                  |
| WebSockets         | Authentication and subscription authorization     |
| User scripts       | Isolated runtime with CPU and memory limits       |
| Webhooks           | SSRF protection, signing and replay protection    |
| Chart annotations  | XSS-safe rendering and sanitization               |
| File imports       | Schema validation and size limits                 |
| Database           | Parameterized queries and tenant isolation        |
| Payments           | External compliant payment processor              |
| Audit              | Immutable or tamper-evident sensitive-action logs |
| Rate limiting      | Per-user and per-endpoint limits                  |
| Dependencies       | Vulnerability scanning and lockfiles              |
| Recovery           | Backups and tested restoration procedures         |
| Emergency controls | Trading kill switch and session revocation        |

Never execute arbitrary user JavaScript with unrestricted `eval()` or grant custom scripts access to broker credentials, the filesystem or unrestricted networking.

# **23. Performance targets**

These are engineering targets to benchmark, not guaranteed performance figures.

| Metric                   | Target                                              |
| ------------------------ | --------------------------------------------------- |
| Chart animation          | 60 FPS on supported hardware                        |
| Drawing interactions     | Responsive within one animation frame               |
| Visible chart rendering  | 10,000+ candles through viewport optimization       |
| Historical datasets      | Millions of ticks with chunked loading              |
| Live update latency      | Under 100 ms internally, excluding provider latency |
| Indicator computation    | Incremental updates rather than full recalculation  |
| Initial application load | Under 3 seconds on a representative connection      |
| Multi-chart mode         | Up to 16 charts, hardware-dependent                 |
| Reconnection             | Automatic recovery and data backfill                |
| Layout persistence       | Debounced autosave with version control             |
| Memory management        | Bounded caches and subscription cleanup             |

# **24. Development roadmap**

### **Development checklist**

0/25 completed

Phase 1 — Core charting engine

Weeks 1–4

Live and historical data

Candlestick rendering

Timeframes and price scales

Zoom, pan and crosshair

Chart settings and themes

Phase 2 — Technical analysis

Weeks 5–9

Drawing engine

Fibonacci and position tools

Indicator registry

Indicator settings

Object tree and templates

Phase 3 — Professional workspace

Weeks 10–13

Multi-chart layouts

Watchlists and symbol search

Cloud persistence

Keyboard shortcuts

Alerts

Phase 4 — Trading and backtesting

Weeks 14–20

Bar replay

Paper trading

Order management

Backtesting engine

Performance analytics

Phase 5 — Advanced capabilities

Weeks 21–32+

Custom scripting runtime

Broker integration

Screeners and research

Order flow and volume profile

Security and performance hardening

Copy development checklist

The timeline is illustrative. A single developer building a reliable scripting runtime, backtester, charting engine and live trading system could require substantially longer.

# **25. Master prompt for your coding agent**

Build a production-grade, fully functional TradingView-inspired trading and quantitative research terminal.

**Core requirements**

- Build a real application, not a static mockup or UI demonstration.
- Use React, TypeScript, a high-performance charting engine, and a modular backend.
- Integrate genuine historical and real-time market data through documented provider APIs.
- Implement configurable chart types, custom timeframes, drawing tools, technical indicators, multi-chart layouts, watchlists, alerts, replay, paper trading, backtesting, and broker integrations.
- Support full customization of chart colors, candle bodies, borders, wicks, backgrounds, grid lines, price scales, crosshairs, fonts, labels, indicator styles, and drawing properties.
- Implement persistent user preferences, chart layouts, drawing objects, indicator templates, and watchlists.
- Store drawings using time and price coordinates rather than pixel coordinates.
- Implement an extensible indicator registry and a sandboxed custom scripting runtime.
- Build a dedicated synthetic indices research module supporting historical tick analysis, statistical tests, custom candle aggregation, conditional probabilities, and MT5 integration.

**Mandatory implementation rules**

1. No fake market data in production mode.
2. No nonfunctional buttons or placeholder controls.
3. No hardcoded backtest results or simulated performance presented as real.
4. Clearly separate paper trading, historical simulation, and live trading.
5. Prevent look-ahead bias and future-data leakage.
6. Include realistic execution costs and instrument-specific contract specifications.
7. Implement proper loading, empty, disconnected, stale-data, and error states.
8. Use incremental indicator calculations and optimized chart rendering.
9. Protect credentials and isolate untrusted user scripts.
10. Include automated unit, integration, end-to-end, security, and performance tests.
11. Use original branding and comply with software and market-data licenses.
12. Implement features incrementally, documenting completed, partial, and unimplemented functionality.

Before implementation, create a complete product requirements document, architecture specification, database schema, API contract, component inventory, feature dependency graph, and acceptance criteria.

Do not mark a feature complete until its functionality, persistence, error handling, and relevant tests have been verified.

# **26. Official references**

Use these as product behavior references while developing your own implementation:

- [TradingView complete feature overview](https://www.tradingview.com/features/?utm_source=chatgpt.com)
- [Supercharts documentation](https://www.tradingview.com/support/solutions/43000746464-getting-started-with-supercharts/?utm_source=chatgpt.com)
- [Drawing tools documentation](https://www.tradingview.com/support/solutions/43000703396-drawing-tools-available-on-tradingview/?utm_source=chatgpt.com)
- [Chart layout documentation](https://www.tradingview.com/support/solutions/43000746975-tradingview-layouts-a-quick-guide/?utm_source=chatgpt.com)
- [Lightweight Charts source code](https://github.com/tradingview/lightweight-charts?utm_source=chatgpt.com)
- [TradingView Charting Library documentation](https://www.tradingview.com/charting-library-docs/latest/?utm_source=chatgpt.com)




