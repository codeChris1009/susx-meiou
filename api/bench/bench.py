"""Measure a deployed API Worker against the performance budget (docs/cv-site-design.md §8).

    uv run --env-file .env python -m bench.bench --worker meiou-api-staging --database meiou-staging \
        --url https://meiou-api-staging.susx.workers.dev \
        [--compare-worker meiou-api --compare-database meiou --compare-url https://meiou-api.susx.workers.dev]

Fires requests at each route, half on fresh connections (each may land on a cold isolate, as a recruiter's first click
does) and half on one kept-alive connection (warm), while a tail records the CPU and wall time Cloudflare measured for
every invocation. Prints percentiles per route and per connection kind, and exits 1 when the run fails. A tail is
used rather than the GraphQL Analytics API because it reports every invocation, not sampled quantiles.

Alone, a run checks one Worker against the absolute budget (main's deploy and the weekly check of production). With
`--compare-*`, it is a pull request's gate: every request goes to both Workers, the pull request's on staging and
production, in the same moments, and the run fails only when the pull request's version is slower than production by
more than a margin. Cloudflare's own speed changes from day to day (the same code measured twice as slow on
2026-12-02 as on 2026-11-30), so a fixed budget would block pull requests for what they did not do.

The tail is opened through Cloudflare's API with CLOUDFLARE_API_TOKEN (Workers Tail Read, D1 Edit) and
CLOUDFLARE_ACCOUNT_ID, as api/.env.example lists: locally from api/.env, in CI from the repository secrets. Each beacon
opens a visit, as a visitor's would; when the run ends the bench deletes every visit it opened from the Worker's D1, so
the tracking data never counts the bench.
"""

import argparse
import json
import math
import statistics
import sys
import time
import uuid
from collections.abc import Callable, Iterable, Sequence
from contextlib import ExitStack
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import httpx2 as httpx
from tools.cloudflare import credentials, remote
from websockets.sync.client import ClientConnection, connect
from websockets.typing import Subprotocol

