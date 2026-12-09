"""In-memory stand-ins for D1, KV and outbound HTTP, so slices run under plain CPython"""

import sqlite3
from collections.abc import Mapping, Sequence
from pathlib import Path

from meiou.kernel.outbound import Outbound
from meiou.kernel.storage import Database, KeyValue, Param, Row, Statement

MIGRATIONS = Path(__file__).parent.parent / "migrations"
"""The same SQL wrangler applies to D1, so tests run against the real schema"""


class SqliteDatabase(Database):
    """`Database` over an in-memory SQLite: D1 is SQLite, so queries behave the same

    The test client runs the app on another thread, hence `check_same_thread=False`. Each statement commits on its
    own, as on D1, and `batch` is one explicit transaction, as D1's batch is
    """

    def __init__(self) -> None:
        self.connection = sqlite3.connect(":memory:", check_same_thread=False, autocommit=True)
        self.connection.row_factory = sqlite3.Row
        self.connection.execute("PRAGMA foreign_keys = ON")  # D1 enforces foreign keys
        for migration in sorted(MIGRATIONS.glob("*.sql")):
            self.connection.executescript(migration.read_text(encoding="utf-8"))

    def _execute(self, sql: str, params: Sequence[Param]) -> sqlite3.Cursor:
        return self.connection.execute(sql, tuple(params))

    async def first(self, sql: str, *params: Param) -> Row | None:
        row = self._execute(sql, params).fetchone()
        return None if row is None else dict(row)

    async def all(self, sql: str, *params: Param) -> list[Row]:
        return [dict(row) for row in self._execute(sql, params).fetchall()]

    async def run(self, sql: str, *params: Param) -> int:
        return self._execute(sql, params).rowcount

    async def batch(self, statements: Sequence[Statement]) -> list[int]:
        self.connection.execute("BEGIN")
        try:
            changed = [self._execute(sql, params).rowcount for sql, params in statements]
        except sqlite3.Error:
            self.connection.execute("ROLLBACK")
            raise
        self.connection.execute("COMMIT")
        return changed


class BrokenDatabase(Database):
    """A database that is down"""

    async def first(self, sql: str, *params: Param) -> Row | None:
        raise ConnectionError(sql)

    async def all(self, sql: str, *params: Param) -> list[Row]:
        raise ConnectionError(sql)

    async def run(self, sql: str, *params: Param) -> int:
        raise ConnectionError(sql)

    async def batch(self, statements: Sequence[Statement]) -> list[int]:
        raise ConnectionError(statements[0][0])


class MemoryKeyValue(KeyValue):
    """`KeyValue` over a dict; expiry is recorded, not enforced"""

    def __init__(self) -> None:
        self.values: dict[str, str] = {}
        self.ttls: dict[str, int | None] = {}

    async def get(self, key: str) -> str | None:
        return self.values.get(key)

    async def put(self, key: str, value: str, *, ttl: int | None = None) -> None:
        self.values[key] = value
        self.ttls[key] = ttl


class ScriptedOutbound(Outbound):
    """`Outbound` that answers every POST with one reply, or raises when given an `OSError`; records what was sent.
    A delivery is answered with `status`, as a webhook answers"""

    def __init__(self, reply: object, status: int = 204) -> None:
        self.reply = reply
        self.status = status
        self.sent: list[tuple[str, dict[str, str]]] = []
        self.delivered: list[tuple[str, dict[str, object]]] = []

    async def post_json(self, url: str, body: Mapping[str, str]) -> object:
        self.sent.append((url, dict(body)))
        if isinstance(self.reply, OSError):
            raise self.reply
        return self.reply

    async def deliver_json(self, url: str, body: Mapping[str, object]) -> int:
        self.delivered.append((url, dict(body)))
        if isinstance(self.reply, OSError):
            raise self.reply
        return self.status

    def notices(self) -> list[object]:
        """The text of each notice delivered so far"""
        return [body["content"] for _, body in self.delivered]
