-- Monthly totals, kept for good: what the daily retention job folds a visit into before it deletes the visit
-- (docs/cv-site-design.md §14). No organisation, link or moment survives here, so a row cannot be traced back to a
-- visit; unknown country or locale is '' rather than NULL so each combination has exactly one row.
CREATE TABLE monthly_totals (
  month TEXT NOT NULL CHECK (length(month) = 7),
  network TEXT NOT NULL CHECK (network IN ('company', 'consumer', 'unknown')),
  country TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL DEFAULT '',
  visits INTEGER NOT NULL DEFAULT 0,
  linked INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  downloads INTEGER NOT NULL DEFAULT 0,
  presents INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (month, network, country, locale)
);
