import json
import socket
import threading

import httpx2 as httpx
import pytest
from bench.bench import (
    CONNECT_RETRIES,
    FORGET,
    MIN_SAMPLES,
    ROUTES,
    WARMUP,
    Invocation,
    Report,
    Sample,
    Startup,
    client,
    close_tail,
    compare,
    forget,
    gate_markdown,
    interleave,
    markdown,
    parse_tail,
    percentile,
    slots,
    summarise,
    whole_ms,
)

from tests.fakes import SqliteDatabase

TAIL: list[str | bytes] = [
    b"""{"cpuTime": 4, "wallTime": 5, "scriptVersion": {"id": "aaaaaaaa-1"}, "event": {"request": {
         "url": "https://x.workers.dev/api/health", "headers": {"x-bench-kind": "warm", "x-bench-run": "r1"}}}}""",
    """{"cpuTime": 30, "wallTime": 31, "event": {"request": {
         "url": "https://x.workers.dev/api/health?q=1", "headers": {"x-bench-run": "r1"}}}}""",
    """{"cpuTime": 1, "wallTime": 1, "event": {"request": {
         "url": "https://x.workers.dev/favicon.ico", "headers": {"x-bench-run": "r1"}}}}""",
    """{"cpuTime": 9, "wallTime": 9, "event": {"request": {
         "url": "https://x.workers.dev/api/health", "headers": {"x-bench-kind": "warm", "x-bench-run": "r2"}}}}""",
    '{"cpuTime": 9, "wallTime": 9, "event": {"request": {"url": "https://x.workers.dev/api/health"}}}',
]
"""Tail messages as the WebSocket delivers them, binary or text: three from run `r1`, one from another run and one
from a visitor"""


def test_parse_tail_reads_one_invocation_per_message_of_its_run() -> None:
    calls = parse_tail(TAIL, "r1")

    assert calls[0] == Invocation("/api/health", "warm", "aaaaaaaa", 4.0, 5.0)
    assert calls[1] == Invocation("/api/health", "other", "", 30.0, 31.0)
    assert len(calls) == 3


def test_percentile_is_nearest_rank() -> None:
    values = [float(v) for v in range(1, 101)]

    assert percentile(values, 0.95) == 95.0
    assert percentile([7.0], 0.95) == 7.0


def test_budget_counts_only_gated_routes() -> None:
    samples = [Sample("w", "/api/health", "warm", 200, 100.0)] * 2

    report = summarise("https://x", samples, parse_tail(TAIL, "r1"))

    assert report.cpu_all is not None
    assert report.cpu_all.n == 2
    assert report.cpu_all.p95 == 30.0
    assert not report.passed


def enough(kind: str, cpu: float = 1.0) -> list[Invocation]:
    """A full sample of one kind on every gated route"""
    return [Invocation(route, kind, "", cpu, cpu) for route in ROUTES for _ in range(MIN_SAMPLES)]


def test_within_budget_needs_both_kinds_measured_and_low() -> None:
    calls = enough("cold") + enough("warm")
    samples = [Sample("w", "/api/health", "warm", 200, 1.0)]

    assert summarise("https://x", samples, calls).passed
    assert not summarise("https://x", samples, enough("cold")).passed
    assert not summarise("https://x", samples, calls, startup=Startup(5000)).passed


def test_a_server_error_breaks_the_error_budget() -> None:
    calls = enough("cold") + enough("warm")
    samples = [Sample("w", "/api/health", "warm", 200, 1.0)] * 99 + [Sample("w", "/api/health", "warm", 503, 1.0)]

    report = summarise("https://x", samples, calls)

    assert report.error_rate == 0.01
    assert not report.passed


def test_warmup_requests_count_nowhere() -> None:
    calls = [*enough("cold"), *enough("warm"), Invocation("/api/health", "warmup", "", 900.0, 900.0)]

    report = summarise("https://x", [Sample("w", "/api/health", "warm", 200, 1.0)], calls)

    assert report.passed
    assert all("warmup" not in key for key in report.cpu)


def test_interleave_spreads_cold_requests_evenly() -> None:
    kinds = interleave(2, 4)

    assert kinds.count("cold") == 2
    assert kinds.count("warm") == 4
    assert kinds == ["warm", "warm", "cold", "warm", "warm", "cold"]


