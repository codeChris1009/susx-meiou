"""Recording beacons, announcing a link's first open, and forgetting visits after the retention period"""

from dataclasses import dataclass
from datetime import datetime, timedelta

from meiou.features.tracking.network import classify
from meiou.features.tracking.schemas import Beacon
from meiou.kernel.edge import Edge
from meiou.kernel.notify import country, language, plain
from meiou.kernel.storage import Database, stamp

RETENTION = timedelta(days=180)
"""How long a visit and its events are kept (docs/cv-site-design.md §14)"""


@dataclass(frozen=True, slots=True)
class FirstOpen:
    """A tracking link opened for the first time"""

    label: str
    """What Alan called the link when he made it, e.g. the company and the role"""


async def record(db: Database, beacon: Beacon, edge: Edge, now: datetime) -> FirstOpen | None:
    """Store one beacon. An `open` starts the visit; any other event for a visit never opened is dropped, as is an
    `open` repeated for a visit already started. The server's clock dates everything; the page's is not trusted.
    Returns the link this beacon opened for the first time, if it did"""
    at = stamp(now)
    opened = None
    if beacon.type == "open":
        link = await db.first("SELECT id, label FROM links WHERE code = ?", beacon.code) if beacon.code else None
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
            return None
        if link is not None:
            first = await db.run(
                "UPDATE links SET first_opened_at = ? WHERE id = ? AND first_opened_at IS NULL", at, link_id
            )
            opened = FirstOpen(label=str(link["label"])) if first else None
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
    return opened


def notice(opened: FirstOpen, edge: Edge, locale: str | None) -> str:
    """The Discord notice for a link's first open: its label, and the network's organization and country, as the
    privacy notice says; the language when the page sent a real tag"""
    where = plain(edge.organization) if edge.organization else "未知網路"
    parts = (f"追蹤連結「{plain(opened.label)}」第一次被開啟", where, country(edge.country), language(locale))
    return " · ".join(part for part in parts if part)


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
