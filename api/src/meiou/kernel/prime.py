"""Priming: run requests through the app before Cloudflare snapshots the Worker's memory.

A Python Worker's top level runs once at deploy and its memory is snapshotted; every cold isolate starts from that
snapshot. Whatever FastAPI, Starlette and Pydantic build lazily on a route's first request (caches, compiled
paths, imports done inside functions) is otherwise rebuilt on each cold isolate's first request, which is the
request a recruiter's click makes. AWS recommends the same step for Lambda SnapStart, where it is called priming.

No event loop runs during the snapshot, so requests are driven by hand: the coroutine is stepped until it finishes.
That works because the primed routes await nothing but their own ASGI `receive` and `send`; stores are swapped for
in-memory stand-ins for the duration, so no binding is touched.
"""

from collections.abc import Coroutine, Iterable, MutableMapping, Sequence
from typing import Any

from fastapi import FastAPI

from meiou.kernel import bindings
from meiou.kernel.edge import SCOPE_KEY, Edge
from meiou.kernel.storage import Database, KeyValue, Param, Row, Statement

type Message = MutableMapping[str, Any]
"""One ASGI event"""
type Call = tuple[str, str, bytes]
"""A request to prime: method, path and body, e.g. `("GET", "/api/health", b"")`"""

VISITOR = Edge(country="US")
"""Who the primed requests come from: somewhere a visit is recorded, so the beacon route runs to its end"""


class _IdleDatabase(Database):
    """Answers every query with nothing, as an empty database would"""

    async def first(self, sql: str, *params: Param) -> Row | None:
        return None

    async def all(self, sql: str, *params: Param) -> list[Row]:
        return []

    async def run(self, sql: str, *params: Param) -> int:
        return 0

    async def batch(self, statements: Sequence[Statement]) -> list[int]:
        return [0] * len(statements)


class _IdleKeyValue(KeyValue):
    """Holds no keys and forgets every write"""

    async def get(self, key: str) -> str | None:
        return None

    async def put(self, key: str, value: str, *, ttl: int | None = None) -> None:
        return None


async def _idle_database() -> Database:
    return _IdleDatabase()


async def _idle_key_value() -> KeyValue:
    return _IdleKeyValue()


def _drive(coroutine: Coroutine[Any, Any, None]) -> None:
    """Run a coroutine that never suspends on a real future, without an event loop"""
    try:
        while True:
            coroutine.send(None)
    except StopIteration:
        return


async def _request(app: FastAPI, call: Call, sent: list[Message]) -> None:
    method, path, body = call
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.0"},
        "http_version": "1.1",
        "method": method,
        "scheme": "https",
        "path": path,
        "raw_path": path.encode(),
        "query_string": b"",
        "headers": [(b"host", b"prime.local"), (b"user-agent", b"meiou-prime"), (b"content-type", b"text/plain")],
        "client": None,
        "server": ("prime.local", 443),
        SCOPE_KEY: VISITOR,
    }

    async def receive() -> Message:
        return {"type": "http.request", "body": body, "more_body": False}

    async def send(message: Message) -> None:
        sent.append(message)

    await app(scope, receive, send)


def prime(app: FastAPI, calls: Iterable[Call]) -> dict[str, int]:
    """Make each call once against idle stores; returns each path's status, so a failure is visible"""
    saved = dict(app.dependency_overrides)
    app.dependency_overrides.update({bindings.database: _idle_database, bindings.key_value: _idle_key_value})
    statuses: dict[str, int] = {}
    try:
        for call in calls:
            sent: list[Message] = []
            _drive(_request(app, call, sent))
            start = next(m for m in sent if m["type"] == "http.response.start")
            statuses[call[1]] = int(start["status"])
    finally:
        app.dependency_overrides.clear()
        app.dependency_overrides.update(saved)
    return statuses
