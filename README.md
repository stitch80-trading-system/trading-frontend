# trading-frontend

Chart viewer for the TradingSystem backtest/live signal data. This phase is
backend only: a Next.js App Router API that reads candles, indicators and
EMA Wave signals out of TimescaleDB. No chart UI yet.

## Stack

- Next.js 16.3.4 (App Router, TypeScript, `src/` dir, Tailwind, ESLint)
- `pg` for Postgres access, no ORM
- `vitest` for unit tests of pure functions
- `lightweight-charts` is installed as a dependency for the next phase (chart
  UI) but is not used by anything in this phase

## Running locally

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

The password lives in `../devops/docker/.env` under `TIMESCALEDB_PASSWORD`.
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
`timescaledb` service instead of `localhost`. It's mapped to host port 3000,
same as `grafana` in that file — don't run both profiles together without
remapping one of them.

## Tests

```bash
npx vitest run
```

Covers `src/lib/gaps.ts` (`detectGaps`, `findFlatBars`) and
`src/lib/intervals.ts` (`intervalToSeconds`).

## API

Both endpoints read from `enriched_klines` (`source=live`) or
`enriched_klines_backtest` (`source=backtest`, the default). `source` is
validated against a fixed whitelist (`src/lib/sources.ts`) before it ever
touches a query — an invalid value is a 400, not a SQL injection surface.

### `GET /api/series?source=backtest`

One row per distinct `(symbol, interval)` in the source table, ordered by
symbol then interval.

```json
{
  "series": [
    { "symbol": "BTCUSDT", "interval": "4h", "barCount": 5869,
      "firstTime": 1704067200, "lastTime": 1757030400, "hasAdx": false }
  ]
}
```

### `GET /api/candles?symbol=BTCUSDT&interval=4h&source=backtest&from=&to=&limit=`

- `symbol` and `interval` are required (400 with `{ "error": "..." }` if missing).
- `from` / `to` are optional, inclusive, epoch seconds. Omitted = unbounded.
- `limit` defaults to 6000, hard-capped at 20000. Applied to the most recent
  N bars in range (i.e. you get the latest data, not the oldest, when the
  range has more bars than the limit).
- An unknown symbol/interval is not an error — you get the normal shape back
  with empty arrays.

```json
{
  "symbol": "BTCUSDT", "interval": "4h", "source": "backtest",
  "stepSeconds": 14400,
  "hasAdx": false,
  "barCount": 5869,
  "candles":   [ { "time": 1704067200, "open": 42.1, "high": 42.9, "low": 41.8, "close": 42.5, "volume": 1234.5 } ],
  "indicators": {
    "ema34High": [ { "time": 1704067200, "value": 42.3 } ],
    "ema34Close": [], "ema34Low": [], "ema8": [], "ema21": [], "adx": []
  },
  "signals": [ { "time": 1704067200, "signal": "BUY", "signalType": "EMA21_CONFLUENCE",
                 "price": 42.5, "slPrice": 41.2, "slPct": 3.1, "slStrategy": "ATR" } ],
  "quality": { "gaps": [ { "afterTime": 1704067200, "beforeTime": 1704096000, "missingBars": 1 } ],
               "flatBars": [ 1704067200 ] }
}
```

Notes:

- Indicator arrays omit null (warm-up) points entirely rather than emitting
  `{ time, value: null }`.
- `signals` includes only rows where `ew_signal is not null`; `price` is that
  bar's close. `ew_signal` is always `BUY` or `SELL` (never an exit signal).
- `quality.gaps` comes from `detectGaps` (`src/lib/gaps.ts`): any bar spacing
  that isn't exactly one interval apart is a gap, with no weekend/calendar
  special-casing (this venue data is 24/7). `quality.flatBars` lists times
  where `high === low`.
- `numeric` and `int8` Postgres columns are parsed to JS numbers in
  `src/lib/db.ts` before anything else touches them; times are computed as
  epoch seconds in SQL (`EXTRACT(EPOCH FROM open_time)`), so there is no
  timezone handling anywhere in the JS code.
