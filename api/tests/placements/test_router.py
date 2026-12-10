"""Where the admin mode has put each project, as the site reads it"""

import sqlite3

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from meiou.kernel import bindings
from tests.fakes import SqliteDatabase

SITE = "https://susx-meiou.susx.workers.dev"
INSERT = "INSERT INTO placements (repo, section, saved_at) VALUES (?, ?, '2026-12-10T00:00:00.000Z')"


@pytest.fixture(autouse=True)
def site(app: FastAPI) -> None:
    async def origin() -> str:
        return SITE

    app.dependency_overrides[bindings.site_origin] = origin


def test_nothing_chosen_yet(client: TestClient) -> None:
    response = client.get("/api/placements")

    assert response.status_code == 200
    assert response.json() == {"placements": {}}


def test_every_choice_by_repository_for_the_site_to_read_afresh(client: TestClient, db: SqliteDatabase) -> None:
    db.connection.execute(INSERT, ("fovea", "practice"))
    db.connection.execute(INSERT, ("yi-64", "work"))

    response = client.get("/api/placements")

    assert response.json() == {"placements": {"fovea": "practice", "yi-64": "work"}}
    assert response.headers["access-control-allow-origin"] == SITE
    assert response.headers["cache-control"] == "no-store"


def test_the_table_takes_only_the_two_sections(db: SqliteDatabase) -> None:
    with pytest.raises(sqlite3.IntegrityError):
        db.connection.execute(INSERT, ("fovea", "gallery"))
