-- Tracking links and what their visitors do (docs/cv-site-design.md §14).
-- No IP address, cookie or device identifier is ever stored: a visit is a random id the page holds in memory, and
-- the network a visit came from is kept only as its organisation's name, read from Cloudflare at the edge.

-- One link per application sent out; the code is what the URL carries (?r=<code>), the label only Alan sees
CREATE TABLE links (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE CHECK (length(code) BETWEEN 6 AND 12),
  label TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  first_opened_at TEXT
);

-- One page load; link_id is null for visitors who came without a code
CREATE TABLE visits (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  link_id INTEGER REFERENCES links (id) ON DELETE SET NULL,
  started_at TEXT NOT NULL,
  organization TEXT,
  network TEXT NOT NULL CHECK (network IN ('company', 'consumer', 'unknown')),
  country TEXT,
  locale TEXT
);

-- What happened during a visit
CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  visit_id TEXT NOT NULL REFERENCES visits (id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('open', 'view', 'leave', 'download', 'present')),
  target TEXT,
  ms INTEGER CHECK (ms IS NULL OR ms >= 0)
);

CREATE INDEX visits_by_link ON visits (link_id, started_at);
CREATE INDEX visits_by_start ON visits (started_at);
CREATE INDEX events_by_visit ON events (visit_id, at);
