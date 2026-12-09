import sqlite3
from datetime import UTC, datetime, timedelta

import pytest

from meiou.features.tracking import service
from meiou.features.tracking.network import classify
from meiou.features.tracking.schemas import Beacon
from meiou.kernel.edge import UNKNOWN, Edge
from tests.fakes import SqliteDatabase

VISIT = "0b6f7a52-1c3e-4c1f-9a7e-2f4d8e6b1a90"
NOW = datetime(2026, 12, 1, 9, 30, tzinfo=UTC)
GOOGLE = Edge(organization="Google LLC", country="TW")

pytestmark = pytest.mark.anyio
"""The service is async; anyio, installed with FastAPI, runs these tests"""


async def link(db: SqliteDatabase, code: str = "k3f9x2") -> None:
    await db.run("INSERT INTO links (code, label) VALUES (?, ?)", code, "Google SWE")


@pytest.mark.parametrize(
    ("organization", "network"),
    [
        ("Google LLC", "company"),
        ("Microsoft Corporation", "company"),
        ("Deutsche Bank AG", "company"),
        ("Chunghwa Telecom Co., Ltd.", "consumer"),
        ("Taiwan Mobile Co., Ltd.", "consumer"),
        ("Comcast Cable Communications, LLC", "consumer"),
        ("Zscaler, Inc.", "consumer"),
        ("Amazon Data Services Ireland Limited", "consumer"),
        ("Amazon.com, Inc.", "company"),
        (None, "unknown"),
    ],
)
def test_classify(organization: str | None, network: str) -> None:
    assert classify(organization) == network


async def test_opening_a_link_starts_a_visit_and_marks_the_link_opened() -> None:
    db = SqliteDatabase()
    await link(db)

    await service.record(db, Beacon(visit=VISIT, type="open", code="k3f9x2", locale="en-US"), GOOGLE, NOW)

    visit = await db.first("SELECT * FROM visits")
    assert visit is not None
    assert visit["organization"] == "Google LLC"
    assert visit["network"] == "company"
    assert visit["country"] == "TW"
    assert visit["locale"] == "en-US"
    opened = await db.first("SELECT first_opened_at FROM links")
    assert opened == {"first_opened_at": "2026-12-01T09:30:00.000Z"}
    assert await db.all("SELECT type FROM events") == [{"type": "open"}]


async def test_the_first_open_stays_the_first() -> None:
    db = SqliteDatabase()
    await link(db)
    first = await service.record(db, Beacon(visit=VISIT, type="open", code="k3f9x2"), GOOGLE, NOW)
    other = "1b6f7a52-1c3e-4c1f-9a7e-2f4d8e6b1a90"

    again = await service.record(db, Beacon(visit=other, type="open", code="k3f9x2"), GOOGLE, NOW + timedelta(days=1))

    assert await db.first("SELECT first_opened_at FROM links") == {"first_opened_at": "2026-12-01T09:30:00.000Z"}
    assert first == service.FirstOpen(label="Google SWE")
    assert again is None


async def test_only_a_links_first_open_is_returned() -> None:
    db = SqliteDatabase()
    await link(db)
    opened = Beacon(visit=VISIT, type="open", code="k3f9x2")

    assert await service.record(db, Beacon(visit=VISIT, type="open"), UNKNOWN, NOW) is None
    assert await service.record(db, opened, GOOGLE, NOW) is None, "the visit was already open"
    assert await service.record(db, Beacon(visit=VISIT, type="view", target="fovea"), GOOGLE, NOW) is None


def test_a_first_open_notice_names_the_link_and_the_network() -> None:
    opened = service.FirstOpen(label="Google · SWE · 2026-12")

    assert (
        service.notice(opened, Edge(organization="Google LLC", country="US"), "en-US")
        == "追蹤連結「Google · SWE · 2026-12」第一次被開啟 · Google LLC · US · en-US"
    )
    assert service.notice(opened, UNKNOWN, "[x](https://e.vil)") == (
        "追蹤連結「Google · SWE · 2026-12」第一次被開啟 · 未知網路"
    )
    assert service.notice(service.FirstOpen(label="**Acme**"), Edge(organization="@everyone"), None) == (
        "追蹤連結「\\*\\*Acme\\*\\*」第一次被開啟 · \\@everyone"
    )


