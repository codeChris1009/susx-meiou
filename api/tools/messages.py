"""Contact messages from the terminal, until the admin (phase 5) has a page for them.

    uv run --env-file .env python -m tools.messages            # the last 30 days, newest first
    uv run --env-file .env python -m tools.messages --days 365 # everything still kept

Reads D1 through Cloudflare's HTTP API with CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, as api/.env.example lists.
`--database meiou-staging` reads staging instead. Messages hold the sender's email: print them to a terminal, never
into a file or an issue.
"""

import argparse
import sys
from datetime import UTC, datetime, timedelta

from tools.cloudflare import Row, remote
from tools.links import Query

RECENT = """
SELECT received_at, name, email, company, locale, body FROM messages
WHERE received_at >= ? ORDER BY received_at DESC
"""
"""Messages received since a moment, newest first"""


def recent(query: Query, days: int, now: datetime) -> list[Row]:
    """Messages from the last `days` days"""
    since = (now - timedelta(days=days)).astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    return query(RECENT, since)


def render(rows: list[Row]) -> str:
    """Each message as a header line and its body, indented"""
    if not rows:
        return "(none)"
    blocks = []
    for row in rows:
        sender = " · ".join(str(row[key]) for key in ("received_at", "name", "email", "company", "locale") if row[key])
        body = "\n".join(f"    {line}" for line in str(row["body"]).splitlines())
        blocks.append(f"{sender}\n{body}")
    return "\n\n".join(blocks)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--database", default="meiou", help="D1 database name (default: production)")
    parser.add_argument("--days", type=int, default=30, help="How far back to look (default: 30)")
    args = parser.parse_args()

    with remote(args.database) as query:
        print(render(recent(query, args.days, datetime.now(UTC))))
    return 0


if __name__ == "__main__":
    sys.exit(main())
