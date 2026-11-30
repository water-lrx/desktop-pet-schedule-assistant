import type { Task } from "../types/task";

/**
 * Storage abstraction.
 *
 * M1 runs on localStorage so the frontend works in a plain browser
 * (`npm run dev`) before the Rust side is compiled.
 * M2 swaps the implementation behind this interface to SQLite via the
 * Tauri backend (schema in src-tauri/src/db.rs) — callers do not change.
 */

const KEY = "pet-tasks-v1";

export function loadTasks(): Task[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Task[]) : [];
  } catch {
    return [];
  }
}

export function saveTasks(tasks: Task[]) {
  localStorage.setItem(KEY, JSON.stringify(tasks));
}

/**
 * SQLite-backed load/save (Tauri only). Returns null in a browser or on
 * any failure, so callers fall back to localStorage — the app must never
 * lose tasks because the database hiccuped.
 */
/** DB rows carry recurrence as a JSON string; the app uses the object. */
interface TaskRow extends Omit<Task, "recurrence"> {
  recurrence?: string | null;
}

export async function loadTasksFromDb(): Promise<Task[] | null> {
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const rows = await invoke<TaskRow[]>("db_load_tasks");
    return rows.map((r) => ({
      ...r,
      recurrence: r.recurrence ? JSON.parse(r.recurrence) : undefined,
    }));
  } catch {
    return null;
  }
}

export async function saveTasksToDb(tasks: Task[]): Promise<boolean> {
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const rows: TaskRow[] = tasks.map((t) => ({
      ...t,
      recurrence: t.recurrence ? JSON.stringify(t.recurrence) : null,
    }));
    await invoke("db_replace_all", { tasks: rows });
    return true;
  } catch {
    return false;
  }
}

const SETTINGS_KEY = "pet-model-settings-v1";
export function loadSettings<T>(fallback: T): T {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}
export function saveSettings(value: unknown) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(value));
}

export interface ReminderSettings {
  quietEnabled: boolean;
  quietStart: string; // "23:00"
  quietEnd: string; // "08:00"
}
export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  quietEnabled: true,
  quietStart: "23:00",
  quietEnd: "08:00",
};
const REMINDER_KEY = "pet-reminder-settings-v1";
export function loadReminderSettings(): ReminderSettings {
  try {
    const raw = localStorage.getItem(REMINDER_KEY);
    return raw ? { ...DEFAULT_REMINDER_SETTINGS, ...JSON.parse(raw) } : DEFAULT_REMINDER_SETTINGS;
  } catch {
    return DEFAULT_REMINDER_SETTINGS;
  }
}
export function saveReminderSettings(v: ReminderSettings) {
  localStorage.setItem(REMINDER_KEY, JSON.stringify(v));
}

/** Fired reminder keys ("taskId@pointIso") and snoozes, kept across restarts. */
const FIRED_KEY = "pet-fired-reminders-v1";
export function loadFired(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FIRED_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
export function saveFired(s: Set<string>) {
  localStorage.setItem(FIRED_KEY, JSON.stringify([...s].slice(-500)));
}
const SNOOZE_KEY = "pet-snoozes-v1";
export function loadSnoozes(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SNOOZE_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}
export function saveSnoozes(v: Record<string, string>) {
  localStorage.setItem(SNOOZE_KEY, JSON.stringify(v));
}
