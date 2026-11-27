-- Failed admin logins, for a simple global rate limit. No IPs or other identifiers.
CREATE TABLE admin_login_failures (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
