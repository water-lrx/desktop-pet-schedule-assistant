import type { RecurrenceRule } from "../types/task";

const WEEKDAY_CN = ["日", "一", "二", "三", "四", "五", "六"];

/** Advance a date by one recurrence step, keeping the time of day. */
export function nextOccurrenceAfter(rule: RecurrenceRule, from: Date): Date {
  const d = new Date(from);
  switch (rule.freq) {
    case "daily":
      d.setDate(d.getDate() + 1);
      return d;
    case "weekdays":
      do {
        d.setDate(d.getDate() + 1);
      } while (d.getDay() === 0 || d.getDay() === 6);
      return d;
    case "weekly":
      d.setDate(d.getDate() + 7);
      return d;
    case "monthly": {
      const day = rule.byMonthDay ?? from.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + 1);
      const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, lastDay));
      return d;
    }
  }
}

/**
 * Given a first-guess date (right time of day; right weekday/day for
 * weekly/monthly), roll it forward until it is in the future.
 */
export function firstOccurrence(rule: RecurrenceRule, base: Date, now = new Date()): Date {
  let d = new Date(base);
  if (rule.freq === "weekly" && rule.byWeekday !== undefined) {
    d.setDate(d.getDate() + ((rule.byWeekday - d.getDay() + 7) % 7));
  }
  if (rule.freq === "monthly" && rule.byMonthDay !== undefined) {
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(rule.byMonthDay, lastDay));
  }
  if (rule.freq === "weekdays") {
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  }
  let guard = 0;
  while (d <= now && guard++ < 400) d = nextOccurrenceAfter(rule, d);
  return d;
}

export function describeRecurrence(rule: RecurrenceRule): string {
  switch (rule.freq) {
    case "daily":
      return "每天";
    case "weekdays":
      return "工作日";
    case "weekly":
      return rule.byWeekday !== undefined ? `每周${WEEKDAY_CN[rule.byWeekday]}` : "每周";
    case "monthly":
      return rule.byMonthDay !== undefined ? `每月${rule.byMonthDay}号` : "每月";
  }
}

/** Rule a UI select should create for a task whose date is `when`. */
export function ruleFor(freq: RecurrenceRule["freq"], when?: string): RecurrenceRule {
  const d = when ? new Date(when) : new Date();
  if (freq === "weekly") return { freq, byWeekday: d.getDay() };
  if (freq === "monthly") return { freq, byMonthDay: d.getDate() };
  return { freq };
}