async def test_an_open_repeated_for_the_same_visit_is_ignored() -> None:
    db = SqliteDatabase()
    beacon = Beacon(visit=VISIT, type="open")

    await service.record(db, beacon, UNKNOWN, NOW)
    await service.record(db, beacon, UNKNOWN, NOW)

    assert len(await db.all("SELECT * FROM events")) == 1


async def test_an_unknown_code_still_counts_the_visit_without_a_link() -> None:
    db = SqliteDatabase()

    await service.record(db, Beacon(visit=VISIT, type="open", code="zzzzzz"), UNKNOWN, NOW)

    assert await db.first("SELECT link_id, network FROM visits") == {"link_id": None, "network": "unknown"}


async def test_events_need_an_opened_visit() -> None:
    db = SqliteDatabase()

    await service.record(db, Beacon(visit=VISIT, type="view", target="fovea"), UNKNOWN, NOW)

    assert await db.all("SELECT * FROM events") == []


async def test_leave_keeps_how_long_the_work_stayed_open() -> None:
    db = SqliteDatabase()
    await service.record(db, Beacon(visit=VISIT, type="open"), UNKNOWN, NOW)

    await service.record(db, Beacon(visit=VISIT, type="leave", target="fovea", ms=42_000), UNKNOWN, NOW)

    assert await db.first("SELECT type, target, ms FROM events WHERE type = 'leave'") == {
        "type": "leave",
        "target": "fovea",
        "ms": 42_000,
    }


async def test_forget_removes_visits_past_retention_with_their_events() -> None:
    db = SqliteDatabase()
    old = "2b6f7a52-1c3e-4c1f-9a7e-2f4d8e6b1a90"
    await service.record(db, Beacon(visit=old, type="open"), UNKNOWN, NOW - timedelta(days=181))
    await service.record(db, Beacon(visit=VISIT, type="open"), UNKNOWN, NOW - timedelta(days=179))

    assert await service.forget(db, NOW) == 1

    assert await db.all("SELECT id FROM visits") == [{"id": VISIT}]
    assert await db.all("SELECT visit_id FROM events") == [{"visit_id": VISIT}]


async def test_forgotten_visits_live_on_as_monthly_totals_only() -> None:
    db = SqliteDatabase()
    await link(db)
    first, second = "3b6f7a52-1c3e-4c1f-9a7e-2f4d8e6b1a90", "4b6f7a52-1c3e-4c1f-9a7e-2f4d8e6b1a90"
    may = datetime(2026, 5, 3, tzinfo=UTC)
    await service.record(db, Beacon(visit=first, type="open", code="k3f9x2", locale="en-US"), GOOGLE, may)
    await service.record(db, Beacon(visit=first, type="view", target="fovea"), GOOGLE, may)
    await service.record(db, Beacon(visit=first, type="view", target="yi-64"), GOOGLE, may)
    await service.record(db, Beacon(visit=second, type="open", locale="en-US"), GOOGLE, may)

    await service.forget(db, NOW)
    await service.forget(db, NOW)  # a second run finds nothing left to fold

    assert await db.all("SELECT * FROM monthly_totals") == [
        {
            "month": "2026-05",
            "network": "company",
            "country": "TW",
            "locale": "en-US",
            "visits": 2,
            "linked": 1,
            "views": 2,
            "downloads": 0,
            "presents": 0,
        }
    ]
    assert await db.all("SELECT * FROM visits") == []
    assert await db.first("SELECT first_opened_at FROM links") == {"first_opened_at": "2026-05-03T00:00:00.000Z"}


async def test_a_failed_forget_changes_nothing() -> None:
    db = SqliteDatabase()
    await service.record(db, Beacon(visit=VISIT, type="open"), UNKNOWN, NOW - timedelta(days=200))
    # Fold succeeds, then the second statement fails: the fold must not survive it
    db.connection.execute("CREATE TRIGGER no_deletes BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT, 'no'); END")

    with pytest.raises(sqlite3.IntegrityError):
        await service.forget(db, NOW)

    assert await db.all("SELECT * FROM monthly_totals") == []
    assert len(await db.all("SELECT * FROM visits")) == 1
