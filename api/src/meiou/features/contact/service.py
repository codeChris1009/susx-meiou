"""Storing contact messages, and deleting them after the retention period"""

from datetime import datetime, timedelta

from meiou.features.contact.schemas import Message
from meiou.kernel.storage import Database, stamp

RETENTION = timedelta(days=365)
"""How long a message is kept (docs/cv-site-design.md §14); src/features/privacy/notice.ts states it"""


async def store(db: Database, message: Message, now: datetime) -> None:
    """Keep one message, dated by the server's clock"""
    await db.run(
        "INSERT INTO messages (received_at, name, email, company, body, locale) VALUES (?, ?, ?, ?, ?, ?)",
        stamp(now),
        message.name,
        message.email,
        message.company,
        message.message,
        message.locale,
    )


async def forget(db: Database, now: datetime) -> int:
    """Delete messages older than the retention period; returns how many went"""
    return await db.run("DELETE FROM messages WHERE received_at < ?", stamp(now - RETENTION))
