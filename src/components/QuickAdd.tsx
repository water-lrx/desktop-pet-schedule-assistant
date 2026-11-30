import { useRef, useState } from "react";

interface Props {
  onSubmitText: (text: string) => void;
  onSubmitImage: (file: File) => void;
}

/** Quick-add: paste text, or drop / pick an image (schedule screenshot, timetable photo). */
export default function QuickAdd({ onSubmitText, onSubmitImage }: Props) {
  const [text, setText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div
      className="quick-add"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (f && f.type.startsWith("image/")) onSubmitImage(f);
      }}
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="把日程丢给我：一句话、一张课表截图、一段聊天记录都行…"
        rows={3}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && text.trim()) {
            onSubmitText(text.trim());
            setText("");
          }
        }}
      />
      <div className="quick-add-row">
        <button type="button" onClick={() => fileRef.current?.click()}>图片</button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onSubmitImage(f);
            e.target.value = "";
          }}
        />
        <span className="hint">Ctrl+Enter 提交 · 图片可直接拖进来</span>
        <button
          type="button"
          className="primary"
          disabled={!text.trim()}
          onClick={() => { onSubmitText(text.trim()); setText(""); }}
        >
          交给桌宠
        </button>
      </div>
    </div>
  );
}
