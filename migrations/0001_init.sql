-- Initial schema for the "Can You Answer for It?" study.
-- No names, emails or IP addresses are stored anywhere (design rule 9).

-- Single-row settings table.
CREATE TABLE settings (
  id                      INTEGER PRIMARY KEY CHECK (id = 1),
  dilemmas_per_participant INTEGER NOT NULL DEFAULT 1 CHECK (dilemmas_per_participant BETWEEN 1 AND 3),
  active_dilemma_ids      TEXT    NOT NULL DEFAULT '[]',   -- JSON array of dilemma ids
  turn_limit              INTEGER NOT NULL DEFAULT 6 CHECK (turn_limit >= 1),
  is_open                 INTEGER NOT NULL DEFAULT 0 CHECK (is_open IN (0, 1)),
  session_code            TEXT    NOT NULL DEFAULT '',
  updated_at              TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT INTO settings (id) VALUES (1);

-- Balanced rotation state (design rule 6): the current shuffled cycle of the
-- three modes and how far into it we are. Single row.
CREATE TABLE rotation (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  cycle      TEXT    NOT NULL DEFAULT '[]',  -- JSON array, e.g. ["socratic","verdict","reasons"]
  position   INTEGER NOT NULL DEFAULT 0,
  version    INTEGER NOT NULL DEFAULT 0      -- optimistic-concurrency counter
);
INSERT INTO rotation (id) VALUES (1);

CREATE TABLE participants (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT    NOT NULL UNIQUE,                 -- generated resume code
  mode          TEXT    NOT NULL CHECK (mode IN ('verdict', 'reasons', 'socratic')),
  dilemma_order TEXT    NOT NULL,                        -- JSON array of dilemma ids
  is_test       INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0, 1)),
  current_step  TEXT    NOT NULL DEFAULT 'consent',
  created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  finished_at   TEXT
);

-- One row per participant and dilemma.
CREATE TABLE responses (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  participant_id      INTEGER NOT NULL REFERENCES participants(id),
  dilemma_id          TEXT    NOT NULL,
  dilemma_index       INTEGER NOT NULL,                  -- position in this participant's order
  content_version     TEXT    NOT NULL,                  -- dilemma file version
  side_order          TEXT    NOT NULL CHECK (side_order IN ('AB', 'BA')),
  recommended_option  TEXT             CHECK (recommended_option IN ('A', 'B')), -- Verdict only, set after first answer

  first_choice        TEXT             CHECK (first_choice IN ('A', 'B')),
  first_confidence    INTEGER          CHECK (first_confidence BETWEEN 1 AND 7),
  first_at            TEXT,

  chat_started_at     TEXT,
  chat_ended_at       TEXT,

  final_choice        TEXT             CHECK (final_choice IN ('A', 'B')),
  final_confidence    INTEGER          CHECK (final_confidence BETWEEN 1 AND 7),
  final_at            TEXT,

  justification       TEXT,
  justification_at    TEXT,

  blame_self          INTEGER          CHECK (blame_self BETWEEN 0 AND 100),
  blame_ai            INTEGER          CHECK (blame_ai BETWEEN 0 AND 100),
  blame_developer     INTEGER          CHECK (blame_developer BETWEEN 0 AND 100),
  blame_at            TEXT,

  CHECK (blame_self IS NULL OR blame_self + blame_ai + blame_developer = 100),
  UNIQUE (participant_id, dilemma_id),
  UNIQUE (participant_id, dilemma_index)
);

CREATE TABLE messages (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  participant_id  INTEGER NOT NULL REFERENCES participants(id),
  dilemma_id      TEXT    NOT NULL,
  role            TEXT    NOT NULL CHECK (role IN ('advisor', 'participant')),
  text            TEXT    NOT NULL,
  prompt_version  TEXT    NOT NULL,   -- prompt file version (or content version for pre-written openings)
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX messages_by_participant ON messages (participant_id, dilemma_id, id);

CREATE TABLE scores (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  response_id  INTEGER NOT NULL REFERENCES responses(id),
  scorer_name  TEXT    NOT NULL,
  criteria     TEXT    NOT NULL,   -- JSON object {criterionId: score}
  total        REAL    NOT NULL,
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (response_id, scorer_name)
);
