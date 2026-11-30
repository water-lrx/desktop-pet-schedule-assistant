import type { Task } from "../types/task";

/**
 * Reminder schedule (pure function, unit-testable).
 * The Tauri backend runs the actual timer (src-tauri/src/reminder.rs, M3);
 * both sides must agree on these offsets.
 *
 * Event tasks (startAt):    -24h gentle, -1h normal, -10m strong, at time strong
 * Deadline tasks (deadline): -24h gentle, -3h normal, -30m strong, overdue +1h escalate
 */
export interface ReminderPoint {
  at: string; // ISO
  level: "gentle" | "normal" | "strong";
  label: string;
}

export function reminderPoints(task: Task): ReminderPoint[] {
  const points: ReminderPoint[] = [];
  const push = (base: string, offsetMin: number, level: ReminderPoint["level"], label: string) => {
    const at = new Date(new Date(base).getTime() - offsetMin * 60_000).toISOString();
    points.push({ at, level, label });
  };
  if (task.startAt) {
    push(task.startAt, 24 * 60, "gentle", "明天这个时候");
    push(task.startAt, 60, "normal", "还有 1 小时");
    push(task.startAt, 10, "strong", "还有 10 分钟");
    push(task.startAt, 0, "strong", "现在开始");
  } else if (task.deadlineAt) {
    push(task.deadlineAt, 24 * 60, "gentle", "明天截止");
    push(task.deadlineAt, 180, "normal", "还有 3 小时截止");
    push(task.deadlineAt, 30, "strong", "还有 30 分钟截止");
    push(task.deadlineAt, -60, "strong", "已逾期 1 小时");
  }
  return points.sort((a, b) => a.at.localeCompare(b.at));
}

/** Next reminder strictly after `now`, used by the pet bubble in M1 UI. */
export function nextReminder(task: Task, now = new Date()): ReminderPoint | undefined {
  return reminderPoints(task).find((p) => new Date(p.at) > now);
}
