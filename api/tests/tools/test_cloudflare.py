import json

import httpx2 as httpx
import pytest
from tools.cloudflare import credentials, remote


def test_credentials_name_what_is_missing(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CLOUDFLARE_ACCOUNT_ID", "account")
    monkeypatch.delenv("CLOUDFLARE_API_TOKEN", raising=False)

    with pytest.raises(SystemExit, match="CLOUDFLARE_API_TOKEN not set"):
        credentials()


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
