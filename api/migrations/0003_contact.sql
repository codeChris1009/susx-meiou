-- Messages sent through the site's contact form (docs/cv-site-design.md §7, §14). What the sender typed, the page's
-- language and when it arrived; no IP address, network or visit is stored with it. The daily retention job deletes a
-- message 365 days after it arrived.
CREATE TABLE messages (
  id INTEGER PRIMARY KEY,
  received_at TEXT NOT NULL,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  email TEXT NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
  company TEXT CHECK (company IS NULL OR length(company) BETWEEN 1 AND 100),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 5000),
  locale TEXT
);

CREATE INDEX messages_by_received ON messages (received_at);
