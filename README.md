# trading-frontend

[![CI](https://github.com/stitch80-trading-system/trading-frontend/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/stitch80-trading-system/trading-frontend/actions/workflows/ci.yml)

> [!WARNING]
> **Portfolio project. Not for real trading.**
> This repository is part of a trading system built as a systems-engineering example.
> It is not financial advice and must not be used to trade real money. The strategy it
> implements was reviewed and **failed** its own pre-registered test
> ([review](https://github.com/stitch80-trading-system/docs/blob/main/reports/2026-12-22-ema-wave-go-no-go-review.md)).
> The system only generates signals; it contains no order-execution code. It is provided
> as is, with no warranty, and the author accepts no liability for any use of it.

A read-only chart viewer and research UI over TimescaleDB for inspecting
candles, indicators, EMA Wave signals and stored backtest results. It is a
Next.js App Router application: a JSON API for candles and series, a `/charts`
page for checking a price series and its data quality by eye, and `/backtests`
pages for reading backtest aggregates. It writes nothing to the database.

Every page carries a permanent notice (`src/components/WarningBanner.tsx`) that
this is an example project and not for real trading.

## Screenshots

![Charts view](docs/screenshots/charts.png)
![Backtests view](docs/screenshots/backtests.png)

## Stack

- Next.js 16.3.4 (App Router, TypeScript, `src/` dir, Tailwind, ESLint)
- `pg` for Postgres access, no ORM
- `vitest` for unit tests of pure functions
- `lightweight-charts` (v5) renders the `/charts` page: candlesticks, the
  EMA ribbon, EMA(8)/EMA(21), signal and gap markers, and the ADX pane

## Run with the demo stack

To try the UI without building the data pipeline, use the demo stack in the
devops repository: https://github.com/stitch80-trading-system/devops/tree/develop/demo

## Running locally

Requires Node 24 and a TimescaleDB with the schema from the devops repository.

```bash
npm install
cp .env.example .env.local   # then fill in the real password
npm run dev                  # http://localhost:3000
```

### Environment

`.env.local` (gitignored) needs one variable:

```
DATABASE_URL=postgresql://trading:<password>@localhost:5432/trading_data
```

The password lives in `docker/.env` of the devops repository, under
`TIMESCALEDB_PASSWORD`.
`src/lib/db.ts` throws a clear error at first query if `DATABASE_URL` is unset.

## Running via Docker Compose

The frontend is defined in `../devops/docker/full-stack.yaml` behind the
`frontend` profile, so it does **not** start on a plain `docker compose up -d`.
Start it explicitly:

```bash
docker compose -f ../devops/docker/full-stack.yaml --profile frontend up -d --build
```

It reads `DATABASE_URL` from the same `TIMESCALEDB_USER` / `TIMESCALEDB_PASSWORD`
/ `TIMESCALEDB_DB` variables the rest of the stack already uses, pointed at the
`timescaledb` service instead of `localhost`. It listens on host port **3001**
(`http://localhost:3001`) — grafana already owns 3000 in that file.

## Tests

```bash
npm run lint
npm test
npm run build
```

CI runs the same three commands; none of them needs a database. The tests cover
the pure functions: gap and flat-bar detection, weekend-gap classification and
the "clean" rule (`src/lib/gaps.ts`), interval parsing, the `source` whitelist
(including that it rejects prototype-chain property names such as `__proto__`),
query-parameter helpers, database error mapping, series selection, the
provenance badge, and under
`src/lib/backtests/` parameter parsing, the reading rules (PF classification and
ordering, pooling, concentration), train/test row merging, selection scope
matching, pool rebuilding and link building. The warning banner is checked by
rendering it to static markup. There are no database tests and no browser-based
component tests.

## Chart viewer (`/charts`)

`/charts?symbol=BTCUSDT&interval=4h` opens a given series; if the registry does
not list the pair, the page says so and shows another. Pick a **source**
(Backtest / Live), **symbol** and **interval**; the page
fetches the whole series (up to the API's 20,000-bar cap) and renders it in one view rather
than a paginated window, because a truncation cutoff would otherwise be
indistinguishable from a real data gap.

- **Candles** with the EMA(34) ribbon — High green, Close blue, Low red, all
  three at equal weight — and thinner EMA(8)/EMA(21) overlaid.
- **OHLC readout**, top-left of the plot: open/high/low/close and volume for
  the bar under the crosshair, coloured by candle direction, falling back to
  the last bar when the pointer leaves the chart.
- **Signal markers**: green up-arrows for BUY, red down-arrows for SELL, no
  inline text (100+ signals would smear into an unreadable mess). Hover a bar
  to see its signal type, stop-loss and take-profit levels in the chip that
  stacks below the OHLC row.
- **Crosshair** is set to `CrosshairMode.Normal`. The library default is
  `Magnet`, which snaps the horizontal line to the nearest series value and
  reads as a crosshair stuck to whichever line is closest.
- **Zoom and pan are yours once you touch them.** The view fits the whole
  loaded range on load and on a new series, and keeps re-fitting on resize
  only until you wheel, drag, or jump to a gap — after that a resize never
  throws you back to the full range.
- **ADX pane**: rendered under the main chart only when the fetched candles
  actually contain ADX values, with 25/20 reference lines. The ADX header
  field next to the symbol/interval controls always agrees with whether the
  pane is showing — both are driven from the same fetched response, not from
  a separate whole-series stat, so a truncated window can't say "computed" in
  the header while showing no pane.
- **Signal legend**: signal-type counts for the bars currently loaded,
  ordered by frequency, with tooltips for the two most commonly misread types.
- **Empty state**: when the selected series has zero rows, the message is
  source-aware. For `live` this is expected (no realtime producer running
  yet). For `backtest` it reads as a problem: a registered series with no
  bars may mean a failed backfill.

### Data quality

The banner above the chart is the point of the whole tool: with thousands of
bars in a series, a hole is otherwise impossible to spot by eye. "Clean"
(green) requires **all** of the following; any one of them makes it
"issues found" (amber), with a warning line for each that's true:

- **No gaps** — every bar is exactly one interval after the previous one.
  Venue data is 24/7 (crypto and HIP-3 perps both trade weekends), so every
  gap in it counts. Proxy (Yahoo daily) series have no weekend bars by
  construction: gaps made only of Saturdays and Sundays are summarised
  separately, and a series with nothing else wrong reads "clean apart from N
  weekend gaps". Click a gap in the list to jump the chart to it.
- **No flat bars** — no bar has `high === low`.
- **Gap detection actually ran** — an interval string the backend can't parse
  (e.g. `1wk`, `1mo`) disables gap detection entirely; the banner says so
  explicitly ("Gap detection unavailable: unrecognised interval ...") instead
  of silently reporting zero gaps as if it were clean.
- **Not truncated** — if the series has more bars than the API returned
  (`totalBars > barCount`), the banner says "Showing newest N of M bars — gap
  analysis covers only this window" instead of quietly analyzing a partial
  window and calling it clean.
- **No indicator holes** — a null indicator value in the *middle* of a
  series (as opposed to the leading warm-up period or a trailing stretch) is
  rendered as a visible break in the line rather than connected straight
  across, and counted in the banner as an "indicator holes" warning. A
  partial engine re-run that left `ema_21` null for a stretch should not read
  as a calm, unbroken trend.

A provenance badge shows whether the loaded bars come from the venue, a proxy,
mixed sources or an unknown source.

## Backtests (`/backtests`)

Read-only server components over the stored backtest results; all state is in
the URL.

- `/backtests` (`run`, `variant`, `stop`, `filter`, `toggles`, `interval`,
  `tier`, `eligible`): run header, one configuration across instruments (by
  default the shipped one over capital-eligible series) with a pooled summary,
  and what selection picked, with concentration computed on read.
- `/backtests/[symbol]/[interval]` (`run`, `variant`): every configuration for
  one series, signal-type attribution for the chosen exit variant with the shipped stop,
  filter and entry settings (the shipped configuration only at V1-SL), and a link
  to the chart.

Unrecognised values fall back to the defaults; a malformed or unknown `run`, or
an unknown series, is a 404. There are no equity curves: the database holds
aggregates only.

### Query rules

- `SELECT` only, with user input passed only as `$n` parameters.
- Every query on `backtest_result` is bound by `run_id` and `symbol` (directly
  or by a join from `universe_member`), and never groups over it. Filtering by
  configuration alone scans the whole table.
- The `COALESCE` expressions for `filter_threshold` and `signal_type` must match
  `backtest_result_cell_uq` exactly, or the index is not used.
- Universe membership comes from the run's own `universe_version_id`.

### Reading rules

- The test window is the result; train is dimmed. The full window contains
  train and is used only for signal-type attribution.
- Fewer than 20 trades is `noise`: greyed (with the figures beside it) and
  tagged. In the ranked tables it sits below every result with 20 or more,
  ordered by trade count and never by PF. The selection table is ordered by
  level and attribution by signal type.
- A test PF of 1.5 or more is highlighted only with 20 or more trades and, for a
  pool of several series, only when it passes concentration.
- A pooled profit factor names its top series, its share of gross profit and
  the PF without it; a share above 0.20 is a breach (`n/a` below 5 series).
- `no trades` and `no losses` are spelled out, never left blank.
- Looking through configurations is selection on the test window.

The thresholds live in `src/lib/backtests/stats.ts` and mirror
[`scripts/run_selection.py`](https://github.com/stitch80-trading-system/devops/blob/develop/scripts/run_selection.py)
in the devops repository and
[`ema_wave/selection.py`](https://github.com/stitch80-trading-system/backtest-analyzer/blob/develop/ema_wave/selection.py)
in backtest-analyzer.

## API

`/api/candles` reads from `enriched_klines` (`source=live`) or
`enriched_klines_backtest` (`source=backtest`, the default). `source` is
validated against a fixed whitelist (`src/lib/sources.ts`) before it ever
touches a query — an invalid value is a 400, not a SQL injection surface.

When the database cannot be reached (`DATABASE_URL` unset, connection refused
or timed out) both routes answer 503 with `"code": "database_unavailable"`. When
it rejects the settings (wrong password or role, unknown database) they answer
503 with `"code": "database_misconfigured"`. Any
other failure is a 500 with `"code": "internal_error"`. Neither body carries the
underlying error text. The pages show a message pointing to the demo stack
(`src/lib/dbErrors.ts`).

### `GET /api/series`

Takes no parameters. One row per enabled member of the active universe
(`active_universe`), ordered by symbol then interval; it does not read the
klines tables, so a series with candles but no registry row is not listed.
`tier` is the evidence tier and `venue` is `binance`, `hyperliquid` or `yahoo`
(a proxy). Bar count and range on `/charts` come from the loaded candles.

```json
{
  "series": [
    { "symbol": "BTCUSDT", "interval": "4h", "venue": "binance",
      "clusterId": "crypto-complex", "tier": "A" }
  ]
}
```

### `GET /api/candles?symbol=BTCUSDT&interval=4h&source=backtest&from=&to=&limit=`

- `symbol` and `interval` are required (400 with `{ "error": "..." }` if missing).
- `from` / `to` are optional, inclusive, epoch seconds. Omitted = unbounded.
  **Present but unparseable** (e.g. `from=2024-01-01`) is a 400 naming the
  offending param — it's treated as an operator error, not silently as
  "unbounded", since that would misrepresent which region of the series a
  gap marker belongs to.
- `limit` defaults to 6000, hard-capped at 20000. Applied to the most recent
  N bars in range (i.e. you get the latest data, not the oldest, when the
  range has more bars than the limit). Missing = default; present but
  unparseable, negative or zero is a 400; a valid but too-large value is
  clamped to 20000 silently — safe to do quietly because `truncated` (below)
  reports the effect.
- An unknown symbol/interval is not an error — you get the normal shape back
  with empty arrays and `barCount`/`totalBars` both `0`.

```json
{
  "symbol": "BTCUSDT", "interval": "4h", "source": "backtest",
  "dataSource": "venue",
  "stepSeconds": 14400,
  "hasAdx": false,
  "barCount": 5869,
  "totalBars": 5869,
  "truncated": false,
  "candles":   [ { "time": 1704067200, "open": 42.1, "high": 42.9, "low": 41.8, "close": 42.5, "volume": 1234.5 } ],
  "indicators": {
    "ema34High": [ { "time": 1704067200, "value": 42.3 }, { "time": 1704081600 } ],
    "ema34Close": [], "ema34Low": [], "ema8": [], "ema21": [], "adx": []
  },
  "signals": [ { "time": 1704067200, "signal": "BUY", "signalType": "EMA21_CONFLUENCE",
                 "price": 42.5, "slPrice": 41.2, "slPct": 3.1, "slStrategy": "ATR_OFFSET",
                 "tp1": null, "tp2": null, "tp3": null } ],
  "quality": {
    "gaps": [ { "afterTime": 1704067200, "beforeTime": 1704096000, "missingBars": 1, "kind": "other" } ],
    "flatBars": [ 1704067200 ],
    "gapCheck": "ok",
    "indicatorHoles": [ { "name": "ema34High", "count": 3 } ]
  }
}
```

Notes:

- `barCount` is rows actually returned (after `limit`); `totalBars` is rows
  matching `symbol`/`interval`/`from`/`to` *before* `limit` was applied
  (a `count(*) OVER ()` window function, evaluated before `LIMIT`);
  `truncated` is `totalBars > barCount`. All three are `0`/`false` together
  when nothing matches.
- Indicator arrays omit leading (warm-up) and trailing null points entirely.
  A null *between* two non-null values is a mid-series hole and is instead
  emitted as `{ time }` with no `value` (a "whitespace" point) — see
  `ema34High`'s second point in the example above — so the chart renders a
  visible break instead of interpolating across it. `quality.indicatorHoles`
  lists, per indicator, how many such holes it has (indicators with none are
  omitted from the array).
- `signals` includes only rows where `ew_signal is not null`; `price` is that
  bar's close. `ew_signal` is always `BUY` or `SELL` (never an exit signal).
- `dataSource` is `venue`, `proxy`, `mixed` or `unknown`, derived from the
  `data_source` column of the returned rows.
- `quality.gaps` comes from `detectGaps` (`src/lib/gaps.ts`): any bar spacing
  that isn't exactly one interval apart is a gap. `kind` is `weekend` only on a
  `proxy` series where every missing bar falls on a Saturday or Sunday (UTC),
  and `other` otherwise. `quality.flatBars` lists times
  where `high === low`. `quality.gapCheck` is `"unsupported-interval"`
  instead of `"ok"` when `interval` couldn't be parsed into a step size
  (`stepSeconds` is `null`) — in that case `gaps` is always `[]`, meaning
  "unchecked", not "no gaps found".
- `numeric` and `int8` Postgres columns are parsed to JS numbers in
  `src/lib/db.ts` before anything else touches them; times are computed as
  epoch seconds in SQL (`EXTRACT(EPOCH FROM open_time)`), so there is no
  timezone handling anywhere in the JS code.

### A note on `tp1` / `tp2` / `tp3`

These are always `null` for EMA Wave. That is correct, not a pipeline fault:
EMA Wave is trend-following and exits on an opposite signal or the stop, never
at a fixed target, so the engine never writes
`ew_tp1_price`/`ew_tp2_price`/`ew_tp3_price`. The fields are passed through and
rendered as `—`, so they would appear if the engine started writing them.

## License

[MIT](LICENSE)
