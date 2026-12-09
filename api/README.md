# meiou API

FastAPI on Cloudflare Python Workers, with D1 and KV. Live at https://meiou-api.susx.workers.dev/api/docs (Scalar)

Design and the decisions behind it: [docs/cv-site-design.md](../docs/cv-site-design.md) §7–8

## Layout

```
src/
├── entry.py            # the Worker entrypoint: builds and primes the app before the deploy snapshot
└── meiou/
    ├── app.py          # FastAPI factory: mounts each slice under /api, Scalar at /api/docs
    ├── kernel/           # plumbing every slice may use
    │   ├── storage.py    # Database and KeyValue interfaces, Stores
    │   ├── cloudflare.py # their D1 and KV adapters: runtime-only, imported by the entrypoint alone
    │   ├── bindings.py   # FastAPI dependencies that hand a request its stores
    │   ├── edge.py       # the visitor's network as Cloudflare's edge saw it (organisation, country)
    │   ├── outbound.py   # HTTP to other services (Turnstile), as an interface; its fetch adapter is in cloudflare.py
    │   └── prime.py      # requests each route once before the snapshot
    └── features/         # one folder per slice: router, schemas, service
        ├── health/
        ├── tracking/     # the visit beacon, network classification, 180-day retention and monthly totals
        └── contact/      # the contact form: Turnstile's Siteverify, then D1; 365-day retention
migrations/               # D1 schema; CI applies it before each deploy
tests/                  # mirrors features/; fakes.py swaps D1 and KV for SQLite and a dict
bench/bench.py          # the performance gate (against production) and the budget check (of production)
tools/links.py          # tracking links from the terminal: new, list, show (D1 over the HTTP API)
tools/messages.py       # contact messages from the terminal, newest first
tools/cloudflare.py     # the Cloudflare HTTP API client the bench and the tools share
```

Only `entry.py` and `kernel/cloudflare.py` touch the Workers runtime, so everything else runs and is
tested under plain CPython

## Commands

Run from `api/`; `pnpm check` at the repo root runs the checks too

| Command                                                                                                                                             | What it does                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `uv run pywrangler dev`                                                                                                                             | Local Worker on workerd, with local D1 and KV; copy [.dev.vars.example](.dev.vars.example) to `.dev.vars` first |
| `uv run pytest`                                                                                                                                     | Tests                                                                                                           |
| `uv run ruff check . && uv run mypy src tests bench tools`                                                                                          | Lint and strict types                                                                                           |
| `uv run pywrangler deploy --env staging`                                                                                                            | Deploy `meiou-api-staging`, which the gate measures                                                             |
| `uv run --env-file .env python -m bench.bench --worker meiou-api-staging --database meiou-staging --url https://meiou-api-staging.susx.workers.dev` | Measure against the budget; `.env` as [.env.example](.env.example) lists                                        |

Production deploys from CI on a push to main ([api.yml](../.github/workflows/api.yml))

The contact form needs the Turnstile widget's secret key set once on the production Worker. Until then
`/api/contact` answers 503; staging uses Turnstile's published test secret ([wrangler.jsonc](wrangler.jsonc)). Set it
in the dashboard (meiou-api → Settings → Variables and secrets, type Secret), or with your own Wrangler login from
`api/`: `mv .env .env.off && uv run pywrangler secret put TURNSTILE_SECRET --env=""; mv .env.off .env`. Wrangler
loads `api/.env` on its own, and that token (Tail Read, D1 Edit) cannot write secrets, so with `.env` in place the
put fails with "No access to the specified resource"

