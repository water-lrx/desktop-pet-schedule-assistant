export type Quadrant = "Q1" | "Q2" | "Q3" | "Q4";

export type TaskStatus = "todo" | "doing" | "done" | "archived";

/**
 * Recurrence rule for repeating tasks （每周组会、每天背单词…).
 * Completing a recurring task rolls its date to the next occurrence
 * instead of finishing it. byWeekday: 0=Sunday..6=Saturday (weekly),
 * byMonthDay: 1-31 (monthly).
 */
export interface RecurrenceRule {
  freq: "daily" | "weekdays" | "weekly" | "monthly";
  byWeekday?: number;
  byMonthDay?: number;
}

export interface Task {
  id: string;
  title: string;
  /** ISO string. Event start time, if the task is a fixed-time event. */
  startAt?: string;
  /** ISO string. Deadline, if the task is deadline-driven. */
  deadlineAt?: string;
  /** Set when this task repeats; the date fields always hold the NEXT occurrence. */
  recurrence?: RecurrenceRule;
  estimatedMinutes?: number;
  location?: string;
  notes?: string;
  /** User / agent signals that feed the importance score. */
  hasCommitment: boolean; // promised to someone / fixed appointment
  hasDeliverable: boolean; // must hand something in
  goalRelated: boolean; // tied to a long-term goal the user set
  replaceable: boolean; // someone else / automation could do it
  quadrant: Quadrant;
  urgencyScore: number;
  importanceScore: number;
  status: TaskStatus;
  source: "text" | "image" | "ics" | "manual" | "clipboard";
  confidence: number; // 0-1, parse confidence from the agent pipeline
  createdAt: string;
  updatedAt: string;
}

export const QUADRANT_META: Record<
  Quadrant,
  { name: string; action: string; color: string }
> = {
  Q1: { name: "重要 · 紧急", action: "立刻做", color: "#e5484d" },
  Q2: { name: "重要 · 不紧急", action: "计划做", color: "#3e9b4f" },
  Q3: { name: "不重要 · 紧急", action: "快速处理", color: "#e8930c" },
  Q4: { name: "不重要 · 不紧急", action: "先放着", color: "#8b8d98" },
};

export interface ModelSettings {
  /** OpenAI-compatible base URL, e.g. http://localhost:11434/v1 (Ollama) */
  baseUrl: string;
  apiKey: string;
  chatModel: string;
  visionModel: string;
}

export const DEFAULT_MODEL_SETTINGS: ModelSettings = {
  baseUrl: "http://localhost:11434/v1",
  apiKey: "",
  chatModel: "",
  visionModel: "",
};
