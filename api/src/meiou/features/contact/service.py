"""Storing contact messages, announcing them, and deleting them after the retention period"""

from datetime import datetime, timedelta

from meiou.features.contact.schemas import Message
from meiou.kernel.notify import language
from meiou.kernel.storage import Database, stamp

RETENTION = timedelta(days=365)
"""How long a message is kept (docs/cv-site-design.md §14); src/features/privacy/notice.ts states it"""


async def store(db: Database, message: Message, now: datetime) -> int:
    """Keep one message, dated by the server's clock; returns its number"""
    row = await db.first(
        "INSERT INTO messages (received_at, name, email, company, body, locale) VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
        stamp(now),
        message.name,
        message.email,
        message.company,
        message.message,
        message.locale,
    )
    if row is None:
        raise RuntimeError("the database stored a message without returning its id")
    return int(row["id"])


def notice(number: int, locale: str | None) -> str:
    """The Discord notice for a new message: its number and the page's language, never who wrote it or what it
    says, which stay in D1 (the privacy notice promises it)"""
    return " · ".join(part for part in (f"新的聯絡訊息 #{number}", language(locale)) if part)


async def forget(db: Database, now: datetime) -> int:
    """Delete messages older than the retention period; returns how many went"""
    return await db.run("DELETE FROM messages WHERE received_at < ?", stamp(now - RETENTION))
