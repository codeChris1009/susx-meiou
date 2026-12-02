"""Cloudflare's HTTP API for the scripts beside the Worker (bench, tools), never for the Worker itself.

Reads CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID from the environment, as api/.env.example lists: locally from
api/.env (`uv run --env-file .env python -m ...`), in CI from the repository secrets.
"""

import os
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

import httpx2 as httpx

DATABASES = "https://api.cloudflare.com/client/v4/accounts/{account}/d1/database"
"""D1's HTTP API: GET finds a database by name, POST `/{uuid}/query` runs one statement with its parameters"""

type Row = dict[str, Any]
"""One result row, column name to value"""


def credentials() -> tuple[str, str]:
    """The account id and API token, from the environment"""
    missing = [name for name in ("CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN") if not os.environ.get(name)]
    if missing:
        raise SystemExit(f"{' and '.join(missing)} not set; api/.env.example lists what is needed")
    return os.environ["CLOUDFLARE_ACCOUNT_ID"], os.environ["CLOUDFLARE_API_TOKEN"]


class Remote:
    """A D1 database reached over Cloudflare's HTTP API"""

    def __init__(self, client: httpx.Client, url: str) -> None:
        self._client = client
        self._url = url

    def __call__(self, sql: str, *params: str) -> list[Row]:
        body: dict[str, Any] = self._client.post(self._url, json={"sql": sql, "params": list(params)}).json()
        if not body.get("success"):
            raise SystemExit(f"D1 refused the statement: {body.get('errors')}")
        rows: list[Row] = body["result"][0]["results"]
        return rows


@contextmanager
def remote(name: str, transport: httpx.BaseTransport | None = None) -> Iterator[Remote]:
    """The D1 database called `name`, looked up by name so no id is copied here"""
    account, token = credentials()
    base = DATABASES.format(account=account)
    with httpx.Client(headers={"authorization": f"Bearer {token}"}, timeout=30, transport=transport) as client:
        found: list[Row] = client.get(base, params={"name": name}).raise_for_status().json()["result"]
        uuids = [database["uuid"] for database in found if database["name"] == name]
        if not uuids:
            raise SystemExit(f"no D1 database is called {name}")
        yield Remote(client, f"{base}/{uuids[0]}/query")