Notices to Alan (a new contact message, a tracking link's first open) go to a Discord channel through a webhook, once
`DISCORD_WEBHOOK_URL` is set on the production Worker; until then none is sent. In Discord: the channel's settings →
Integrations → Webhooks → New Webhook → Copy Webhook URL. Set it as a secret the same way as `TURNSTILE_SECRET`, in
the dashboard or with `uv run pywrangler secret put DISCORD_WEBHOOK_URL --env=""`. Anyone holding the URL can post to
the channel, so it goes nowhere else: not into a file, a chat or an issue. A notice that Discord refuses is dropped
and logged without the URL (`uv run pywrangler tail meiou-api`)

When the form answers 403, `uv run pywrangler tail meiou-api` shows why: Siteverify's error-codes
(`invalid-input-secret` is a wrong secret, `timeout-or-duplicate` a used or stale token) or the hostname and action the
token was issued for

## Performance notes

Each lesson below was measured, on the Free plan, from Taipei (served from SIN):

- **Routes and dependencies are `async def`**: a plain `def` makes FastAPI hop to a threadpool, which roughly
  halved warm CPU when removed (`/api/health` p50 11 → 4.5 ms)
- **The app is primed before the snapshot** (`kernel/prime.py`) **and no lifespan runs per request**
  (`entry.py`): against the SDK's default entrypoint, in a 50/50 gradual deployment, cold `/api/health` CPU went from
  p50 20 / p95 129 ms to p50 7.5 / p95 31 ms
- **The startup heap is frozen** (`gc.freeze()` in `entry.py`): warm CPU p95 had spikes of 14–20 ms from the garbage
  collector rescanning FastAPI's and Pydantic's objects; frozen, the spikes are gone. `gc.collect()` before freezing cost
  0.8 s of snapshot time for no measurable gain, so it is left out
- **Hand bindings plain Python**: the SDK wraps each binding and converts arguments itself. Converting first
  (`to_js`, a JS array) gave D1's `batch` borrowed proxies Pyodide had already destroyed
- **Priming means no `asyncio.gather` in a primed route**: priming drives requests without an event loop, and the test
  for it fails if a route needs one
- **The gate warms up before it measures**: right after a deploy the new version's first isolates compile its
  WebAssembly from scratch; 15 unmeasured requests per route, on a kept-alive and on fresh connections, let the cold
  numbers describe a fresh isolate of a version already in place, which is what a visitor meets
- **The gate paces its requests and insists on enough samples**: tail drops events, most of all from one kept-alive
  connection (14 of 80 arrived unpaced, 47 of 80 at 0.5 s apart), and a p95 of five events once passed a run that a
  full sample would have failed. Each gated row now needs 20 invocations, or the run is inconclusive and fails
- A tail is the source of CPU numbers: it reports every invocation, where the GraphQL Analytics API offers only p50
  and p99. Tail cannot see version preview URLs, so the gate deploys a separate staging Worker
- **A pull request is measured against production, in the same run**: the same code measured twice as slow on
  2026-12-02 as on 2026-11-30, so a fixed budget blocked pull requests for Cloudflare's slow days. The gate sends
  each request to staging and production in the same moments and fails only when the pull request's CPU median is
  more than 40% plus 3 ms above production's; the absolute budget is checked on main and weekly, and breaking it opens
  an issue
- **The gate compares medians, not p95**: production's own p95 measured 7 to 62 ms (cold) across runs of the same
  code, and comparing two p95s failed 2 of 5 pull requests that did not touch the measured routes (2026-12-03). A
  change that costs CPU on every request still moves the median; p95 stays in the comment
- **On main and weekly, a broken budget must hold twice before it opens an issue**: on 2026-12-03 all three deploys
  opened one, for a startup time of 7.1 s and 4.9 s and a warm p95 of 16 ms, while the same code measured 2.0 s and
  11 ms in between. A broken CPU budget is measured once more at once; a startup time counts only when the previous
  deploy on main was over it too, read from that run's log
- **A measurement that cannot finish says so**: the first deploy under that rule had both runs end on one TLS
  handshake that timed out, out of about 400 fresh connections, and nothing reported it. The bench now tries a
  connection that did not open twice more (no request was sent on it), and when both runs on main or weekly still stop
  short, an issue says the budget was not measured
- **The bench deletes the visits its beacons open**, in production as on staging, so tracking never counts it
- **The bench opens the tail through Cloudflare's API and reads its WebSocket**, rather than running `wrangler tail`:
  in CI, wrangler's tail recorded not one beacon in a six-minute run. The API's tail still drops some events, but
  enough arrive: every request from Taipei (25 of 25 per row), about two in three from CI (beacon 41 of 60 cold, 77
  of 120 warm), above the 20 each row needs. Each run tags its requests with a random id, so a tail that also sees
  another run or a visitor counts only its own
- D1 runs in APAC with read replication off; a query waits about 100 ms, which is wall time, not CPU
