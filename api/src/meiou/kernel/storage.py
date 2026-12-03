"""The two stores every slice may use, as the interfaces slices depend on, and their adapters over Cloudflare bindings.

Slices see only the `Database` and `KeyValue` interfaces. Their adapters over D1 and KV live in
`meiou.kernel.cloudflare`, the one module besides the entrypoint that imports the Workers runtime; the entrypoint puts
them on each request's scope as `Stores`. Tests hand slices in-memory fakes of the same interfaces, so the business
logic runs under plain CPython.

D1 stores facts (content, events, messages); KV holds read-heavy, expiring lookups projected from D1 (sessions, link
lookups). See docs/cv-site-design.md §7.
"""

from abc import ABC, abstractmethod
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

type Row = dict[str, Any]
"""One result row, column name to value"""
type Param = str | int | float | bytes | None
"""A value D1 can bind to a `?` placeholder"""
type Statement = tuple[str, Sequence[Param]]
"""SQL and its parameters, for `Database.batch`"""
SCOPE_KEY = "meiou.stores"
"""Where the entrypoint puts the request's `Stores` on the ASGI scope"""


class Database(ABC):
    """A SQL database: D1 in production, SQLite semantics"""

    @abstractmethod
    async def first(self, sql: str, *params: Param) -> Row | None: ...

    @abstractmethod
    async def all(self, sql: str, *params: Param) -> list[Row]: ...

    @abstractmethod
    async def run(self, sql: str, *params: Param) -> int:
        """Execute a write; returns the number of rows it changed"""

    @abstractmethod
    async def batch(self, statements: Sequence[Statement]) -> list[int]:
        """Execute writes as one transaction, all or none; returns the rows each changed"""


class KeyValue(ABC):
    """A key-value store with expiry: Workers KV in production, eventually consistent across locations"""

    @abstractmethod
    async def get(self, key: str) -> str | None: ...

    @abstractmethod
    async def put(self, key: str, value: str, *, ttl: int | None = None) -> None:
        """Store `value`; `ttl` is seconds until it expires (KV's minimum is 60)"""


@dataclass(frozen=True, slots=True)
class Stores:
    """The stores one request may use"""

    db: Database
    kv: KeyValue


def stamp(moment: datetime) -> str:
    """The one timestamp format in D1: UTC, millisecond ISO 8601, sorting as text"""
    return moment.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.") + f"{moment.microsecond // 1000:03d}Z"
