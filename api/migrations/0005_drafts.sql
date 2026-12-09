-- Drafts of the site's text (docs/cv-site-design.md §7): what Alan has changed in the admin mode and not yet published.
-- One row per message and language. `base` is the first 8 hex digits of the SHA-256 of the published text the draft
-- replaces, taken when the draft began, so publishing stops rather than overwrite a change made since. Git stays the
-- only source of what is published: the publish pipeline deletes a row once its text is committed. The length limits
-- repeat src/i18n/text.ts, which the admin Worker checks every draft against first
CREATE TABLE drafts (
  key TEXT NOT NULL,
  locale TEXT NOT NULL,
  text TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 4000),
  base TEXT NOT NULL CHECK (length(base) = 8),
  saved_at TEXT NOT NULL,
  PRIMARY KEY (key, locale)
);

-- Every save of a draft, the admin's audit trail: what was saved, when, and by which sign-in (the SHA-256 of its Access
-- token, as logins keeps it). `text` is null when the save put the published text back, which drops the draft
CREATE TABLE draft_saves (
  id INTEGER PRIMARY KEY,
  key TEXT NOT NULL,
  locale TEXT NOT NULL,
  text TEXT CHECK (text IS NULL OR length(text) BETWEEN 1 AND 4000),
  login TEXT NOT NULL REFERENCES logins (token),
  at TEXT NOT NULL
);
