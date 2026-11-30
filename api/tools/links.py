"""Tracking links from the terminal, until the admin (phase 5) has a page for them.

    uv run --env-file .env python tools/links.py new "Google · SWE · 2026-12"   # prints the URL to send
    uv run --env-file .env python tools/links.py list                            # every link, its visits, companies
    uv run --env-file .env python tools/links.py show k3f9x2                     # one link's visits, event by event

Reads and writes D1 through Cloudflare's HTTP API, every value a bound parameter, with CLOUDFLARE_API_TOKEN (D1 Edit)
and CLOUDFLARE_ACCOUNT_ID as api/.env.example lists. `--database meiou-staging` works on staging instead.
"""

import argparse
import os
import secrets
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any, Protocol

import httpx2 as httpx

SITE = "https://susx-meiou.susx.workers.dev"
"""Where a tracking link points, as `site.url` in src/site.ts; the site strips `?r=` once it has sent the beacon"""
DATABASES = "https://api.cloudflare.com/client/v4/accounts/{account}/d1/database"
"""D1's HTTP API: GET finds a database by name, POST `/{uuid}/query` runs one statement with its parameters"""
ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"
"""Lowercase letters and digits without the ones read alike (i, l, o, 0, 1); six give about 887 million codes"""
CODE_LENGTH = 6
"""Within the 6 to 12 characters the links table and the beacon accept"""

type Row = dict[str, Any]
"""One result row, column name to value"""


class Query(Protocol):
    """Runs one SQL statement with `?` placeholders bound to `params`, returning its rows"""

    def __call__(self, sql: str, *params: str) -> list[Row]: ...


def credentials() -> tuple[str, str]:
    """The account id and API token, from the environment"""
    missing = [name for name in ("CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN") if not os.environ.get(name)]
    if missing:
        raise SystemExit(f"{' and '.join(missing)} not set; api/.env.example lists what the tools need")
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


def new(query: Query, label: str) -> str:
    """Make a link and return the URL to send"""
    code = "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))
    query("INSERT INTO links (code, label) VALUES (?, ?)", code, label)
    return f"{SITE}/?r={code}"


LIST = """
SELECT l.code, l.label, l.created_at, l.first_opened_at,
       count(v.id) AS visits,
       group_concat(DISTINCT CASE WHEN v.network = 'company' THEN v.organization END) AS companies
FROM links l LEFT JOIN visits v ON v.link_id = l.id
GROUP BY l.id ORDER BY l.created_at DESC
"""
"""Every link, newest first, with how many visits it brought and the companies they came from"""

SHOW = """
SELECT v.started_at, v.organization, v.network, v.country, v.locale,
       group_concat(e.type || coalesce(':' || e.target, '') || coalesce(' ' || (e.ms / 1000) || 's', ''), ' → ') AS path
FROM links l JOIN visits v ON v.link_id = l.id LEFT JOIN events e ON e.visit_id = v.id
WHERE l.code = ?
GROUP BY v.id ORDER BY v.started_at
"""
"""One link's visits in order, each with what the visitor did"""


def lines(rows: list[Row]) -> list[str]:
    """One line per row, `column=value` for each value present"""
    return ["  ".join(f"{key}={value}" for key, value in row.items() if value is not None) for row in rows] or [
        "(none)"
    ]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--database", default="meiou", help="D1 database name (default: production)")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("new", help="Make a link").add_argument("label", help="Only you see it, e.g. the company")
    commands.add_parser("list", help="Every link and who opened it")
    commands.add_parser("show", help="One link's visits").add_argument("code")
    args = parser.parse_args()

    with remote(args.database) as query:
        if args.command == "new":
            print(new(query, args.label))
        elif args.command == "list":
            print("\n".join(lines(query(LIST))))
        else:
            print("\n".join(lines(query(SHOW, args.code))))
    return 0


if __name__ == "__main__":
    sys.exit(main())
