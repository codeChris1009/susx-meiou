"""Probes for the stores: one cheap read each, so readiness costs little CPU and no writes"""

import sys
import time
from collections.abc import Awaitable, Callable

from meiou.features.health.schemas import Check, Liveness, Readiness, Store
from meiou.kernel.storage import Database, KeyValue

PROBE_KEY = "health:probe"
"""A key the KV probe reads; it never exists, so the read costs no stored data"""


def liveness(version: str) -> Liveness:
    info = sys.version_info
    return Liveness(version=version, python=f"{info.major}.{info.minor}.{info.micro}")


async def _probe(name: Store, run: Callable[[], Awaitable[object]]) -> Check:
    start = time.perf_counter()
    try:
        await run()
    except Exception as error:  # noqa: BLE001 — a failing store is a result to report, not a crash
        return Check(name=name, ok=False, ms=_since(start), error=type(error).__name__)
    return Check(name=name, ok=True, ms=_since(start))


def _since(start: float) -> float:
    return round((time.perf_counter() - start) * 1000, 2)


async def readiness(db: Database, kv: KeyValue) -> Readiness:
    # One after the other, not gathered: priming drives this route with no event loop, and gather needs one
    checks = (
        await _probe("d1", lambda: db.first("SELECT 1 AS ok")),
        await _probe("kv", lambda: kv.get(PROBE_KEY)),
    )
    return Readiness(ok=all(c.ok for c in checks), checks=checks)