ROUTES = ("/api/health", "/api/health/ready", "/api/beacon", "/api/placements")
"""What the gate exercises; each slice adds the requests its visitors make. `/api/beacon` is sent as a visitor's
browser sends it: a POST of text/plain JSON opening a new visit"""
BUDGET_CPU_P95_MS = {"cold": 50.0, "warm": 25.0}
"""
CPU p95 per request, by connection kind, for production on main and weekly

- `warm`: a kept-alive connection, mostly a warm isolate; about 11 ms measured once tail's dropped events were
  accounted for, D1 and KV reads being most of it. Above the Free plan's 10 ms limit at the tail, which in over
  2,000 requests failed none; the error budget catches it if it ever does. 25 ms, not the 15 ms first set: from
  2026-12-03 to 12-04 the same Worker code measured 11 to 17 ms across deploys, each reading measured twice, and 15 ms
  opened four issues (#23, #25, #27, #30) for changes that never touched the Worker. 25 ms clears every reading so far
  (the slowest single route was 23 ms) and still breaks for a change that costs every request half again as much
- `cold`: a fresh connection, which may meet a fresh isolate where Pyodide is still warming; a guard against
  changes that make cold starts heavier (measured 11 to 29 ms on 2026-11-30)
"""
BUDGET_STARTUP_MS = 3000
"""
The startup time `wrangler deploy` reports, which for Python is building the deploy snapshot (2.2 to 2.7 s on
2026-11-30); checked on main, and broken only when the previous deploy on main broke it too: on 2026-12-03 the same
code measured 2.0 to 7.1 s from one deploy to the next, so a single reading says more about Cloudflare's moment than
about the code, while code that grew heavier stays over in every deploy after it
"""
GATE_SLOWER = 0.4
"""
How much slower than production a pull request's CPU median (p50) may be, per connection kind, measured in the same run

The median, not p95: of about 150 invocations per kind in whole milliseconds, p95 is the 8th slowest, so a few isolate
starts or collections move it. Production's own p95 measured 7 to 62 ms (cold) and 10 to 16 ms (warm) across runs of
the same code, and comparing two such numbers failed 2 of 5 pull requests that did not touch the measured routes
(2026-12-03). A change that costs CPU on every request still moves the median; p95 stays in the report, and its budget
is checked on main and weekly
"""
GATE_SLACK_MS = 3.0
"""Added to the gate's limit, so a few milliseconds of noise on small numbers (a median is 3 to 10 ms) block nothing"""
GATE_STARTUP_CEILING_MS = 5000
"""A pull request's deploy snapshot only has to stay under this. It cannot be measured against production's in the
same moment, so the 3000 ms budget is checked on main, where breaking it opens an issue"""
BUDGET_ERROR_RATE = 0.001
"""Share of requests that may fail"""
USER_AGENT = "meiou-bench/0.1"
"""A named agent: workers.dev blocks default library agents with error 1010"""
HEADER = "x-bench-kind"
"""Marks each request cold, warm or warmup so tail events can be told apart"""
RUN_HEADER = "x-bench-run"
"""A random id per run on every request, so a tail that also sees someone else's requests (a local run while CI
measures, a person browsing) counts only its own"""
MIN_SAMPLES = 20
"""Invocations tail must record for every gated route and kind, or the run is inconclusive and fails: a p95 of a
handful of events says nothing"""
PACE_S = 0.5
"""Least time between the starts of two requests. Tail drops events when they come fast, most of all from one
kept-alive connection: 14 of 80 arrived unpaced, 47 of 80 at this pace (2026-11-30)"""
WARMUP = 15
"""
Requests per route sent before measuring, on the kept-alive connection and on fresh ones, and left out of every
number. Right after a deploy the new version has yet to reach most machines, and its first isolates there also
compile its WebAssembly from scratch; a visitor rarely arrives in that minute, but the gate always measures in it.
So `warm` means an isolate in its steady state, and `cold` a fresh isolate of a version already in place
"""
TAIL_API = "https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/{worker}/tails"
"""POST creates a tail and answers with its WebSocket URL; DELETE `/{id}` closes it. The API `wrangler tail` uses"""
TAIL_PROTOCOL = Subprotocol("trace-v1")
"""The WebSocket subprotocol a tail accepts. Undocumented: taken from wrangler and checked live on 2026-11-30, when
each message was one invocation as JSON, the same object `wrangler tail --format json` prints"""
TAIL_BUFFER = 8192
"""Messages the WebSocket keeps unread. A run makes about 650 invocations, so all of it fits and nothing has to read
while requests are sent; were it full, the socket would stop reading and the tail would drop events"""
CONNECT_RETRIES = 2
"""
Times a request's connection is tried again when it cannot be opened. A run opens about 400 fresh connections, and one
TLS handshake that timed out once ended a whole run on main (2026-12-03). A connection that never opened carried no
request, so trying it again sends nothing twice
"""
SETTLE_S = 8
"""Wait after the last request before reading: events arrive a few seconds after their request"""


@dataclass
class Sample:
    worker: str
    route: str
    kind: str
    status: int
    client_ms: float


@dataclass(frozen=True)
class Target:
    """A Worker the bench measures, and the D1 database its beacons write to"""

    worker: str
    url: str
    database: str


@dataclass
class Stats:
    n: int
    p50: float
    p95: float
    p99: float
    max: float


def paced(seconds: float) -> Callable[[], None]:
    """A function that sleeps until `seconds` have passed since it last returned"""
    last = [0.0]

    def wait() -> None:
        delay = last[0] + seconds - time.monotonic()
        if delay > 0:
            time.sleep(delay)
        last[0] = time.monotonic()

    return wait


@dataclass
class Report:
    url: str
    requests: int
    errors: int
    error_rate: float
    cpu: dict[str, Stats] = field(default_factory=dict)
    wall: dict[str, Stats] = field(default_factory=dict)
    client: dict[str, Stats] = field(default_factory=dict)
    cpu_all: Stats | None = None
    cpu_kind: dict[str, Stats] = field(default_factory=dict)
    startup_ms: int | None = None
    previous_startup_ms: int | None = None
    """The previous deploy's startup time on main; with it, startup breaks the budget only when both did"""
    thin: list[str] = field(default_factory=list)
    passed: bool = False


def percentile(values: list[float], q: float) -> float:
    ordered = sorted(values)
    rank = max(0, math.ceil(q * len(ordered)) - 1)
    return ordered[rank]


def stats(values: list[float]) -> Stats:
    return Stats(
        n=len(values),
        p50=round(statistics.median(values), 2),
        p95=round(percentile(values, 0.95), 2),
        p99=round(percentile(values, 0.99), 2),
        max=round(max(values), 2),
    )


