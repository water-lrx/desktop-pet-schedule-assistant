import { classify } from "./eisenhower";
import { chatComplete, visionComplete } from "./modelProvider";
import { firstOccurrence } from "./recurrence";
import type { ModelSettings, RecurrenceRule, Task } from "../types/task";

/**
 * Agent pipeline: parse -> classify -> (M3: split / schedule / remind copy)
 *
 * Two parse paths share one output shape:
 *  1. Model path  — when a chat model is configured, ask it to extract
 *     tasks as JSON under the contract in EXTRACTION_SYSTEM_PROMPT.
 *  2. Offline path — regex + Chinese relative-time rules. No model, no
 *     network. Lower confidence, and the UI must show a confirm card.
 * Classification is NEVER delegated to the model: extracted facts go
 * through `classify()` in eisenhower.ts.
 */

export interface ExtractedTask {
  title: string;
  startAt?: string;
  deadlineAt?: string;
  location?: string;
  notes?: string;
  hasCommitment: boolean;
  hasDeliverable: boolean;
  goalRelated: boolean;
  replaceable: boolean;
  confidence: number;
  recurrence?: RecurrenceRule;
}

export const EXTRACTION_SYSTEM_PROMPT = `You extract schedule tasks from user text or OCR text.
Return ONLY a JSON object: {"tasks":[{...}]}.
Each task: title (string), startAt (ISO 8601 or null), deadlineAt (ISO 8601 or null),
location (string or null), notes (string or null),
hasCommitment (bool: fixed appointment or promised to someone),
hasDeliverable (bool: something must be handed in),
goalRelated (bool: tied to a long-term goal), replaceable (bool),
confidence (0-1),
recurrence (null, or {"freq":"daily"|"weekdays"|"weekly"|"monthly","byWeekday":0-6,"byMonthDay":1-31}
when the input says the task repeats, e.g. 每周三 / 每天 / 工作日 / 每月15号;
for recurring tasks startAt/deadlineAt should be the NEXT occurrence).
Resolve relative dates ("明天", "周五") against the current time given in the user message.
Do not invent times that are not implied by the input.`;

const WEEKDAY: Record<string, number> = {
  日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6,
};

function atTime(base: Date, hh?: string, mm?: string, pm?: boolean): Date {
  const d = new Date(base);
  let h = hh ? parseInt(hh, 10) : 9;
  if (pm && h < 12) h += 12;
  d.setHours(h, mm ? parseInt(mm, 10) : 0, 0, 0);
  return d;
}

/** Best-effort Chinese relative date/time extraction for the offline path. */
export function parseChineseTime(text: string, now = new Date()): Date | undefined {
  const day = new Date(now);
  let dayKnown = false;
  if (/后天/.test(text)) { day.setDate(day.getDate() + 2); dayKnown = true; }
  else if (/明天|明早|明晚/.test(text)) { day.setDate(day.getDate() + 1); dayKnown = true; }
  else if (/今天|今晚|今早/.test(text)) { dayKnown = true; }
  else {
    const w = text.match(/下?周([日天一二三四五六])/);
    if (w) {
      const target = WEEKDAY[w[1]];
      let delta = (target - now.getDay() + 7) % 7;
      if (delta === 0) delta = 7;
      if (w[0].startsWith("下")) delta += 0; // "下周X" with delta<7 already lands next week in most speech
      day.setDate(day.getDate() + delta);
      dayKnown = true;
    }
  }
  const t = text.match(/(上午|下午|晚上|早上|中午)?\s*(\d{1,2})(?:[:：点](\d{1,2})?)?/);
  if (!dayKnown && !t) return undefined;
  const pm = /下午|晚上/.test(text) || /今晚|明晚/.test(text);
  return atTime(day, t?.[2], t?.[3], pm);
}

