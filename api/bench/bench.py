"""Measure a deployed API Worker against the performance budget (docs/cv-site-design.md §8).

    uv run bench/bench.py --worker meiou-api --url https://meiou-api.susx.workers.dev [--requests 300] [--json out.json]

Fires requests at each route, half on fresh connections (each may land on a cold isolate, as a recruiter's first click
does) and half on one kept-alive connection (warm), while `wrangler tail` records the CPU and wall time Cloudflare
measured for every invocation. Prints percentiles per route and per connection kind, and exits 1 when a budget is
broken. Tail is used rather than the GraphQL Analytics API because it reports every invocation, not sampled
quantiles, and needs no extra token scope.
"""

import argparse
import json
import math
import os
import signal
import statistics
import subprocess
import sys
import time
import uuid
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import httpx2 as httpx

ROUTES = ("/api/health", "/api/health/ready", "/api/beacon")
"""What the gate exercises; each slice adds the requests its visitors make. `/api/beacon` is sent as a visitor's
browser sends it: a POST of text/plain JSON opening a new visit"""
BUDGET_CPU_P95_MS = {"cold": 50.0, "warm": 15.0}
"""
CPU p95 per request, by connection kind

- `warm`: a kept-alive connection, mostly a warm isolate; about 11 ms measured once tail's dropped events were
  accounted for, D1 and KV reads being most of it. Above the Free plan's 10 ms limit at the tail, which in over
  2,000 requests failed none; the error budget catches it if it ever does
- `cold`: a fresh connection, which may meet a fresh isolate where Pyodide is still warming; a guard against
  changes that make cold starts heavier (measured about 30 ms on 2026-11-30)
"""
BUDGET_STARTUP_MS = 3000
"""The startup time `wrangler deploy` reports, which for Python is building the deploy snapshot (about 2 s)"""
BUDGET_ERROR_RATE = 0.001
"""Share of requests that may fail"""
USER_AGENT = "meiou-bench/0.1"
"""A named agent: workers.dev blocks default library agents with error 1010"""
HEADER = "x-bench-kind"
"""Marks each request cold, warm or warmup so tail events can be told apart"""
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


@dataclass
class Sample:
    route: str
    kind: str
    status: int
    client_ms: float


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


def send(client: httpx.Client, url: str, route: str, kind: str) -> httpx.Response:
    """One request to a gated route, as a visitor makes it"""
    headers = {HEADER: kind}
    if route == "/api/beacon":
        body = json.dumps({"visit": str(uuid.uuid4()), "type": "open", "locale": "en-US"})
        return client.post(url + route, content=body, headers={**headers, "content-type": "text/plain"})
    return client.get(url + route, headers=headers)


