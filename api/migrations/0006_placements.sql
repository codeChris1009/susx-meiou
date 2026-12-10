-- Which section of the front page each project sits in (docs/cv-site-design.md §10): Alan sets it in the admin mode
-- and the site reads it on every load, so a change needs no deploy. A repository with no row keeps the section the
-- site was built with (src/features/projects/curation.ts): this holds only the choices made since
CREATE TABLE placements (
  repo TEXT PRIMARY KEY CHECK (length(repo) BETWEEN 1 AND 100),
  section TEXT NOT NULL CHECK (section IN ('work', 'practice')),
  saved_at TEXT NOT NULL
);
