from fastapi import FastAPI
from fastapi.testclient import TestClient

from meiou.kernel import edge
from tests.fakes import SqliteDatabase

BEACON = '{"visit":"0b6f7a52-1c3e-4c1f-9a7e-2f4d8e6b1a90","type":"open","locale":"en-US"}'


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
