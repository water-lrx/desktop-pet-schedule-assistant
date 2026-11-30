-- M2 SQLite schema (to be created by src-tauri/src/db.rs via rusqlite).
-- The frontend Task type (src/types/task.ts) mirrors `tasks` 1:1.

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  start_at TEXT,
  deadline_at TEXT,
  estimated_minutes INTEGER,
  location TEXT,
  notes TEXT,
  has_commitment INTEGER NOT NULL DEFAULT 0,
  has_deliverable INTEGER NOT NULL DEFAULT 0,
  goal_related INTEGER NOT NULL DEFAULT 0,
  replaceable INTEGER NOT NULL DEFAULT 0,
  quadrant TEXT NOT NULL CHECK (quadrant IN ('Q1','Q2','Q3','Q4')),
  urgency_score INTEGER NOT NULL,
  importance_score INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','doing','done','archived')),
  source TEXT NOT NULL DEFAULT 'manual',
  confidence REAL NOT NULL DEFAULT 1.0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  remind_at TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('gentle','normal','strong')),
  fired_at TEXT,
  snoozed_to TEXT
);
CREATE INDEX IF NOT EXISTS idx_reminders_pending ON reminders(remind_at) WHERE fired_at IS NULL;

-- Drag corrections, counted toward local preference learning (spec: 3x same kind -> rule).
CREATE TABLE IF NOT EXISTS quadrant_corrections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id TEXT NOT NULL,
  from_quadrant TEXT NOT NULL,
  to_quadrant TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL -- JSON; API keys must move to the OS keychain before release, not stay here.
);