/** Split a multi-task dump into clauses, one task per clause. */
export function splitClauses(text: string): string[] {
  const byPunct = text
    .split(/[，,；;。\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const base = byPunct.length > 1 ? byPunct : [text.trim()];
  return base
    .flatMap((s) => s.split(/并且|另外|同时还要|还要/))
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Offline recurrence detection: 每天 / 工作日 / 每周X / 每月N号. */
export function detectRecurrence(text: string): RecurrenceRule | undefined {
  if (/每天|每日/.test(text)) return { freq: "daily" };
  if (/工作日/.test(text)) return { freq: "weekdays" };
  const m = text.match(/每月\s*(\d{1,2})\s*[号日]/);
  if (m) return { freq: "monthly", byMonthDay: parseInt(m[1], 10) };
  if (/每月/.test(text)) return { freq: "monthly" };
  const w = text.match(/每周\s*([日天一二三四五六])?/);
  if (w) return { freq: "weekly", byWeekday: w[1] ? WEEKDAY[w[1]] : undefined };
  return undefined;
}

function cleanTitle(text: string): string {
  const title = text
    .replace(/每天|每日|工作日/g, "")
    .replace(/每月\s*\d{0,2}\s*[号日]?/g, "")
    .replace(/今天|明天|后天|今晚|明晚|今早|明早/g, "")
    .replace(/(每|下)?周[日天一二三四五六]/g, "")
    .replace(/(每|下)?星期[日天一二三四五六]/g, "")
    .replace(/每周/g, "")
    .replace(/(上午|下午|晚上|早上|中午)\s*\d{1,2}([:：点]\d{0,2})?/g, "")
    .replace(/\d{1,2}[:：]\d{1,2}/g, "")
    .replace(/^前/, "")
    .replace(/^(提醒我|记得|要|去)/, "")
    .trim();
  return title || text.trim();
}

function parseSingle(text: string): ExtractedTask {
  let when = parseChineseTime(text);
  const recurrence = detectRecurrence(text);
  const isDeadline = /前|截止|交|提交|完成/.test(text);
  // A date-only deadline ("周五前交…") means end of that day, not 09:00.
  if (when && isDeadline && !/\d{1,2}[:：点]/.test(text)) {
    when.setHours(23, 59, 0, 0);
  }
  if (recurrence) {
    // Re-anchor on today with the parsed time of day, then let
    // firstOccurrence align the weekday / month-day and roll past
    // occurrences forward （每天早上8点 said at 19:00 means tomorrow).
    const base = new Date();
    if (when) base.setHours(when.getHours(), when.getMinutes(), 0, 0);
    else base.setHours(9, 0, 0, 0);
    if (recurrence.freq === "monthly" && recurrence.byMonthDay === undefined) {
      recurrence.byMonthDay = base.getDate();
    }
    when = firstOccurrence(recurrence, base);
  }
  return {
    title: cleanTitle(text),
    startAt: when && !isDeadline ? when.toISOString() : undefined,
    deadlineAt: when && isDeadline ? when.toISOString() : undefined,
    hasCommitment: /会|约|面试|课|答辩|见/.test(text),
    hasDeliverable: isDeadline,
    goalRelated: false,
    replaceable: false,
    confidence: when ? 0.6 : 0.35,
    recurrence,
  };
}

export function parseOffline(text: string): ExtractedTask[] {
  return splitClauses(text).map(parseSingle);
}

export async function extractTasks(
  text: string,
  settings: ModelSettings,
): Promise<ExtractedTask[]> {
  if (settings.chatModel) {
    try {
      const raw = await chatComplete(
        settings,
        [
          { role: "system", content: EXTRACTION_SYSTEM_PROMPT },
          { role: "user", content: `Current time: ${new Date().toISOString()}\nInput:\n${text}` },
        ],
        { json: true },
      );
      const parsed = JSON.parse(raw) as { tasks: ExtractedTask[] };
      if (Array.isArray(parsed.tasks) && parsed.tasks.length) return parsed.tasks;
    } catch {
      // fall through to the offline path — the pet must work with no model
    }
  }
  return parseOffline(text);
}

/** Parse an .ics calendar file into tasks (dropped-file pipeline). */
export function parseIcs(text: string): ExtractedTask[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const events = unfolded.split("BEGIN:VEVENT").slice(1);
  const out: ExtractedTask[] = [];
  for (const ev of events) {
    const get = (key: string) => {
      const m = ev.match(new RegExp(`^${key}(?:;[^:\\n]*)?:(.*)$`, "m"));
      return m ? m[1].trim().replace(/\\,/g, ",") : undefined;
    };
    const title = get("SUMMARY");
    if (!title) continue;
    const rawStart = get("DTSTART");
    let start: Date | undefined;
    if (rawStart) {
      const m = rawStart.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/);
      if (m) {
        const [, y, mo, d, hh, mm, ss, z] = m;
        start = z
          ? new Date(Date.UTC(+y, +mo - 1, +d, +(hh ?? 9), +(mm ?? 0), +(ss ?? 0)))
          : new Date(+y, +mo - 1, +d, +(hh ?? 9), +(mm ?? 0), +(ss ?? 0));
      }
    }
    out.push({
      title,
      startAt: start?.toISOString(),
      location: get("LOCATION"),
      hasCommitment: true,
      hasDeliverable: false,
      goalRelated: false,
      replaceable: false,
      confidence: 0.95,
    });
  }
  return out;
}

/**
 * Recognize a dropped image (schedule screenshot, timetable, photo of
 * notes) with the configured vision model. Throws with a user-readable
 * reason when no vision model is configured or the call fails — the UI
 * turns that into the pet's feedback bubble, never a silent drop.
 */
export async function extractFromImage(
  settings: ModelSettings,
  dataUrl: string,
): Promise<ExtractedTask[]> {
  if (!settings.visionModel && !settings.chatModel) {
    throw new Error("还没配置视觉模型，去设置里填一个（如 Ollama 的 qwen2.5vl）");
  }
  const raw = await visionComplete(
    settings,
    dataUrl,
    `${EXTRACTION_SYSTEM_PROMPT}\nCurrent time: ${new Date().toISOString()}\nThe user message is an image of a schedule, timetable or notes. Extract every task you can read in it.`,
  );
  const jsonText = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
  const parsed = JSON.parse(jsonText) as { tasks: ExtractedTask[] };
  if (!Array.isArray(parsed.tasks)) throw new Error("视觉模型没有返回可用的结果");
  return parsed.tasks;
}

export function toTask(e: ExtractedTask, source: Task["source"]): Task {
  const now = new Date().toISOString();
  const c = classify(e);
  return {
    id: crypto.randomUUID(),
    title: e.title,
    startAt: e.startAt,
    deadlineAt: e.deadlineAt,
    recurrence: e.recurrence,
    location: e.location,
    notes: e.notes,
    hasCommitment: e.hasCommitment,
    hasDeliverable: e.hasDeliverable,
    goalRelated: e.goalRelated,
    replaceable: e.replaceable,
    status: "todo",
    source,
    confidence: e.confidence,
    createdAt: now,
    updatedAt: now,
    ...c,
  };
}
