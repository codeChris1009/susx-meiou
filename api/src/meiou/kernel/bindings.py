"""FastAPI dependencies that hand a request the Worker's bindings, typed.

The Workers ASGI adapter puts the Worker's `env` on every request's scope (`scope["env"]`); these are the only
functions that read it. A slice asks for `Database` or `KeyValue` through `Depends`, and a test swaps them with
`app.dependency_overrides`.

Every dependency is `async def`: FastAPI runs a plain `def` dependency in a threadpool, and that hop costs real CPU
under Pyodide, where each request has a CPU budget measured in milliseconds.
"""

from typing import Annotated, Any

from fastapi import Depends, Request

from meiou.kernel.storage import D1, KV, Database, KeyValue


def worker_env(request: Request) -> Any:
    return request.scope["env"]


async def database(request: Request) -> Database:
    return D1(worker_env(request).DB)


async def key_value(request: Request) -> KeyValue:
    return KV(worker_env(request).KV)


async def version(request: Request) -> str:
    """The id of the Worker version serving this request; "local" outside Cloudflare"""
    env = request.scope.get("env")
    metadata = getattr(env, "CF_VERSION_METADATA", None)
    return str(metadata.id) if metadata is not None else "local"


DatabaseDep = Annotated[Database, Depends(database)]
"""The D1 database, as a route parameter"""
KeyValueDep = Annotated[KeyValue, Depends(key_value)]
"""The KV namespace, as a route parameter"""
VersionDep = Annotated[str, Depends(version)]
"""The serving Worker version id, as a route parameter"""