def send(client: httpx.Client, url: str, route: str, kind: str, visits: list[str]) -> httpx.Response:
    """One request to a gated route, as a visitor makes it; the client carries the run's id. A beacon opens a new
    visit, whose id goes into `visits` so the run can delete it afterwards"""
    headers = {HEADER: kind}
    if route == "/api/beacon":
        visit = str(uuid.uuid4())
        visits.append(visit)
        body = json.dumps({"visit": visit, "type": "open", "locale": "en-US"})
        return client.post(url + route, content=body, headers={**headers, "content-type": "text/plain"})
    return client.get(url + route, headers=headers)


def interleave(cold: int, warm: int) -> list[str]:
    """`cold` and `warm` kinds spread evenly through one sequence, so both see the same moments of the run"""
    total = cold + warm
    return ["cold" if (i + 1) * cold // total > i * cold // total else "warm" for i in range(total)]


def slots(cold: int, warm: int) -> list[tuple[str, bool]]:
    """One route's requests in order, as (kind, on the kept-alive connection): the unmeasured warm-up, each request
    on the kept-alive connection then on a fresh one, and then the measured `cold` and `warm` requests interleaved"""
    warmup = [("warmup", True), ("warmup", False)] * WARMUP
    return warmup + [(kind, kind == "warm") for kind in interleave(cold, warm)]


def client(headers: dict[str, str], timeout: float = 30) -> httpx.Client:
    """A client to the Workers under test, which opens its connection again when the first try fails"""
    return httpx.Client(headers=headers, timeout=timeout, transport=httpx.HTTPTransport(retries=CONNECT_RETRIES))


def fire(targets: Sequence[Target], run: str, cold: int, warm_count: int, visits: dict[str, list[str]]) -> list[Sample]:
    """Per route: `cold` requests on fresh connections, interleaved with `warm_count` on one kept-alive connection per
    Worker. With two Workers each request goes to both, which of them first alternating, so both see the same moments"""
    samples: list[Sample] = []
    headers = {"user-agent": USER_AGENT, RUN_HEADER: run}
    wait = paced(PACE_S)

    def one(target: Target, route: str, kind: str, kept: httpx.Client | None) -> None:
        start = time.perf_counter()
        if kept is None:
            with client(headers) as fresh:
                response = send(fresh, target.url, route, kind, visits[target.worker])
        else:
            response = send(kept, target.url, route, kind, visits[target.worker])
        if kind != "warmup":
            client_ms = round((time.perf_counter() - start) * 1000, 1)
            samples.append(Sample(target.worker, route, kind, response.status_code, client_ms))

    with ExitStack() as stack:
        kept = {target.worker: stack.enter_context(client(headers)) for target in targets}
        turn = 0
        for route in ROUTES:
            for kind, keep in slots(cold, warm_count):
                wait()
                order = targets if turn % 2 == 0 else list(reversed(targets))
                for target in order:
                    one(target, route, kind, kept[target.worker] if keep else None)
                turn += 1
    return samples


@dataclass(frozen=True)
class Invocation:
    """One request as Cloudflare measured it, from a `wrangler tail` event"""

    path: str
    kind: str
    version: str
    cpu_ms: float
    wall_ms: float


def parse_tail(messages: Iterable[str | bytes], run: str) -> list[Invocation]:
    """A tail sends one message per invocation, each a JSON object; those of other runs are left out"""
    invocations: list[Invocation] = []
    for message in messages:
        raw: dict[str, Any] = json.loads(message)
        request = (raw.get("event") or {}).get("request") or {}
        if (request.get("headers") or {}).get(RUN_HEADER) != run:
            continue
        invocations.append(
            Invocation(
                path="/" + str(request.get("url", "")).split("/", 3)[-1].split("?")[0],
                kind=str((request.get("headers") or {}).get(HEADER, "other")),
                version=str((raw.get("scriptVersion") or {}).get("id", ""))[:8],
                cpu_ms=float(raw.get("cpuTime", 0)),
                wall_ms=float(raw.get("wallTime", 0)),
            )
        )
    return invocations


@dataclass(frozen=True)
class Startup:
    """The startup times `wrangler deploy` reported: this deploy's, and the previous one's on main when known"""

    ms: int | None = None
    previous_ms: int | None = None

    def over(self) -> bool:
        """Whether startup breaks its budget: this deploy over it, and the previous one too when it is known"""
        if self.ms is None or self.ms < BUDGET_STARTUP_MS:
            return False
        return self.previous_ms is None or self.previous_ms >= BUDGET_STARTUP_MS


def summarise(
    url: str,
    samples: list[Sample],
    invocations: list[Invocation],
    *,
    by_version: bool = False,
    startup: Startup | None = None,
) -> Report:
    errors = sum(1 for s in samples if s.status >= 500)
    report = Report(url=url, requests=len(samples), errors=errors, error_rate=round(errors / len(samples), 4))
    cpu: dict[str, list[float]] = {}
    wall: dict[str, list[float]] = {}
    for call in invocations:
        if call.path not in ROUTES or call.kind == "warmup":
            continue
        tag = f" @{call.version}" if by_version else ""
        for key in (f"{call.path} {call.kind}{tag}", "all", f"kind:{call.kind}"):
            cpu.setdefault(key, []).append(call.cpu_ms)
            wall.setdefault(key, []).append(call.wall_ms)
    client: dict[str, list[float]] = {}
    for s in samples:
        client.setdefault(f"{s.route} {s.kind}", []).append(s.client_ms)

    def rows(values: dict[str, list[float]]) -> dict[str, Stats]:
        return {k: stats(v) for k, v in sorted(values.items()) if k != "all" and not k.startswith("kind:")}

    report.cpu = rows(cpu)
    report.wall = rows(wall)
    report.cpu_kind = {k.removeprefix("kind:"): stats(v) for k, v in sorted(cpu.items()) if k.startswith("kind:")}
    startup = startup or Startup()
    report.startup_ms = startup.ms
    report.previous_startup_ms = startup.previous_ms
    report.client = {k: stats(v) for k, v in sorted(client.items())}
    report.cpu_all = stats(cpu["all"]) if cpu.get("all") else None
    report.thin = [
        f"{route} {kind}"
        for route in ROUTES
        for kind in BUDGET_CPU_P95_MS
        if report.cpu.get(f"{route} {kind}", Stats(0, 0, 0, 0, 0)).n < MIN_SAMPLES
    ]
    report.passed = (
        not (report.thin and not by_version)
        and all(kind in report.cpu_kind for kind in BUDGET_CPU_P95_MS)
        and all(report.cpu_kind[kind].p95 < budget for kind, budget in BUDGET_CPU_P95_MS.items())
        and report.error_rate < BUDGET_ERROR_RATE
        and not startup.over()
    )
    return report


def table(title: str, rows: dict[str, Stats]) -> str:
    """Percentiles per row"""
    lines = [f"**{title}** (ms)", "", "| | n | p50 | p95 | p99 | max |", "| --- | --- | --- | --- | --- | --- |"]
    lines += [f"| `{key}` | {s.n} | {s.p50} | {s.p95} | {s.p99} | {s.max} |" for key, s in rows.items()]
    return "\n".join(lines)


def markdown(report: Report) -> str:
    """One Worker against the absolute budget"""
    verdict = "✔ within budget" if report.passed else "✘ over budget"
    kinds = " · ".join(
        f"{kind} CPU p95 {report.cpu_kind[kind].p95 if kind in report.cpu_kind else 'n/a'} ms (< {budget})"
        for kind, budget in BUDGET_CPU_P95_MS.items()
    )
    startup = "n/a" if report.startup_ms is None else f"{report.startup_ms} ms"
    previous = "" if report.previous_startup_ms is None else f", previous deploy {report.previous_startup_ms} ms"
    if report.thin:
        verdict = "✘ inconclusive" if not report.passed else verdict
        kinds += f" · under {MIN_SAMPLES} samples: " + ", ".join(f"`{row}`" for row in report.thin)
    head = (
        f"### API performance: {verdict}\n\n"
        f"{kinds} · errors {report.errors}/{report.requests} (< {BUDGET_ERROR_RATE:.1%}) · "
        f"startup {startup}{previous} (< {BUDGET_STARTUP_MS} ms)\n"
    )
    tables = [table("CPU", report.cpu), table("Worker wall", report.wall), table("Client", report.client)]
    return "\n\n".join([head, *tables])


@dataclass
class Gate:
    """A pull request's version against production, both measured in the same run"""

    candidate: Report
    production: Report
    limits: dict[str, float] = field(default_factory=dict)
    """Per connection kind, the CPU median the pull request must stay at or under"""
    thin: list[str] = field(default_factory=list)
    passed: bool = False


def compare(candidate: Report, production: Report) -> Gate:
    """Pass when the pull request is not slower than production by more than the margin, fails no more requests than
    the error budget allows, and builds its snapshot under the ceiling; inconclusive when either side has too few
    samples"""
    gate = Gate(candidate, production)
    gate.limits = {
        kind: round(production.cpu_kind[kind].p50 * (1 + GATE_SLOWER) + GATE_SLACK_MS, 1)
        for kind in BUDGET_CPU_P95_MS
        if kind in production.cpu_kind
    }
    gate.thin = [f"{row} (this pull request)" for row in candidate.thin] + [
        f"{row} (production)" for row in production.thin
    ]
    gate.passed = (
        not gate.thin
        and all(
            kind in gate.limits and kind in candidate.cpu_kind and candidate.cpu_kind[kind].p50 <= gate.limits[kind]
            for kind in BUDGET_CPU_P95_MS
        )
        and candidate.error_rate < BUDGET_ERROR_RATE
        and (candidate.startup_ms is None or candidate.startup_ms < GATE_STARTUP_CEILING_MS)
    )
    return gate


def gate_markdown(gate: Gate) -> str:
    """The pull request comment: the comparison first, then the numbers behind it"""
    candidate, production = gate.candidate, gate.production
    verdict = "✔ no slower than production" if gate.passed else "✘ slower than production"
    if gate.thin:
        verdict = "✘ inconclusive"
    rows = [
        "| | production p50 | this pull request p50 | limit | production p95 | this pull request p95 |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for kind in BUDGET_CPU_P95_MS:
        was = production.cpu_kind.get(kind)
        now = candidate.cpu_kind.get(kind)
        limit = gate.limits.get(kind)
        mark = "✔" if limit is not None and now is not None and now.p50 <= limit else "✘"
        rows.append(
            f"| {kind} CPU | {was.p50 if was else 'n/a'} | {now.p50 if now else 'n/a'} "
            f"| {limit if limit is not None else 'n/a'} {mark} "
            f"| {was.p95 if was else 'n/a'} | {now.p95 if now else 'n/a'} |"
        )
    startup = "n/a" if candidate.startup_ms is None else f"{candidate.startup_ms} ms"
    notes = [
        f"limit = {1 + GATE_SLOWER:g} times production's median plus {GATE_SLACK_MS:g} ms, both measured in this run; "
        "p95 is shown, and its budget is checked on main",
        f"errors {candidate.errors}/{candidate.requests} (< {BUDGET_ERROR_RATE:.1%})",
        f"startup {startup} (< {GATE_STARTUP_CEILING_MS} ms; the {BUDGET_STARTUP_MS} ms budget is checked on main)",
    ]
    if gate.thin:
        notes.append(f"under {MIN_SAMPLES} samples: " + ", ".join(f"`{row}`" for row in gate.thin))
    head = f"### API performance: {verdict}\n\n" + "\n".join(rows) + "\n\n" + " · ".join(notes) + "\n"
    tables = [
        table("CPU, this pull request", candidate.cpu),
        table("CPU, production", production.cpu),
        table("Worker wall, this pull request", candidate.wall),
        table("Client, this pull request", candidate.client),
    ]
    return "\n\n".join([head, *tables])


def drain(socket: ClientConnection) -> list[str | bytes]:
    """Every message received so far, without waiting for more"""
    messages: list[str | bytes] = []
    while True:
        try:
            messages.append(socket.recv(timeout=0))
        except TimeoutError:
            return messages


def close_tail(cloudflare: httpx.Client, api: str, tail: str) -> None:
    """Delete a tail. One already gone is fine: Cloudflare drops a Worker's tails when it is deployed again (seen when
    main deployed production during a run), and a tail also expires on its own"""
    response = cloudflare.delete(f"{api}/{tail}")
    if response.status_code != httpx.codes.NOT_FOUND:
        response.raise_for_status()


def record_tails[T](workers: Sequence[str], run: Callable[[], T]) -> tuple[T, dict[str, list[str | bytes]]]:
    """Run `run` while a tail records each Worker; returns its result and every message each tail sent.

    `run` starts at once: events missed while the tails attach belong to the warm-up, which no number counts. Every
    tail is closed on the way out, whatever happens
    """
    account, token = credentials()
    with (
        httpx.Client(headers={"authorization": f"Bearer {token}", "user-agent": USER_AGENT}, timeout=30) as cloudflare,
        ExitStack() as stack,
    ):
        sockets: dict[str, ClientConnection] = {}
        for worker in workers:
            api = TAIL_API.format(account=account, worker=worker)
            tail: dict[str, str] = cloudflare.post(api, json={}).raise_for_status().json()["result"]
            stack.callback(close_tail, cloudflare, api, tail["id"])
            sockets[worker] = stack.enter_context(
                connect(tail["url"], subprotocols=[TAIL_PROTOCOL], user_agent_header=USER_AGENT, max_queue=TAIL_BUFFER)
            )
        result = run()
        time.sleep(SETTLE_S)
        return result, {worker: drain(socket) for worker, socket in sockets.items()}


FORGET = (
    "DELETE FROM events WHERE visit_id IN (SELECT value FROM json_each(?))",
    "DELETE FROM visits WHERE id IN (SELECT value FROM json_each(?))",
)
"""Each takes the visit ids as one JSON array, so any number of them binds as a single parameter"""


def forget(database: str, visits: Sequence[str], transport: httpx.BaseTransport | None = None) -> int:
    """Delete the visits the bench opened, and their events; returns how many ids it was given"""
    if not visits:
        return 0
    ids = json.dumps(list(visits))
    with remote(database, transport) as query:
        for statement in FORGET:
            query(statement, ids)
    return len(visits)


def whole_ms(text: str) -> int | None:
    """A millisecond count from a workflow output, which is empty when the deploy log had none"""
    return int(text) if text.strip() else None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--worker", required=True, help="Worker script name to tail")
    parser.add_argument("--url", required=True, help="Base URL of that Worker")
    parser.add_argument("--database", required=True, help="That Worker's D1 database, to delete the bench's visits")
    parser.add_argument("--compare-worker", help="Production's Worker, to gate a pull request against")
    parser.add_argument("--compare-url", help="Base URL of production's Worker")
    parser.add_argument("--compare-database", help="Production's D1 database")
    parser.add_argument("--cold", type=int, default=60, help="Fresh-connection requests per route")
    parser.add_argument("--warm", type=int, default=120, help="Kept-alive requests per route, after the warm-up")
    parser.add_argument("--json", type=Path, help="Write the report here too")
    parser.add_argument("--markdown", type=Path, help="Write the PR comment here too")
    parser.add_argument("--by-version", action="store_true", help="Split rows by Worker version, for a gradual A/B")
    parser.add_argument("--startup-ms", type=whole_ms, help="Startup time from the deploy output, to check")
    parser.add_argument(
        "--previous-startup-ms", type=whole_ms, help="The previous deploy's startup time on main; empty when unknown"
    )
    args = parser.parse_args()
    compared = (args.compare_worker, args.compare_url, args.compare_database)
    if any(compared) and not all(compared):
        parser.error("--compare-worker, --compare-url and --compare-database go together")

    targets = [Target(args.worker, args.url.rstrip("/"), args.database)]
    if all(compared):
        targets.append(Target(args.compare_worker, args.compare_url.rstrip("/"), args.compare_database))
    run = uuid.uuid4().hex
    visits: dict[str, list[str]] = {target.worker: [] for target in targets}
    try:
        samples, messages = record_tails(
            [target.worker for target in targets], lambda: fire(targets, run, args.cold, args.warm, visits)
        )
    finally:
        for target in targets:
            deleted = forget(target.database, visits[target.worker])
            print(f"deleted the bench's {deleted} visits from {target.database}", file=sys.stderr)

    reports: list[Report] = []
    for target in targets:
        invocations = parse_tail(messages[target.worker], run)
        if not invocations:
            print(f"the tail of {target.worker} recorded no invocations", file=sys.stderr)
            return 1
        mine = [sample for sample in samples if sample.worker == target.worker]
        first = target is targets[0]
        reports.append(
            summarise(
                target.url,
                mine,
                invocations,
                by_version=args.by_version,
                startup=Startup(args.startup_ms, args.previous_startup_ms) if first else None,
            )
        )

    result: Report | Gate = compare(*reports) if len(reports) == 2 else reports[0]
    text = gate_markdown(result) if isinstance(result, Gate) else markdown(result)
    print(text)
    if args.json:
        args.json.write_text(json.dumps(asdict(result), indent=2), encoding="utf-8")
    if args.markdown:
        args.markdown.write_text(text + "\n", encoding="utf-8")
    return 0 if result.passed else 1


if __name__ == "__main__":
    sys.exit(main())
