"""In-memory stand-ins for D1 and KV, so slices run under plain CPython"""

import sqlite3
from collections.abc import Sequence

from meiou.kernel.storage import Database, KeyValue, Param, Row


class SqliteDatabase(Database):
    """`Database` over an in-memory SQLite: D1 is SQLite, so queries behave the same

    The test client runs the app on another thread, hence `check_same_thread=False`
    """

    def __init__(self) -> None:
        self.connection = sqlite3.connect(":memory:", check_same_thread=False)
        self.connection.row_factory = sqlite3.Row

    def _execute(self, sql: str, params: Sequence[Param]) -> sqlite3.Cursor:
        return self.connection.execute(sql, tuple(params))

    async def first(self, sql: str, *params: Param) -> Row | None:
        row = self._execute(sql, params).fetchone()
        return None if row is None else dict(row)

    async def all(self, sql: str, *params: Param) -> list[Row]:
        return [dict(row) for row in self._execute(sql, params).fetchall()]

    async def run(self, sql: str, *params: Param) -> int:
        return self._execute(sql, params).rowcount


class BrokenDatabase(Database):
    """A database that is down"""

    async def first(self, sql: str, *params: Param) -> Row | None:
        raise ConnectionError(sql)

    async def all(self, sql: str, *params: Param) -> list[Row]:
        raise ConnectionError(sql)

    async def run(self, sql: str, *params: Param) -> int:
        raise ConnectionError(sql)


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
