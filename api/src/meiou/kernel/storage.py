"""The two stores every slice may use, as the interfaces slices depend on, and their adapters over Cloudflare bindings.

Slices see only the `Database` and `KeyValue` interfaces; the adapters are the one place that crosses into JavaScript
(D1 and KV are JS objects reached through Pyodide's FFI). Tests hand slices in-memory fakes of the same interfaces, so
the business logic runs under plain CPython. Pyodide's modules are imported inside the adapters, never at module level,
for the same reason.

D1 stores facts (content, events, messages); KV holds read-heavy, expiring lookups projected from D1 (sessions, link
lookups). See docs/cv-site-design.md §7.
"""

from abc import ABC, abstractmethod
from collections.abc import Mapping, Sequence
from typing import Any

type Row = dict[str, Any]
"""One result row, column name to value"""
type Param = str | int | float | bytes | None
"""A value D1 can bind to a `?` placeholder"""


class Database(ABC):
    """A SQL database: D1 in production, SQLite semantics"""

    @abstractmethod
    async def first(self, sql: str, *params: Param) -> Row | None: ...

    @abstractmethod
    async def all(self, sql: str, *params: Param) -> list[Row]: ...

    @abstractmethod
    async def run(self, sql: str, *params: Param) -> int:
        """Execute a write; returns the number of rows it changed"""


class KeyValue(ABC):
    """A key-value store with expiry: Workers KV in production, eventually consistent across locations"""

    @abstractmethod
    async def get(self, key: str) -> str | None: ...

    @abstractmethod
    async def put(self, key: str, value: str, *, ttl: int | None = None) -> None:
        """Store `value`; `ttl` is seconds until it expires (KV's minimum is 60)"""


def _to_js_params(params: Sequence[Param]) -> list[Any]:
    """Python None becomes JS undefined by default, which D1 rejects as a bind value; it must be JS null"""
    from pyodide.ffi import jsnull  # noqa: PLC0415

    return [jsnull if p is None else p for p in params]


def _to_py(value: Any) -> Any:
    return value.to_py() if hasattr(value, "to_py") else value


class D1(Database):
    """`Database` over a D1 binding"""

    def __init__(self, binding: Any) -> None:
        self._db = binding

    def _statement(self, sql: str, params: Sequence[Param]) -> Any:
        statement = self._db.prepare(sql)
        return statement.bind(*_to_js_params(params)) if params else statement

    async def first(self, sql: str, *params: Param) -> Row | None:
        row = await self._statement(sql, params).first()
        return None if row is None else _to_py(row)

    async def all(self, sql: str, *params: Param) -> list[Row]:
        result = await self._statement(sql, params).all()
        return list(_to_py(result.results))

    async def run(self, sql: str, *params: Param) -> int:
        result = await self._statement(sql, params).run()
        return int(result.meta.changes)


class KV(KeyValue):
    """`KeyValue` over a Workers KV binding"""

    def __init__(self, binding: Any) -> None:
        self._kv = binding

    async def get(self, key: str) -> str | None:
        value = await self._kv.get(key)
        return None if value is None else str(value)

    async def put(self, key: str, value: str, *, ttl: int | None = None) -> None:
        if ttl is None:
            await self._kv.put(key, value)
            return
        from js import Object  # noqa: PLC0415
        from pyodide.ffi import to_js  # noqa: PLC0415

        options: Mapping[str, int] = {"expirationTtl": ttl}
        await self._kv.put(key, value, to_js(options, dict_converter=Object.fromEntries))
