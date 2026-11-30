import { useState } from "react";
import { describeRecurrence } from "../lib/recurrence";
import { QUADRANT_META, type Quadrant, type Task } from "../types/task";

interface Props {
  tasks: Task[];
  onToggleDone: (id: string) => void;
  onMoveQuadrant: (id: string, q: Quadrant) => void;
  onDelete: (id: string) => void;
  onUpdate: (task: Task) => void;
}

function toLocalInput(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const ORDER: Quadrant[] = ["Q1", "Q2", "Q3", "Q4"];

function whenLabel(t: Task): string {
  const raw = t.startAt ?? t.deadlineAt;
  if (!raw) return "";
  const d = new Date(raw);
  const label = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return t.deadlineAt && !t.startAt ? `${label} 截止` : label;
}

/** 2x2 Eisenhower board. Drag a card onto another quadrant to correct it. */
export default function MatrixPanel({ tasks, onToggleDone, onMoveQuadrant, onDelete, onUpdate }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editWhen, setEditWhen] = useState("");

  return (
    <div className="matrix">
      {ORDER.map((q) => {
        const meta = QUADRANT_META[q];
        const items = tasks.filter((t) => t.quadrant === q && t.status !== "archived");
        return (
          <section
            key={q}
            className="quadrant"
            style={{ borderTopColor: meta.color }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const id = e.dataTransfer.getData("text/task-id");
              if (id) onMoveQuadrant(id, q);
            }}
          >
            <header>
              <strong style={{ color: meta.color }}>{q} · {meta.name}</strong>
              <span>{meta.action} · {items.length}</span>
            </header>
            {items.length === 0 && <p className="empty">暂无任务</p>}
            {items.map((t) => (
              <article
                key={t.id}
                className={`task-card${t.status === "done" ? " done" : ""}`}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/task-id", t.id)}
                title={`紧急 ${t.urgencyScore} · 重要 ${t.importanceScore} · 置信度 ${Math.round(t.confidence * 100)}%`}
              >
                <label>
                  <input type="checkbox" checked={t.status === "done"} onChange={() => onToggleDone(t.id)} />
                  <span>{t.title}</span>
                </label>
                <button
                  type="button"
                  className="delete-btn"
                  title="删除这条任务"
                  aria-label={`删除任务 ${t.title}`}
                  onClick={() => onDelete(t.id)}
                >
                  ✕
                </button>
                {editingId === t.id ? (
                  <div className="edit-row">
                    <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                    <input type="datetime-local" value={editWhen} onChange={(e) => setEditWhen(e.target.value)} />
                    <button
                      type="button"
                      className="primary"
                      onClick={() => {
                        const iso = editWhen ? new Date(editWhen).toISOString() : undefined;
                        onUpdate({
                          ...t,
                          title: editTitle.trim() || t.title,
                          ...(t.deadlineAt && !t.startAt ? { deadlineAt: iso } : { startAt: iso }),
                        });
                        setEditingId(null);
                      }}
                    >
                      保存
                    </button>
                    <button type="button" onClick={() => setEditingId(null)}>取消</button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="edit-link"
                    onClick={() => {
                      setEditingId(t.id);
                      setEditTitle(t.title);
                      setEditWhen(toLocalInput(t.startAt ?? t.deadlineAt));
                    }}
                  >
                    编辑
                  </button>
                )}
                {whenLabel(t) && <small>{whenLabel(t)}{t.location ? ` · ${t.location}` : ""}</small>}
                {t.recurrence && <small className="recur-badge">循环 · {describeRecurrence(t.recurrence)}（勾完自动排到下一轮）</small>}
                {t.confidence < 0.85 && <small className="low-conf">识别置信度低，请确认</small>}
              </article>
            ))}
          </section>
        );
      })}
    </div>
  );
}
