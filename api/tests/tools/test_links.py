from tools.cloudflare import Row
from tools.links import ALPHABET, CODE_LENGTH, LIST, SHOW, SITE, lines, new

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
