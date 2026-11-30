import { useState } from "react";
import { ruleFor } from "../lib/recurrence";
import { QUADRANT_META, type Quadrant, type RecurrenceRule, type Task } from "../types/task";

interface Props {
  items: Task[];
  onConfirm: (kept: Task[]) => void;
  onCancel: () => void;
}

function toLocalInput(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Confirm-before-save: parsed tasks land here first. The user can fix
 * the title, the time and the quadrant, or drop an item entirely —
 * nothing reaches the matrix (or SQLite) until they confirm.
 */
export default function ConfirmCard({ items, onConfirm, onCancel }: Props) {
  const [drafts, setDrafts] = useState<Task[]>(items);

  const patch = (id: string, p: Partial<Task>) =>
    setDrafts((prev) => prev.map((t) => (t.id === id ? { ...t, ...p } : t)));

  return (
    <div className="confirm-card">
      <h3>先核对一下（{drafts.length} 条）</h3>
      {drafts.map((t) => (
        <div key={t.id} className="confirm-row">
          <input
            className="confirm-title"
            value={t.title}
            onChange={(e) => patch(t.id, { title: e.target.value })}
          />
          <input
            type="datetime-local"
            value={toLocalInput(t.startAt ?? t.deadlineAt)}
            onChange={(e) => {
              const v = e.target.value ? new Date(e.target.value).toISOString() : undefined;
              patch(t.id, t.deadlineAt && !t.startAt ? { deadlineAt: v } : { startAt: v });
            }}
          />
          <select
            value={t.quadrant}
            onChange={(e) => patch(t.id, { quadrant: e.target.value as Quadrant })}
          >
            {(Object.keys(QUADRANT_META) as Quadrant[]).map((q) => (
              <option key={q} value={q}>{q} {QUADRANT_META[q].name}</option>
            ))}
          </select>
          <select
            value={t.recurrence?.freq ?? "none"}
            title="重复周期"
            onChange={(e) => {
              const v = e.target.value;
              patch(t.id, {
                recurrence: v === "none"
                  ? undefined
                  : ruleFor(v as RecurrenceRule["freq"], t.startAt ?? t.deadlineAt),
              });
            }}
          >
            <option value="none">不重复</option>
            <option value="daily">每天</option>
            <option value="weekdays">工作日</option>
            <option value="weekly">每周</option>
            <option value="monthly">每月</option>
          </select>
          {t.confidence < 0.85 && <span className="low-conf">置信度低</span>}
          <button type="button" className="delete-btn-inline" onClick={() =>
            setDrafts((prev) => prev.filter((x) => x.id !== t.id))}>
            不要
          </button>
        </div>
      ))}
      <div className="quick-add-row">
        <button type="button" onClick={onCancel}>全部取消</button>
        <button
          type="button"
          className="primary"
          disabled={drafts.length === 0}
          onClick={() => onConfirm(drafts)}
        >
          确认保存 {drafts.length} 条
        </button>
      </div>
    </div>
  );
}
