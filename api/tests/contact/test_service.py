from datetime import UTC, datetime, timedelta

import pytest

from meiou.features.contact import service
from meiou.features.contact.schemas import Message
from tests.fakes import SqliteDatabase

NOW = datetime(2026, 12, 3, 9, 30, tzinfo=UTC)
MESSAGE = Message.model_validate({"name": "Ada", "email": "ada@example.com", "message": "Hello", "token": "t"})

pytestmark = pytest.mark.anyio
"""The service is async; anyio, installed with FastAPI, runs these tests"""


async def test_a_message_is_dated_by_the_server() -> None:
    db = SqliteDatabase()

    await service.store(db, MESSAGE, NOW)

    assert await db.all("SELECT received_at, company FROM messages") == [
        {"received_at": "2026-12-03T09:30:00.000Z", "company": None}
    ]


async def test_each_message_gets_the_next_number() -> None:
    db = SqliteDatabase()

    assert [await service.store(db, MESSAGE, NOW) for _ in range(3)] == [1, 2, 3]


def test_a_notice_says_which_message_and_in_what_language_but_not_what_it_says() -> None:
    assert service.notice(12, "ja") == "新的聯絡訊息 #12 · ja"
    assert service.notice(12, None) == "新的聯絡訊息 #12"
    assert service.notice(12, "**bold**") == "新的聯絡訊息 #12"


async def test_messages_past_the_retention_period_are_deleted() -> None:
    db = SqliteDatabase()
    await service.store(db, MESSAGE, NOW - service.RETENTION - timedelta(seconds=1))
    await service.store(db, MESSAGE, NOW - service.RETENTION + timedelta(days=1))

    assert await service.forget(db, NOW) == 1
    assert await db.all("SELECT received_at FROM messages") == [{"received_at": "2025-12-04T09:30:00.000Z"}]
