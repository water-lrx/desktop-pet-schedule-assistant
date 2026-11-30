//! SQLite persistence (rusqlite, bundled SQLite — no system dependency).
//!
//! The frontend owns the Task shape; Rust stores it in the `tasks` table
//! from schema.sql. Writes go through `db_replace_all` (transactional
//! delete + insert) — at personal-schedule scale (hundreds of rows) this
//! is simpler and safer than diffing, and every write is atomic.
//! The database file lives in the app data dir as `pet.db`.

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::State;

pub struct DbState(pub Mutex<Connection>);

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TaskRecord {
    pub id: String,
    pub title: String,
    pub start_at: Option<String>,
    pub deadline_at: Option<String>,
    pub estimated_minutes: Option<i64>,
    pub location: Option<String>,
    pub notes: Option<String>,
    pub has_commitment: bool,
    pub has_deliverable: bool,
    pub goal_related: bool,
    pub replaceable: bool,
    pub quadrant: String,
    pub urgency_score: i64,
    pub importance_score: i64,
    pub status: String,
    pub source: String,
    pub confidence: f64,
    /// Recurrence rule as a JSON string, or null for one-off tasks.
    pub recurrence: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  start_at TEXT, deadline_at TEXT, estimated_minutes INTEGER,
  location TEXT, notes TEXT,
  has_commitment INTEGER NOT NULL DEFAULT 0,
  has_deliverable INTEGER NOT NULL DEFAULT 0,
  goal_related INTEGER NOT NULL DEFAULT 0,
  replaceable INTEGER NOT NULL DEFAULT 0,
  quadrant TEXT NOT NULL,
  urgency_score INTEGER NOT NULL,
  importance_score INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo',
  source TEXT NOT NULL DEFAULT 'manual',
  confidence REAL NOT NULL DEFAULT 1.0,
  recurrence TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);";

pub fn init(app_data_dir: std::path::PathBuf) -> Result<DbState, Box<dyn std::error::Error>> {
    std::fs::create_dir_all(&app_data_dir)?;
    let conn = Connection::open(app_data_dir.join("pet.db"))?;
    conn.execute_batch(SCHEMA)?;
    // v6 databases predate the recurrence column; add it if missing.
    let _ = conn.execute("ALTER TABLE tasks ADD COLUMN recurrence TEXT", []);
    Ok(DbState(Mutex::new(conn)))
}

#[tauri::command]
pub fn db_load_tasks(state: State<'_, DbState>) -> Result<Vec<TaskRecord>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT * FROM tasks ORDER BY created_at DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(TaskRecord {
                id: r.get("id")?,
                title: r.get("title")?,
                start_at: r.get("start_at")?,
                deadline_at: r.get("deadline_at")?,
                estimated_minutes: r.get("estimated_minutes")?,
                location: r.get("location")?,
                notes: r.get("notes")?,
                has_commitment: r.get::<_, i64>("has_commitment")? != 0,
                has_deliverable: r.get::<_, i64>("has_deliverable")? != 0,
                goal_related: r.get::<_, i64>("goal_related")? != 0,
                replaceable: r.get::<_, i64>("replaceable")? != 0,
                quadrant: r.get("quadrant")?,
                urgency_score: r.get("urgency_score")?,
                importance_score: r.get("importance_score")?,
                status: r.get("status")?,
                source: r.get("source")?,
                confidence: r.get("confidence")?,
                recurrence: r.get("recurrence")?,
                created_at: r.get("created_at")?,
                updated_at: r.get("updated_at")?,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

#[tauri::command]
pub fn db_replace_all(state: State<'_, DbState>, tasks: Vec<TaskRecord>) -> Result<(), String> {
    let mut conn = state.0.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM tasks", []).map_err(|e| e.to_string())?;
    {
        let mut stmt = tx
            .prepare(
                "INSERT INTO tasks (id, title, start_at, deadline_at, estimated_minutes,
                 location, notes, has_commitment, has_deliverable, goal_related, replaceable,
                 quadrant, urgency_score, importance_score, status, source, confidence,
                 recurrence, created_at, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20)",
            )
            .map_err(|e| e.to_string())?;
        for t in &tasks {
            stmt.execute(params![
                t.id, t.title, t.start_at, t.deadline_at, t.estimated_minutes,
                t.location, t.notes, t.has_commitment as i64, t.has_deliverable as i64,
                t.goal_related as i64, t.replaceable as i64, t.quadrant,
                t.urgency_score, t.importance_score, t.status, t.source, t.confidence,
                t.recurrence, t.created_at, t.updated_at
            ])
            .map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())
}
