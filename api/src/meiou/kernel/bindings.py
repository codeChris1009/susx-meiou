"""FastAPI dependencies that hand a request the Worker's bindings, typed.

The entrypoint puts each request's `Stores` on its scope; these are the only functions that read them. A slice asks
for `Database` or `KeyValue` through `Depends`, and a test swaps them with `app.dependency_overrides`.

Every dependency is `async def`: FastAPI runs a plain `def` dependency in a threadpool, and that hop costs real CPU
under Pyodide, where each request has a CPU budget measured in milliseconds.
"""

from typing import Annotated

from fastapi import Depends, Request

from meiou.kernel.storage import SCOPE_KEY, Database, KeyValue, Stores


def _stores(request: Request) -> Stores:
    found = request.scope.get(SCOPE_KEY)
    if not isinstance(found, Stores):
        raise RuntimeError("no stores on this request: the entrypoint sets them, tests override these dependencies")
    return found


async def database(request: Request) -> Database:
    return _stores(request).db


async def key_value(request: Request) -> KeyValue:
    return _stores(request).kv


async def version(request: Request) -> str:
    """The id of the Worker version serving this request; "local" outside Cloudflare"""
    env = request.scope.get("env")
    metadata = getattr(env, "CF_VERSION_METADATA", None)
    return str(metadata.id) if metadata is not None else "local"


async def site_origin(request: Request) -> str | None:
    """`SITE_ORIGIN`: the site whose pages may read a reply; None where it is not set"""
    value = getattr(request.scope.get("env"), "SITE_ORIGIN", None)
    return str(value) if value else None


DatabaseDep = Annotated[Database, Depends(database)]
"""The D1 database, as a route parameter"""
KeyValueDep = Annotated[KeyValue, Depends(key_value)]
"""The KV namespace, as a route parameter"""
VersionDep = Annotated[str, Depends(version)]
"""The serving Worker version id, as a route parameter"""
SiteOriginDep = Annotated[str | None, Depends(site_origin)]
"""The site's origin, as a route parameter"""
