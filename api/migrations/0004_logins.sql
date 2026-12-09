-- Admin sign-ins (docs/cv-site-design.md §7): one row per Access token, written the first time meiou-admin sees it,
-- whatever path it arrives on. The insert's RETURNING tells the Worker it is the first time, so each sign-in sends one
-- Discord notice; the rows are the admin's audit trail. The token itself is never stored, only its SHA-256, which
-- cannot be turned back into a token; the network and country are where Cloudflare's edge placed the request
CREATE TABLE logins (
  token TEXT PRIMARY KEY CHECK (length(token) = 64),
  at TEXT NOT NULL,
  organization TEXT,
  country TEXT
);
