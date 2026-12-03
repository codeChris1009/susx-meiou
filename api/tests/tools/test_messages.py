from datetime import UTC, datetime

from tools.messages import recent, render

from tests.tools.test_links import LocalQuery

NOW = datetime(2026, 12, 3, 9, 0, tzinfo=UTC)


def test_recent_messages_come_newest_first_with_their_sender() -> None:
    query = LocalQuery()
    for received, name in (("2026-10-01T00:00:00.000Z", "Old"), ("2026-12-01T00:00:00.000Z", "Ada")):
        query(
            "INSERT INTO messages (received_at, name, email, body) VALUES (?, ?, 'ada@example.com', ?)",
            received,
            name,
            "Hello\nA role in Taipei",
        )

    rows = recent(query, 30, NOW)

    assert [row["name"] for row in rows] == ["Ada"]
    assert render(rows) == ("2026-12-01T00:00:00.000Z · Ada · ada@example.com\n    Hello\n    A role in Taipei")
    assert render([]) == "(none)"
