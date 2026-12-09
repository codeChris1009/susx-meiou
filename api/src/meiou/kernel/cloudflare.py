"""The D1, KV and fetch adapters: the Workers runtime side of `meiou.kernel.storage` and `meiou.kernel.outbound`.

Imports `pyodide.ffi`, which exists only inside the Workers runtime, so only the entrypoint imports
this module; slices and tests depend on the interfaces in `meiou.kernel.storage` and never load it.
"""

import json
from collections.abc import Mapping, Sequence
from http import HTTPMethod
from typing import Any

from pyodide.ffi import JsException, jsnull
from workers import fetch

from meiou.kernel.outbound import Outbound
from meiou.kernel.storage import Database, KeyValue, Param, Row, Statement, Stores


def _js_params(params: Sequence[Param]) -> list[Any]:
    """Python None becomes JS undefined by default, which D1 rejects as a bind value; it must be JS null"""
    return [jsnull if p is None else p for p in params]


def _to_py(value: Any) -> Any:
    return value.to_py() if hasattr(value, "to_py") else value


class D1(Database):
    """`Database` over a D1 binding"""

    def __init__(self, binding: Any) -> None:
        self._db = binding

    def _statement(self, sql: str, params: Sequence[Param]) -> Any:
        statement = self._db.prepare(sql)
        return statement.bind(*_js_params(params)) if params else statement

    async def first(self, sql: str, *params: Param) -> Row | None:
        row = await self._statement(sql, params).first()
        return None if row is None else _to_py(row)

    async def all(self, sql: str, *params: Param) -> list[Row]:
        result = await self._statement(sql, params).all()
        return list(_to_py(result.results))

    async def run(self, sql: str, *params: Param) -> int:
        result = await self._statement(sql, params).run()
        return int(result.meta.changes)

    async def batch(self, statements: Sequence[Statement]) -> list[int]:
        # A plain list: the SDK wraps the binding and converts its arguments itself. Converting first (to_js, or a
        # JS array) hands D1 borrowed proxies that Pyodide destroys before the batch reads them
        results = await self._db.batch([self._statement(sql, params) for sql, params in statements])
        return [int(result.meta.changes) for result in results]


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
        await self._kv.put(key, value, {"expirationTtl": ttl})  # the SDK converts the dict to a JS options object


class Fetch(Outbound):
    """`Outbound` over the runtime's `fetch`"""

    async def post_json(self, url: str, body: Mapping[str, str]) -> object:
        try:
            response = await fetch(
                url, method=HTTPMethod.POST, headers={"content-type": "application/json"}, body=json.dumps(dict(body))
            )
            return await response.json()
        except JsException as error:  # unreachable, or a reply that is not JSON
            raise OSError(str(error)) from error

    async def deliver_json(self, url: str, body: Mapping[str, object]) -> int:
        try:
            response = await fetch(
                url, method=HTTPMethod.POST, headers={"content-type": "application/json"}, body=json.dumps(dict(body))
            )
        except JsException as error:  # unreachable
            raise OSError(str(error)) from error
        return int(response.status)


def stores(env: Any) -> Stores:
    """The stores behind a Worker's bindings"""
    return Stores(db=D1(env.DB), kv=KV(env.KV))
