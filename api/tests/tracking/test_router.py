import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from meiou.kernel import bindings, edge, notify
from tests.fakes import ScriptedOutbound, SqliteDatabase

BEACON = '{"visit":"0b6f7a52-1c3e-4c1f-9a7e-2f4d8e6b1a90","type":"open","locale":"en-US"}'


@pytest.fixture(autouse=True)
def visitor(app: FastAPI) -> None:
    """A visitor from somewhere visits are recorded"""

    async def american() -> edge.Edge:
        return edge.Edge(country="US")

    app.dependency_overrides[edge.edge] = american


def come_from(app: FastAPI, country: str | None) -> None:
    async def there() -> edge.Edge:
        return edge.Edge(organization="Deutsche Telekom AG", country=country)

    app.dependency_overrides[edge.edge] = there


def test_a_links_first_open_is_announced_once(app: FastAPI, client: TestClient, db: SqliteDatabase) -> None:
    discord = ScriptedOutbound(None)

    async def configured() -> notify.Notifier:
        return notify.Notifier(discord, "https://discord.com/api/webhooks/1/key")

    async def google() -> edge.Edge:
        return edge.Edge(organization="Google LLC", country="US")

    app.dependency_overrides[notify.notifier] = configured
    app.dependency_overrides[edge.edge] = google
    db.connection.execute("INSERT INTO links (code, label) VALUES ('k3f9x2', 'Google SWE')")
    opened = json.loads(BEACON) | {"code": "k3f9x2"}
    again = opened | {"visit": "1b6f7a52-1c3e-4c1f-9a7e-2f4d8e6b1a90"}

    for beacon in (opened, again):
        assert client.post("/api/beacon", content=json.dumps(beacon)).status_code == 204
    assert client.post("/api/beacon", content=json.dumps(opened), headers={"sec-gpc": "1"}).status_code == 204

    assert discord.notices() == ["追蹤連結「Google SWE」第一次被開啟 · Google LLC · US · en-US"]


def test_a_beacon_is_recorded_with_the_edges_organization(app: FastAPI, client: TestClient, db: SqliteDatabase) -> None:
    async def google() -> edge.Edge:
        return edge.Edge(organization="Google LLC", country="US")

    app.dependency_overrides[edge.edge] = google

    response = client.post("/api/beacon", content=BEACON, headers={"content-type": "text/plain"})

    assert response.status_code == 204
    row = db.connection.execute("SELECT organization, network FROM visits").fetchone()
    assert dict(row) == {"organization": "Google LLC", "network": "company"}


def test_do_not_track_and_global_privacy_control_store_nothing(client: TestClient, db: SqliteDatabase) -> None:
    for header in ({"dnt": "1"}, {"sec-gpc": "1"}):
        response = client.post("/api/beacon", content=BEACON, headers=header)

        assert response.status_code == 204
    assert db.connection.execute("SELECT count(*) FROM visits").fetchone()[0] == 0


def test_a_malformed_beacon_is_rejected(client: TestClient) -> None:
    assert client.post("/api/beacon", content='{"visit":"nope","type":"open"}').status_code == 422
    assert client.post("/api/beacon", content=BEACON.replace("open", "click")).status_code == 422
    assert client.post("/api/beacon", content="x" * 4096).status_code == 413


@pytest.mark.parametrize("country", ["DE", None])
def test_nothing_from_the_eea_or_an_unknown_place_is_stored_or_announced(
    app: FastAPI, client: TestClient, db: SqliteDatabase, country: str | None
) -> None:
    come_from(app, country)
    db.connection.execute("INSERT INTO links (code, label) VALUES ('k3f9x2', 'Google SWE')")

    response = client.post("/api/beacon", content=json.dumps(json.loads(BEACON) | {"code": "k3f9x2"}))

    assert response.status_code == 204
    assert db.connection.execute("SELECT count(*) FROM visits").fetchone()[0] == 0
    assert db.connection.execute("SELECT count(*) FROM events").fetchone()[0] == 0
    assert db.connection.execute("SELECT first_opened_at FROM links").fetchone()[0] is None


@pytest.mark.parametrize(("country", "recordable"), [("US", True), ("FR", False), (None, False)])
def test_the_page_is_told_whether_it_may_ask(
    app: FastAPI, client: TestClient, country: str | None, recordable: bool
) -> None:
    come_from(app, country)

    async def origin() -> str:
        return "https://susx-meiou.susx.workers.dev"

    app.dependency_overrides[bindings.site_origin] = origin

    response = client.get("/api/beacon/region")

    assert response.json() == {"recordable": recordable}
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["access-control-allow-origin"] == "https://susx-meiou.susx.workers.dev"
