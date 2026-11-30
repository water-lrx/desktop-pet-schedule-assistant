import type { ActiveReminder } from "../App";

interface Props {
  reminder: ActiveReminder;
  onDone: () => void;
  onSnooze: () => void;
  onDismiss: () => void;
}

/** In-app reminder alert: shown in pet mode and in the panel. */
export default function ReminderAlert({ reminder, onDone, onSnooze, onDismiss }: Props) {
  const { task, point } = reminder;
  return (
    <div className={`reminder-alert level-${point.level}`}>
      <div className="reminder-text">
        <strong>{task.title}</strong>
        <span>{point.label}{task.location ? ` · ${task.location}` : ""}</span>
      </div>
      <div className="reminder-actions">
        <button type="button" className="primary" onClick={onDone}>完成了</button>
        <button type="button" onClick={onSnooze}>晚 30 分钟</button>
        <button type="button" onClick={onDismiss}>知道了</button>
      </div>
    </div>
  );
}
