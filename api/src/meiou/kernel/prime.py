"""Priming: run requests through the app before Cloudflare snapshots the Worker's memory.

A Python Worker's top level runs once at deploy and its memory is snapshotted; every cold isolate starts from that
snapshot. Whatever FastAPI, Starlette and Pydantic build lazily on a route's first request (caches, compiled
paths, imports done inside functions) is otherwise rebuilt on each cold isolate's first request, which is the
request a recruiter's click makes. AWS recommends the same step for Lambda SnapStart, where it is called priming.

No event loop runs during the snapshot, so requests are driven by hand: the coroutine is stepped until it finishes.
That works because the primed routes await nothing but their own ASGI `receive` and `send`; stores are swapped for
in-memory stand-ins for the duration, so no binding is touched.
"""

from collections.abc import Coroutine, Iterable, MutableMapping
from typing import Any

from fastapi import FastAPI

from meiou.kernel import bindings
from meiou.kernel.storage import Database, KeyValue, Param, Row

type Message = MutableMapping[str, Any]
"""One ASGI event"""


class _IdleDatabase(Database):
    """Answers every query with nothing, as an empty database would"""

    async def first(self, sql: str, *params: Param) -> Row | None:
        return {"ok": 1}

    async def all(self, sql: str, *params: Param) -> list[Row]:
        return []

    async def run(self, sql: str, *params: Param) -> int:
        return 0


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


async def _request(app: FastAPI, path: str, sent: list[Message]) -> None:
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.0"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "https",
        "path": path,
        "raw_path": path.encode(),
        "query_string": b"",
        "headers": [(b"host", b"prime.local"), (b"user-agent", b"meiou-prime")],
        "client": None,
        "server": ("prime.local", 443),
    }

    async def receive() -> Message:
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message: Message) -> None:
        sent.append(message)

    await app(scope, receive, send)


def prime(app: FastAPI, paths: Iterable[str]) -> dict[str, int]:
    """Request each path once against idle stores; returns each path's status, so a failure is visible"""
    saved = dict(app.dependency_overrides)
    app.dependency_overrides.update({bindings.database: _idle_database, bindings.key_value: _idle_key_value})
    statuses: dict[str, int] = {}
    try:
        for path in paths:
            sent: list[Message] = []
            _drive(_request(app, path, sent))
            start = next(m for m in sent if m["type"] == "http.response.start")
            statuses[path] = int(start["status"])
    finally:
        app.dependency_overrides.clear()
        app.dependency_overrides.update(saved)
    return statuses
