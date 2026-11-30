from bench.bench import MIN_SAMPLES, Invocation, Sample, interleave, markdown, parse_tail, percentile, summarise

TAIL = """{
  "cpuTime": 4, "wallTime": 5, "scriptVersion": {"id": "aaaaaaaa-1"},
  "event": {"request": {"url": "https://x.workers.dev/api/health", "headers": {"x-bench-kind": "warm"}}}
}
{"cpuTime": 30, "wallTime": 31, "event": {"request": {"url": "https://x.workers.dev/api/health?q=1"}}}
{"cpuTime": 1, "wallTime": 1, "event": {"request": {"url": "https://x.workers.dev/favicon.ico"}}}
"""


def test_parse_tail_reads_back_to_back_pretty_json() -> None:
    calls = parse_tail(TAIL)

    assert calls[0] == Invocation("/api/health", "warm", "aaaaaaaa", 4.0, 5.0)
    assert calls[1] == Invocation("/api/health", "other", "", 30.0, 31.0)
    assert len(calls) == 3


def test_percentile_is_nearest_rank() -> None:
    values = [float(v) for v in range(1, 101)]

    assert percentile(values, 0.95) == 95.0
    assert percentile([7.0], 0.95) == 7.0


def test_budget_counts_only_gated_routes() -> None:
    samples = [Sample("/api/health", "warm", 200, 100.0)] * 2

    report = summarise("https://x", samples, parse_tail(TAIL))

    assert report.cpu_all is not None
    assert report.cpu_all.n == 2
    assert report.cpu_all.p95 == 30.0
    assert not report.passed


def enough(kind: str, cpu: float = 1.0) -> list[Invocation]:
    """A full sample of one kind on every gated route"""
    return [
        Invocation(route, kind, "", cpu, cpu)
        for route in ("/api/health", "/api/health/ready")
        for _ in range(MIN_SAMPLES)
    ]


def test_within_budget_needs_both_kinds_measured_and_low() -> None:
    calls = enough("cold") + enough("warm")
    samples = [Sample("/api/health", "warm", 200, 1.0)]

    assert summarise("https://x", samples, calls).passed
    assert not summarise("https://x", samples, enough("cold")).passed
    assert not summarise("https://x", samples, calls, startup_ms=5000).passed


def test_a_server_error_breaks_the_error_budget() -> None:
    calls = enough("cold") + enough("warm")
    samples = [Sample("/api/health", "warm", 200, 1.0)] * 99 + [Sample("/api/health", "warm", 503, 1.0)]

    report = summarise("https://x", samples, calls)

    assert report.error_rate == 0.01
    assert not report.passed


def test_warmup_requests_count_nowhere() -> None:
    calls = [*enough("cold"), *enough("warm"), Invocation("/api/health", "warmup", "", 900.0, 900.0)]

    report = summarise("https://x", [Sample("/api/health", "warm", 200, 1.0)], calls)

    assert report.passed
    assert all("warmup" not in key for key in report.cpu)


def test_interleave_spreads_cold_requests_evenly() -> None:
    kinds = interleave(2, 4)

    assert kinds.count("cold") == 2
    assert kinds.count("warm") == 4
    assert kinds == ["warm", "warm", "cold", "warm", "warm", "cold"]


def test_too_few_samples_is_inconclusive_however_fast() -> None:
    calls = enough("cold") + enough("warm")[:5]

    report = summarise("https://x", [Sample("/api/health", "warm", 200, 1.0)], calls)

    assert not report.passed
    assert report.thin == ["/api/health warm", "/api/health/ready warm"]
    assert "inconclusive" in markdown(report)