def test_too_few_samples_is_inconclusive_however_fast() -> None:
    calls = enough("cold") + enough("warm")[:5]

    report = summarise("https://x", [Sample("w", "/api/health", "warm", 200, 1.0)], calls)

    assert not report.passed
    assert report.thin == [f"{route} warm" for route in ROUTES]
    assert "inconclusive" in markdown(report)


def test_forget_deletes_only_the_given_visits_and_their_events() -> None:
    db = SqliteDatabase().connection
    for visit in ("a" * 36, "b" * 36):
        db.execute(
            "INSERT INTO visits (id, started_at, network) VALUES (?, '2026-12-02T00:00:00.000Z', 'unknown')", (visit,)
        )
        db.execute("INSERT INTO events (visit_id, at, type) VALUES (?, '2026-12-02T00:00:00.000Z', 'open')", (visit,))

    for statement in FORGET:
        db.execute(statement, (json.dumps(["a" * 36]),))

    assert [tuple(row) for row in db.execute("SELECT id FROM visits")] == [("b" * 36,)]
    assert [tuple(row) for row in db.execute("SELECT visit_id FROM events")] == [("b" * 36,)]


def test_forget_sends_every_id_as_one_parameter(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CLOUDFLARE_ACCOUNT_ID", "account")
    monkeypatch.setenv("CLOUDFLARE_API_TOKEN", "token")
    sent: list[object] = []

    def cloudflare(request: httpx.Request) -> httpx.Response:
        if request.method == "GET":
            return httpx.Response(200, json={"result": [{"name": "meiou-staging", "uuid": "u2"}]})
        sent.append(json.loads(request.content))
        return httpx.Response(200, json={"success": True, "result": [{"results": []}]})

    assert forget("meiou-staging", ["v1", "v2"], httpx.MockTransport(cloudflare)) == 2
    assert sent == [{"sql": sql, "params": ['["v1", "v2"]']} for sql in FORGET]
    assert forget("meiou-staging", [], httpx.MockTransport(cloudflare)) == 0


def report(cold: float, warm: float, *, errors: int = 0, startup_ms: int | None = None) -> Report:
    """A full report whose every gated row has the given CPU"""
    calls = enough("cold", cold) + enough("warm", warm)
    samples = [Sample("w", "/api/health", "warm", 200, 1.0)] * (1000 - errors)
    samples += [Sample("w", "/api/health", "warm", 503, 1.0)] * errors
    return summarise("https://x", samples, calls, startup=Startup(startup_ms))


def test_the_gate_allows_production_plus_its_margin() -> None:
    production = report(cold=30.0, warm=7.0)

    gate = compare(report(cold=45.0, warm=12.8), production)

    assert gate.limits == {"cold": 45.0, "warm": 12.8}
    assert gate.passed
    assert "no slower than production" in gate_markdown(gate)


def test_the_gate_blocks_a_slower_pull_request_even_within_the_budget() -> None:
    gate = compare(report(cold=10.0, warm=12.9), report(cold=10.0, warm=7.0))

    assert not gate.passed
    assert "slower than production" in gate_markdown(gate)


def spread(kind: str, typical: float, outlier: float) -> list[Invocation]:
    """A full sample of one kind on every gated route: 90% at `typical`, the slowest 10% at `outlier`"""
    count = MIN_SAMPLES
    slow = count // 10
    return [
        Invocation(route, kind, "", cpu, cpu)
        for route in ROUTES
        for cpu in [typical] * (count - slow) + [outlier] * slow
    ]


def test_the_gate_compares_medians_so_a_few_slow_isolates_block_nothing() -> None:
    samples = [Sample("w", "/api/health", "warm", 200, 1.0)]
    production = summarise("https://x", samples, spread("cold", 5.0, 7.0) + spread("warm", 4.0, 6.0))
    candidate = summarise("https://x", samples, spread("cold", 5.0, 40.0) + spread("warm", 4.0, 20.0))

    gate = compare(candidate, production)

    assert candidate.cpu_kind["cold"].p95 > 2 * production.cpu_kind["cold"].p95
    assert gate.limits == {"cold": 10.0, "warm": 8.6}
    assert gate.passed
    assert "| cold CPU | 5.0 | 5.0 | 10.0 ✔ |" in gate_markdown(gate)


def test_the_gate_blocks_a_pull_request_that_moves_the_median() -> None:
    samples = [Sample("w", "/api/health", "warm", 200, 1.0)]
    production = summarise("https://x", samples, spread("cold", 5.0, 7.0) + spread("warm", 4.0, 6.0))
    candidate = summarise("https://x", samples, spread("cold", 5.0, 7.0) + spread("warm", 9.0, 11.0))

    assert not compare(candidate, production).passed


def test_the_gate_passes_a_slow_day_that_slows_both_alike() -> None:
    gate = compare(report(cold=59.0, warm=19.0), report(cold=55.0, warm=18.0))

    assert gate.passed


def test_the_gate_still_holds_errors_and_the_startup_ceiling() -> None:
    production = report(cold=30.0, warm=7.0)

    assert not compare(report(cold=30.0, warm=7.0, errors=2), production).passed
    assert not compare(report(cold=30.0, warm=7.0, startup_ms=5000), production).passed
    assert compare(report(cold=30.0, warm=7.0, startup_ms=4500), production).passed


def test_the_gate_is_inconclusive_when_production_is_thin() -> None:
    thin = summarise("https://x", [Sample("w", "/api/health", "warm", 200, 1.0)], enough("cold", 1.0))

    gate = compare(report(cold=1.0, warm=1.0), thin)

    assert not gate.passed
    assert "inconclusive" in gate_markdown(gate)


@pytest.mark.parametrize(
    ("startup", "previous", "over"),
    [
        (2500, 7000, False),
        (7000, 2500, False),
        (5000, 4000, True),
        (5000, None, True),
        (None, 5000, False),
    ],
)
def test_startup_breaks_the_budget_only_two_deploys_in_a_row(
    startup: int | None, previous: int | None, over: bool
) -> None:
    assert Startup(startup, previous).over() is over


def test_a_single_slow_snapshot_opens_no_issue() -> None:
    calls = enough("cold") + enough("warm")
    samples = [Sample("w", "/api/health", "warm", 200, 1.0)]

    report = summarise("https://x", samples, calls, startup=Startup(7076, 2178))

    assert report.passed
    assert "startup 7076 ms, previous deploy 2178 ms (< 3000 ms)" in markdown(report)


def test_a_missing_startup_reads_as_unknown() -> None:
    assert whole_ms("") is None
    assert whole_ms("2936") == 2936


def test_slots_warm_up_on_both_connections_then_interleave() -> None:
    order = slots(cold=1, warm=2)

    assert order[: 2 * WARMUP] == [("warmup", True), ("warmup", False)] * WARMUP
    assert order[2 * WARMUP :] == [("warm", True), ("warm", True), ("cold", False)]


@pytest.mark.parametrize(("status", "raises"), [(200, False), (404, False), (403, True)])
def test_closing_a_tail_already_gone_is_fine(status: int, raises: bool) -> None:
    cloudflare = httpx.Client(transport=httpx.MockTransport(lambda _: httpx.Response(status, json={})))

    if raises:
        with pytest.raises(httpx.HTTPStatusError):
            close_tail(cloudflare, "https://api/tails", "t1")
    else:
        close_tail(cloudflare, "https://api/tails", "t1")


def test_a_connection_that_never_opens_is_tried_again() -> None:
    """A TLS handshake that never answers, as one did on main on 2026-12-03, is tried CONNECT_RETRIES more times"""
    server = socket.create_server(("127.0.0.1", 0))
    held: list[socket.socket] = []

    def accept() -> None:
        while True:
            try:
                held.append(server.accept()[0])
            except OSError:
                return

    threading.Thread(target=accept, daemon=True).start()
    port = server.getsockname()[1]
    try:
        with client({}, timeout=0.2) as silent, pytest.raises(httpx.ConnectTimeout):
            silent.get(f"https://127.0.0.1:{port}/api/health")
    finally:
        server.close()
        for connection in held:
            connection.close()

    assert len(held) == 1 + CONNECT_RETRIES