def interleave(cold: int, warm: int) -> list[str]:
    """`cold` and `warm` kinds spread evenly through one sequence, so both see the same moments of the run"""
    total = cold + warm
    return ["cold" if (i + 1) * cold // total > i * cold // total else "warm" for i in range(total)]


def fire(url: str, cold: int, warm_count: int) -> list[Sample]:
    """Per route: `cold` requests on fresh connections, interleaved with `warm_count` on one kept-alive connection"""
    samples: list[Sample] = []
    headers = {"user-agent": USER_AGENT}
    wait = paced(PACE_S)
    with httpx.Client(headers=headers, timeout=30) as warm:
        for route in ROUTES:
            for _ in range(WARMUP):
                wait()
                send(warm, url, route, "warmup")
                wait()
                with httpx.Client(headers=headers, timeout=30) as fresh:
                    send(fresh, url, route, "warmup")
            for kind in interleave(cold, warm_count):
                wait()
                start = time.perf_counter()
                if kind == "cold":
                    with httpx.Client(headers=headers, timeout=30) as fresh:
                        response = send(fresh, url, route, kind)
                else:
                    response = send(warm, url, route, kind)
                client_ms = (time.perf_counter() - start) * 1000
                samples.append(Sample(route, kind, response.status_code, round(client_ms, 1)))
    return samples


@dataclass(frozen=True)
class Invocation:
    """One request as Cloudflare measured it, from a `wrangler tail` event"""

    path: str
    kind: str
    version: str
    cpu_ms: float
    wall_ms: float


def parse_tail(text: str) -> list[Invocation]:
    """`wrangler tail --format json` prints one pretty-printed JSON object per invocation, back to back"""
    decoder = json.JSONDecoder()
    invocations: list[Invocation] = []
    i = 0
    while True:
        while i < len(text) and text[i].isspace():
            i += 1
        if i >= len(text):
            return invocations
        raw: dict[str, Any]
        raw, i = decoder.raw_decode(text, i)
        request = (raw.get("event") or {}).get("request") or {}
        invocations.append(
            Invocation(
                path="/" + str(request.get("url", "")).split("/", 3)[-1].split("?")[0],
                kind=str((request.get("headers") or {}).get(HEADER, "other")),
                version=str((raw.get("scriptVersion") or {}).get("id", ""))[:8],
                cpu_ms=float(raw.get("cpuTime", 0)),
                wall_ms=float(raw.get("wallTime", 0)),
            )
        )


def summarise(
    url: str,
    samples: list[Sample],
    invocations: list[Invocation],
    *,
    by_version: bool = False,
    startup_ms: int | None = None,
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
    report.startup_ms = startup_ms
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
        and (startup_ms is None or startup_ms < BUDGET_STARTUP_MS)
    )
    return report


def table(title: str, rows: dict[str, Stats], baseline: dict[str, Stats] | None = None) -> str:
    """Percentiles per row; with a baseline, p95 also shows the change from main"""
    lines = [f"**{title}** (ms)", "", "| | n | p50 | p95 | p99 | max |", "| --- | --- | --- | --- | --- | --- |"]
    for key, s in rows.items():
        p95 = f"{s.p95}"
        if baseline and key in baseline and baseline[key].p95:
            change = (s.p95 - baseline[key].p95) / baseline[key].p95
            p95 += f" ({change:+.0%})"
        lines.append(f"| `{key}` | {s.n} | {s.p50} | {p95} | {s.p99} | {s.max} |")
    return "\n".join(lines)


def load_baseline(path: Path | None) -> dict[str, Stats] | None:
    if path is None or not path.exists():
        return None
    raw: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    return {k: Stats(**v) for k, v in raw.get("cpu", {}).items()}


def markdown(report: Report, baseline: dict[str, Stats] | None = None) -> str:
    verdict = "✔ within budget" if report.passed else "✘ over budget"
    kinds = " · ".join(
        f"{kind} CPU p95 {report.cpu_kind[kind].p95 if kind in report.cpu_kind else 'n/a'} ms (< {budget})"
        for kind, budget in BUDGET_CPU_P95_MS.items()
    )
    startup = "n/a" if report.startup_ms is None else f"{report.startup_ms} ms"
    if report.thin:
        verdict = "✘ inconclusive" if not report.passed else verdict
        kinds += f" · under {MIN_SAMPLES} samples: " + ", ".join(f"`{row}`" for row in report.thin)
    head = (
        f"### API performance: {verdict}\n\n"
        f"{kinds} · errors {report.errors}/{report.requests} (< {BUDGET_ERROR_RATE:.1%}) · "
        f"startup {startup} (< {BUDGET_STARTUP_MS} ms)\n"
    )
    note = "p95 change is against the last main deploy" if baseline else "no main baseline yet"
    tables = [
        table("CPU", report.cpu, baseline),
        table("Worker wall", report.wall),
        table("Client", report.client),
    ]
    return "\n\n".join([head, *tables, f"_{note}_"])


def record_tail[T](worker: str, run: Callable[[], T]) -> tuple[T, str, str]:
    """Run `run` while `wrangler tail` records the Worker; returns its result and tail's stdout and stderr

    Tail runs in its own process group and the whole group is signalled: `npx` does not pass a signal on to the
    wrangler it started, so terminating `npx` alone leaves the pipe open and the read never ends (seen on Linux)
    """
    tail = subprocess.Popen(  # noqa: S603 — fixed argv, worker name from our own CI
        ["npx", "--yes", "wrangler", "tail", worker, "--format", "json"],  # noqa: S607
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        start_new_session=True,
    )
    try:
        time.sleep(8)  # tail takes a few seconds to attach; requests before that are not recorded
        result = run()
        time.sleep(8)  # events arrive a few seconds after their request
    finally:
        os.killpg(tail.pid, signal.SIGTERM)
        try:
            stdout, stderr = tail.communicate(timeout=20)
        except subprocess.TimeoutExpired:
            os.killpg(tail.pid, signal.SIGKILL)
            stdout, stderr = tail.communicate()
    return result, stdout, stderr


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--worker", required=True, help="Worker script name to tail")
    parser.add_argument("--url", required=True, help="Base URL of that Worker")
    parser.add_argument("--cold", type=int, default=60, help="Fresh-connection requests per route")
    parser.add_argument("--warm", type=int, default=120, help="Kept-alive requests per route, after the warm-up")
    parser.add_argument("--json", type=Path, help="Write the report here too")
    parser.add_argument("--markdown", type=Path, help="Write the PR comment here too")
    parser.add_argument("--by-version", action="store_true", help="Split rows by Worker version, for a gradual A/B")
    parser.add_argument("--startup-ms", type=int, help="Startup time from the deploy output, to check against budget")
    parser.add_argument("--baseline", type=Path, help="A report from main, to show the change")
    args = parser.parse_args()

    samples, output, errors = record_tail(args.worker, lambda: fire(args.url.rstrip("/"), args.cold, args.warm))
    invocations = parse_tail(output)
    if not invocations:
        print(f"wrangler tail recorded no invocations; its stderr:\n{errors}", file=sys.stderr)
        return 1

    report = summarise(args.url, samples, invocations, by_version=args.by_version, startup_ms=args.startup_ms)
    text = markdown(report, load_baseline(args.baseline))
    print(text)
    if args.json:
        args.json.write_text(json.dumps(asdict(report), indent=2), encoding="utf-8")
    if args.markdown:
        args.markdown.write_text(text + "\n", encoding="utf-8")
    return 0 if report.passed else 1


if __name__ == "__main__":
    sys.exit(main())
