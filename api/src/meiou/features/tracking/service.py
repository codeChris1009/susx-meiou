"""Recording beacons, and forgetting them after the retention period"""

from datetime import UTC, datetime, timedelta

from meiou.features.tracking.network import classify
from meiou.features.tracking.schemas import Beacon
from meiou.kernel.edge import Edge
from meiou.kernel.storage import Database

RETENTION = timedelta(days=180)
"""How long a visit and its events are kept (docs/cv-site-design.md §14)"""


def stamp(moment: datetime) -> str:
    """The one timestamp format in D1: UTC, millisecond ISO 8601, sorting as text"""
    return moment.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.") + f"{moment.microsecond // 1000:03d}Z"


async def record(db: Database, beacon: Beacon, edge: Edge, now: datetime) -> None:
    """Store one beacon. An `open` starts the visit; any other event for a visit never opened is dropped, as is an
    `open` repeated for a visit already started. The server's clock dates everything; the page's is not trusted"""
    at = stamp(now)
    if beacon.type == "open":
        link = await db.first("SELECT id FROM links WHERE code = ?", beacon.code) if beacon.code else None
        link_id = link["id"] if link else None
        started = await db.run(
            "INSERT OR IGNORE INTO visits (id, link_id, started_at, organization, network, country, locale)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            beacon.visit,
            link_id,
            at,
            edge.organization,
            classify(edge.organization),
            edge.country,
            beacon.locale,
        )
        if not started:
            return
        if link_id is not None:
            await db.run("UPDATE links SET first_opened_at = ? WHERE id = ? AND first_opened_at IS NULL", at, link_id)
    await db.run(
        "INSERT INTO events (visit_id, at, type, target, ms)"
        " SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM visits WHERE id = ?)",
        beacon.visit,
        at,
        beacon.type,
        beacon.target,
        beacon.ms,
        beacon.visit,
    )


FOLD = """
INSERT INTO monthly_totals (month, network, country, locale, visits, linked, views, downloads, presents)
SELECT substr(v.started_at, 1, 7), v.network, coalesce(v.country, ''), coalesce(v.locale, ''),
       count(*), count(v.link_id),
       coalesce(sum((SELECT count(*) FROM events e WHERE e.visit_id = v.id AND e.type = 'view')), 0),
       coalesce(sum((SELECT count(*) FROM events e WHERE e.visit_id = v.id AND e.type = 'download')), 0),
       coalesce(sum((SELECT count(*) FROM events e WHERE e.visit_id = v.id AND e.type = 'present')), 0)
FROM visits v WHERE v.started_at < ?
GROUP BY 1, 2, 3, 4
ON CONFLICT (month, network, country, locale) DO UPDATE SET
  visits = visits + excluded.visits, linked = linked + excluded.linked, views = views + excluded.views,
  downloads = downloads + excluded.downloads, presents = presents + excluded.presents
"""
"""Adds the visits about to be forgotten to their month's totals"""


async def forget(db: Database, now: datetime) -> int:
    """Fold visits older than the retention period into the monthly totals, then delete them and their events, as
    one transaction: a run that fails part-way changes nothing, so the next day's run cannot count a visit twice.
    Returns how many visits went"""
    cutoff = stamp(now - RETENTION)
    _, _, forgotten = await db.batch(
        [
            (FOLD, (cutoff,)),
            ("DELETE FROM events WHERE visit_id IN (SELECT id FROM visits WHERE started_at < ?)", (cutoff,)),
            ("DELETE FROM visits WHERE started_at < ?", (cutoff,)),
        ]
    )
    return forgotten
