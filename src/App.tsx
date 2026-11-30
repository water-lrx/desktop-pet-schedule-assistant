import { useEffect, useMemo, useRef, useState } from "react";
import Pet, { type PetMood } from "./components/Pet";
import MatrixPanel from "./components/MatrixPanel";
import QuickAdd from "./components/QuickAdd";
import SettingsPanel from "./components/SettingsPanel";
import ConfirmCard from "./components/ConfirmCard";
import ReminderAlert from "./components/ReminderAlert";
import { extractFromImage, extractTasks, parseIcs, toTask } from "./lib/agent";
import { classify } from "./lib/eisenhower";
import { fromBrowserFile, fromTauriPaths, type NormalizedDrop } from "./lib/files";
import { reminderPoints, type ReminderPoint } from "./lib/reminder";
import { describeRecurrence, nextOccurrenceAfter } from "./lib/recurrence";
import {
  loadFired, loadReminderSettings, loadSettings, loadSnoozes, loadTasks, loadTasksFromDb,
  saveFired, saveReminderSettings, saveSettings, saveSnoozes, saveTasks, saveTasksToDb,
  type ReminderSettings,
} from "./lib/storage";
import { DEFAULT_MODEL_SETTINGS, type ModelSettings, type Quadrant, type Task } from "./types/task";

type View = "pet" | "panel" | "settings";

export interface ActiveReminder {
  task: Task;
  point: ReminderPoint;
}

function inQuietHours(s: ReminderSettings, now = new Date()): boolean {
  if (!s.quietEnabled) return false;
  const mins = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = s.quietStart.split(":").map(Number);
  const [eh, em] = s.quietEnd.split(":").map(Number);
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  return start <= end ? mins >= start && mins < end : mins >= start || mins < end;
}

