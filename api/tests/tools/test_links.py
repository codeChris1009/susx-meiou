import json

import httpx2 as httpx
import pytest
from tools.links import ALPHABET, CODE_LENGTH, LIST, SHOW, SITE, Row, lines, new, remote

from tests.fakes import SqliteDatabase


class LocalQuery:
    """The tool's queries run against the real schema in SQLite, as they would on D1"""

    def __init__(self) -> None:
        self.connection = SqliteDatabase().connection

    def __call__(self, sql: str, *params: str) -> list[Row]:
        return [dict(row) for row in self.connection.execute(sql, params).fetchall()]


def test_a_new_link_is_a_fresh_code_on_the_site() -> None:
    query = LocalQuery()

    url = new(query, "Acme · SWE")

    code = url.removeprefix(f"{SITE}/?r=")
    assert len(code) == CODE_LENGTH
    assert set(code) <= set(ALPHABET)
    assert query("SELECT label FROM links WHERE code = ?", code) == [{"label": "Acme · SWE"}]


def test_list_and_show_report_who_opened_a_link() -> None:
    query = LocalQuery()
    code = new(query, "Acme").rsplit("=", 1)[1]
    query(
        "INSERT INTO visits (id, link_id, started_at, organization, network) "
        "SELECT ?, id, '2026-11-30T00:00:00.000Z', 'Acme Corp', 'company' FROM links WHERE code = ?",
        "0b6f7a52-1c3e-4c1f-9a7e-2f4d8e6b1a90",
        code,
    )
    query(
        "INSERT INTO events (visit_id, at, type, target, ms) VALUES (?, '2026-11-30T00:00:01.000Z', 'leave', ?, ?)",
        "0b6f7a52-1c3e-4c1f-9a7e-2f4d8e6b1a90",
        "fovea",
        "12000",
    )

    listed = query(LIST)
    shown = query(SHOW, code)

    assert listed[0]["visits"] == 1
    assert listed[0]["companies"] == "Acme Corp"
    assert shown[0]["path"] == "leave:fovea 12s"
    assert lines([]) == ["(none)"]


def test_remote_finds_the_database_by_name_and_binds_every_value(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CLOUDFLARE_ACCOUNT_ID", "account")
    monkeypatch.setenv("CLOUDFLARE_API_TOKEN", "token")
    sent: list[dict[str, object]] = []

    def cloudflare(request: httpx.Request) -> httpx.Response:
        assert request.headers["authorization"] == "Bearer token"
        if request.method == "GET":
            return httpx.Response(200, json={"result": [{"name": "meiou-staging", "uuid": "u2"}]})
        assert request.url.path == "/client/v4/accounts/account/d1/database/u2/query"
        sent.append(json.loads(request.content))
        return httpx.Response(200, json={"success": True, "result": [{"results": [{"one": 1}]}]})

    with remote("meiou-staging", httpx.MockTransport(cloudflare)) as query:
        rows = query("SELECT ? AS one", "1")

    assert rows == [{"one": 1}]
    assert sent == [{"sql": "SELECT ? AS one", "params": ["1"]}]


def test_remote_stops_on_a_refused_statement(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CLOUDFLARE_ACCOUNT_ID", "account")
    monkeypatch.setenv("CLOUDFLARE_API_TOKEN", "token")

    def cloudflare(request: httpx.Request) -> httpx.Response:
        if request.method == "GET":
            return httpx.Response(200, json={"result": [{"name": "meiou", "uuid": "u1"}]})
        return httpx.Response(400, json={"success": False, "errors": [{"message": "no such table"}]})

    with remote("meiou", httpx.MockTransport(cloudflare)) as query, pytest.raises(SystemExit, match="no such table"):
        query("SELECT * FROM nothing")