export default function App() {
  const [view, setView] = useState<View>("pet");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [settings, setSettings] = useState<ModelSettings>(() => loadSettings(DEFAULT_MODEL_SETTINGS));
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>(() => loadReminderSettings());
  const [bubble, setBubble] = useState<string>("");
  const [notice, setNotice] = useState<string>("");
  const [processing, setProcessing] = useState(false);
  /** Parsed but not yet saved: the user confirms/edits these first. */
  const [pending, setPending] = useState<Task[]>([]);
  const [activeReminder, setActiveReminder] = useState<ActiveReminder | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const celebrateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function celebrate() {
    setCelebrating(true);
    if (celebrateTimer.current) clearTimeout(celebrateTimer.current);
    celebrateTimer.current = setTimeout(() => setCelebrating(false), 2600);
  }
  const loadedRef = useRef(false);
  const firedRef = useRef<Set<string>>(loadFired());
  const snoozeRef = useRef<Record<string, string>>(loadSnoozes());

  // --- persistence: SQLite first, localStorage as cache/fallback --------
  useEffect(() => {
    (async () => {
      const local = loadTasks();
      const fromDb = await loadTasksFromDb();
      if (fromDb && fromDb.length > 0) {
        setTasks(fromDb);
      } else if (local.length > 0) {
        setTasks(local);
        void saveTasksToDb(local); // migrate browser-era tasks into SQLite
      }
      loadedRef.current = true;
    })();
  }, []);

  useEffect(() => {
    if (!loadedRef.current) return;
    saveTasks(tasks);
    void saveTasksToDb(tasks);
  }, [tasks]);

  // --- window size follows the view --------------------------------------
  useEffect(() => {
    (async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const { LogicalSize } = await import("@tauri-apps/api/dpi");
        const win = getCurrentWindow();
        await win.setResizable(view !== "pet");
        await win.setSize(view === "pet" ? new LogicalSize(240, 340) : new LogicalSize(920, 680));
      } catch { /* browser dev */ }
    })();
  }, [view]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setView("pet"); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const urgentCount = useMemo(
    () => tasks.filter((t) => t.quadrant === "Q1" && t.status === "todo").length,
    [tasks],
  );

  // Pet bubble: nearest upcoming task.
  useEffect(() => {
    const upcoming = tasks
      .filter((t) => t.status === "todo" && (t.startAt ?? t.deadlineAt))
      .sort((a, b) => String(a.startAt ?? a.deadlineAt).localeCompare(String(b.startAt ?? b.deadlineAt)))[0];
    if (!upcoming) return setBubble("");
    const when = new Date((upcoming.startAt ?? upcoming.deadlineAt) as string);
    const mins = Math.round((when.getTime() - Date.now()) / 60_000);
    if (mins < 0) setBubble(`「${upcoming.title}」已经逾期了`);
    else if (mins <= 60) setBubble(`「${upcoming.title}」还有 ${mins} 分钟`);
    else if (mins <= 60 * 24) setBubble(`今天有「${upcoming.title}」`);
    else setBubble("");
  }, [tasks]);

  // --- reminder engine ----------------------------------------------------
  useEffect(() => {
    async function notify(title: string, body: string) {
      try {
        const n = await import("@tauri-apps/plugin-notification");
        let granted = await n.isPermissionGranted();
        if (!granted) granted = (await n.requestPermission()) === "granted";
        if (granted) n.sendNotification({ title, body });
      } catch { /* browser dev: the in-app alert still shows */ }
    }

    const timer = setInterval(() => {
      const now = new Date();
      const quiet = inQuietHours(reminderSettings, now);
      // snoozed reminders come back as their own one-shot point
      for (const [taskId, until] of Object.entries(snoozeRef.current)) {
        const t = tasks.find((x) => x.id === taskId && x.status === "todo");
        if (t && new Date(until) <= now) {
          delete snoozeRef.current[taskId];
          saveSnoozes(snoozeRef.current);
          const point: ReminderPoint = { at: until, level: "strong", label: "你推迟的提醒" };
          setActiveReminder({ task: t, point });
          void notify("桌宠提醒", `「${t.title}」— ${point.label}`);
        }
      }
      for (const t of tasks) {
        if (t.status !== "todo") continue;
        for (const p of reminderPoints(t)) {
          const key = `${t.id}@${p.at}`;
          if (firedRef.current.has(key)) continue;
          const at = new Date(p.at);
          const lateMs = now.getTime() - at.getTime();
          // fire when due, and up to 2h late (covers quiet hours & sleep)
          if (lateMs < 0 || lateMs > 2 * 3_600_000) continue;
          if (quiet && p.level !== "strong") continue; // deferred, not marked fired
          firedRef.current.add(key);
          saveFired(firedRef.current);
          setActiveReminder({ task: t, point: p });
          void notify("桌宠提醒", `「${t.title}」— ${p.label}`);
          if (p.level === "strong") {
            (async () => {
              try {
                const { getCurrentWindow } = await import("@tauri-apps/api/window");
                const win = getCurrentWindow();
                await win.show();
              } catch { /* ignore */ }
            })();
          }
        }
      }
    }, 20_000);
    return () => clearInterval(timer);
  }, [tasks, reminderSettings]);

  function snoozeActive() {
    if (!activeReminder) return;
    const until = new Date(Date.now() + 30 * 60_000).toISOString();
    snoozeRef.current[activeReminder.task.id] = until;
    saveSnoozes(snoozeRef.current);
    setActiveReminder(null);
  }

  // --- intake: everything goes through the confirm card -------------------
  function stage(created: Task[], problems: string[]) {
    if (created.length) {
      setPending((prev) => [...created, ...prev]);
      setView("panel");
    }
    const parts: string[] = [];
    if (created.length) parts.push(`识别出 ${created.length} 条，先核对一下再保存`);
    if (problems.length) parts.push(problems.join("；"));
    setNotice(parts.join("。"));
  }

  async function handleText(text: string) {
    const extracted = await extractTasks(text, settings);
    stage(extracted.map((e) => toTask(e, "text")), []);
  }

  async function processDrops(items: NormalizedDrop[]) {
    if (!items.length) return;
    setProcessing(true);
    setNotice("");
    const created: Task[] = [];
    const problems: string[] = [];
    for (const item of items) {
      try {
        if (item.kind === "text" && item.text) {
          const ex = await extractTasks(item.text, settings);
          created.push(...ex.map((e) => toTask(e, "text")));
        } else if (item.kind === "ics" && item.text) {
          created.push(...parseIcs(item.text).map((e) => toTask(e, "ics")));
        } else if (item.kind === "image" && item.dataUrl) {
          const ex = await extractFromImage(settings, item.dataUrl);
          created.push(...ex.map((e) => toTask(e, "image")));
        } else {
          problems.push(`「${item.name}」${item.error ?? "无法识别"}`);
        }
      } catch (err) {
        problems.push(`「${item.name}」${err instanceof Error ? err.message : "识别失败"}`);
      }
    }
    setProcessing(false);
    stage(created, problems);
    if (!created.length && problems.length) setNotice(problems.join("；"));
  }

  async function handleImage(file: File) {
    processDrops([await fromBrowserFile(file)]);
  }

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      try {
        const { getCurrentWebview } = await import("@tauri-apps/api/webview");
        unlisten = await getCurrentWebview().onDragDropEvent(async (event) => {
          if (event.payload.type === "drop" && event.payload.paths.length) {
            processDrops(await fromTauriPaths(event.payload.paths));
          }
        });
      } catch { /* browser fallback below */ }
    })();
    return () => unlisten?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings]);

  const browserDropProps = {
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: async (e: React.DragEvent) => {
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files ?? []);
      if (files.length) processDrops(await Promise.all(files.map(fromBrowserFile)));
    },
  };

  // --- task mutations ------------------------------------------------------
  function toggleDone(id: string) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    // Recurring tasks never "finish": completing one rolls it to the
    // next occurrence and it stays on the board.
    if (t.recurrence && t.status === "todo") {
      const field = t.startAt ? "startAt" : t.deadlineAt ? "deadlineAt" : null;
      if (field) {
        const next = nextOccurrenceAfter(t.recurrence, new Date(t[field] as string));
        delete snoozeRef.current[id];
        saveSnoozes(snoozeRef.current);
        setTasks((prev) => prev.map((x) => (x.id === id
          ? { ...x, [field]: next.toISOString(), updatedAt: new Date().toISOString() }
          : x)));
        setNotice(`「${t.title}」本次完成，下一次是 ${next.getMonth() + 1}月${next.getDate()}日（${describeRecurrence(t.recurrence)}）`);
        celebrate();
        return;
      }
    }
    if (t.status === "todo") celebrate();
    setTasks((prev) => prev.map((x) => x.id === id
      ? { ...x, status: x.status === "done" ? "todo" : "done", updatedAt: new Date().toISOString() }
      : x));
  }
  function deleteTask(id: string) {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }
  function clearDone() {
    setTasks((prev) => prev.filter((t) => t.status !== "done"));
  }
  function updateTask(next: Task) {
    setTasks((prev) => prev.map((t) => (t.id === next.id ? { ...next, ...classify(next), updatedAt: new Date().toISOString() } : t)));
  }
  function moveQuadrant(id: string, q: Quadrant) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, quadrant: q, updatedAt: new Date().toISOString() } : t)));
  }

  // urgency grows on its own as deadlines approach
  useEffect(() => {
    const timer = setInterval(() => {
      setTasks((prev) => prev.map((t) => {
        if (t.status === "done") return t;
        const c = classify(t);
        return c.urgencyScore !== t.urgencyScore ? { ...t, ...c } : t;
      }));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const alertBox = activeReminder && (
    <ReminderAlert
      reminder={activeReminder}
      onDone={() => { toggleDone(activeReminder.task.id); setActiveReminder(null); }}
      onSnooze={snoozeActive}
      onDismiss={() => setActiveReminder(null)}
    />
  );

  const mood: PetMood = processing
    ? "thinking"
    : celebrating
      ? "celebrate"
      : activeReminder?.point.level === "strong" || urgentCount > 0
        ? "urgent"
        : inQuietHours(reminderSettings)
          ? "sleep"
          : "idle";

  if (view === "pet") {
    return (
      <div data-tauri-drag-region className="pet-wrap" {...browserDropProps}>
        <div className="pet-stack">
          {alertBox}
          <Pet
            bubble={processing ? "收到啦，正在识别…" : notice || bubble}
            mood={mood}
            urgentCount={urgentCount}
            onClick={() => { setNotice(""); setView("panel"); }}
            onDoubleClick={() => { setNotice(""); setView("panel"); }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="panel" {...browserDropProps}>
      <header
        className="panel-head"
        onPointerDown={async (e) => {
          if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
          try {
            const { getCurrentWindow } = await import("@tauri-apps/api/window");
            await getCurrentWindow().startDragging();
          } catch { /* browser dev */ }
        }}
      >
        <strong>桌宠日程助手</strong>
        <nav>
          <button type="button" onClick={() => setView("panel")}>矩阵</button>
          <button type="button" onClick={clearDone}>清空已完成</button>
          <button type="button" onClick={() => setView("settings")}>设置</button>
          <button type="button" className="primary" onClick={() => setView("pet")}>收起为桌宠 ✕</button>
        </nav>
      </header>
      {alertBox}
      {(processing || notice) && view !== "settings" && (
        <p className="drop-notice">{processing ? "正在识别拖入的文件…" : notice}</p>
      )}
      {view === "settings" ? (
        <SettingsPanel
          value={settings}
          onSave={(v) => { setSettings(v); saveSettings(v); }}
          reminderValue={reminderSettings}
          onSaveReminder={(v) => { setReminderSettings(v); saveReminderSettings(v); }}
        />
      ) : (
        <>
          <QuickAdd onSubmitText={handleText} onSubmitImage={handleImage} />
          {pending.length > 0 && (
            <ConfirmCard
              key={pending.map((t) => t.id).join(",")}
              items={pending}
              onConfirm={(kept) => {
                setTasks((prev) => [...kept, ...prev]);
                setPending([]);
                setNotice(`已保存 ${kept.length} 条`);
              }}
              onCancel={() => { setPending([]); setNotice("已取消，没有保存"); }}
            />
          )}
          <MatrixPanel tasks={tasks} onToggleDone={toggleDone} onMoveQuadrant={moveQuadrant} onDelete={deleteTask} onUpdate={updateTask} />
        </>
      )}
    </div>
  );
}
