import { useRef } from "react";

export type PetMood = "idle" | "thinking" | "urgent" | "sleep" | "celebrate";

interface Props {
  bubble?: string;
  urgentCount: number;
  mood: PetMood;
  onClick: () => void;
  onDoubleClick: () => void;
}

/**
 * The pet: a flat-vector shiba inu (artwork direction chosen by the user
 * on 2026-11-30 from four generated candidates). Expressions and extras
 * switch with `mood`; motion lives in styles.css under .mood-* classes.
 *
 * Dragging: `data-tauri-drag-region` alone does NOT work here — clicks
 * land on the child <svg>, which is not a drag region, so the window
 * never moved (user-reported bug). The native `startDragging()` is
 * therefore called by hand, but ONLY once the pointer has actually
 * moved past a 6px threshold: on Windows, `startDragging()` enters the
 * OS move loop on pointerdown and swallows the pointerup, so the DOM
 * click never fires and the panel could not be opened by clicking at
 * all (user-reported on Windows, 2026-12-01). A plain click never
 * starts a drag, so it stays a click on every platform; a real drag
 * (>6px) still suppresses the click that follows it.
 */
export default function Pet({ bubble, urgentCount, mood, onClick, onDoubleClick }: Props) {
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const dragStarted = useRef(false);

  function noteDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    downAt.current = { x: e.clientX, y: e.clientY };
    dragged.current = false;
    dragStarted.current = false;
  }

  async function trackMove(e: React.PointerEvent) {
    if (!downAt.current) return;
    const dx = e.clientX - downAt.current.x;
    const dy = e.clientY - downAt.current.y;
    if (Math.hypot(dx, dy) <= 6) return;
    dragged.current = true;
    if (dragStarted.current) return;
    dragStarted.current = true;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().startDragging();
    } catch {
      // browser dev mode: no window to drag, ignore
    }
  }

  const fur = "#dfa860";
  const furDark = "#c98f45";
  const outline = "#a9743f";
  const cream = "#fdf3dd";
  const ink = "#2b2118";

  const eyes = (() => {
    switch (mood) {
      case "sleep":
        return (
          <g stroke={ink} strokeWidth="3.4" fill="none" strokeLinecap="round">
            <path d="M66 78 Q76 84 86 78" />
            <path d="M114 78 Q124 84 134 78" />
          </g>
        );
      case "celebrate":
        return (
          <g stroke={ink} strokeWidth="3.6" fill="none" strokeLinecap="round">
            <path d="M66 80 Q76 68 86 80" />
            <path d="M114 80 Q124 68 134 80" />
          </g>
        );
      case "urgent":
        return (
          <g>
            <circle cx="76" cy="76" r="9" fill="#fff" stroke={ink} strokeWidth="2.4" />
            <circle cx="124" cy="76" r="9" fill="#fff" stroke={ink} strokeWidth="2.4" />
            <circle cx="76" cy="77" r="4" fill={ink} />
            <circle cx="124" cy="77" r="4" fill={ink} />
            <path d="M64 60 Q76 54 88 59" stroke={ink} strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M112 59 Q124 54 136 60" stroke={ink} strokeWidth="3" fill="none" strokeLinecap="round" />
          </g>
        );
      case "thinking":
        return (
          <g>
            <circle cx="76" cy="72" r="6.6" fill={ink} />
            <circle cx="124" cy="72" r="6.6" fill={ink} />
            <circle cx="78.5" cy="69.5" r="2.2" fill="#fff" />
            <circle cx="126.5" cy="69.5" r="2.2" fill="#fff" />
          </g>
        );
      default:
        return (
          <g>
            <circle cx="76" cy="76" r="6.6" fill={ink} />
            <circle cx="124" cy="76" r="6.6" fill={ink} />
            <circle cx="78.5" cy="73.5" r="2.2" fill="#fff" />
            <circle cx="126.5" cy="73.5" r="2.2" fill="#fff" />
          </g>
        );
    }
  })();

  const mouth = mood === "urgent" ? (
    <ellipse cx="100" cy="106" rx="5.5" ry="7" fill={ink} />
  ) : mood === "celebrate" ? (
    <path d="M88 102 Q100 114 112 102 Q100 106 88 102 Z" fill={ink} />
  ) : (
    <g stroke={ink} strokeWidth="3" fill="none" strokeLinecap="round">
      <path d="M100 96 L100 102" />
      <path d="M100 102 Q92 109 85 103" />
      <path d="M100 102 Q108 109 115 103" />
    </g>
  );

  return (
    <div
      className="pet"
      title="拖动移动 · 单击打开面板 · 文件拖到我身上就能识别"
      onPointerDown={noteDown}
      onPointerMove={trackMove}
      onClick={() => {
        if (!dragged.current) onClick();
        dragged.current = false;
        dragStarted.current = false;
        downAt.current = null;
      }}
      onDoubleClick={() => {
        if (!dragged.current) onDoubleClick();
      }}
    >
      {bubble && <div className="pet-bubble">{bubble}</div>}
      <div className={`pet-figure mood-${mood}`}>
        <svg viewBox="0 0 200 200" className="pet-body" aria-label="柴犬桌宠">
          {/* curled tail, behind the body on the right */}
          <path d="M150 118 Q186 100 184 134 Q182 162 156 158 Q172 146 168 132 Q164 118 150 118 Z"
            fill={fur} stroke={outline} strokeWidth="3" strokeLinejoin="round" />
          <path d="M158 128 Q172 124 170 138" stroke={furDark} strokeWidth="4" fill="none" strokeLinecap="round" />
          {/* body */}
          <path d="M100 108 Q148 108 150 148 Q151 184 100 184 Q49 184 50 148 Q52 108 100 108 Z"
            fill={fur} stroke={outline} strokeWidth="3" />
          <path d="M100 116 Q122 116 124 142 Q125 168 100 172 Q75 168 76 142 Q78 116 100 116 Z" fill={cream} />
          {/* front paws */}
          <ellipse cx="80" cy="182" rx="15" ry="8" fill={cream} stroke={outline} strokeWidth="3" />
          <ellipse cx="120" cy="182" rx="15" ry="8" fill={cream} stroke={outline} strokeWidth="3" />
          {/* ears */}
          <path d="M56 52 L46 8 Q44 2 50 6 L84 26 Q70 34 56 52 Z" fill={fur} stroke={outline} strokeWidth="3" strokeLinejoin="round" />
          <path d="M144 52 L154 8 Q156 2 150 6 L116 26 Q130 34 144 52 Z" fill={fur} stroke={outline} strokeWidth="3" strokeLinejoin="round" />
          <path d="M57 40 L52 16 L72 28 Q63 32 57 40 Z" fill={cream} />
          <path d="M143 40 L148 16 L128 28 Q137 32 143 40 Z" fill={cream} />
          {/* head */}
          <ellipse cx="100" cy="72" rx="57" ry="49" fill={fur} stroke={outline} strokeWidth="3" />
          {/* muzzle */}
          <ellipse cx="100" cy="94" rx="37" ry="23" fill={cream} />
          {/* brow dots, a shiba signature */}
          <ellipse cx="76" cy="52" rx="7.5" ry="5" fill={cream} />
          <ellipse cx="124" cy="52" rx="7.5" ry="5" fill={cream} />
          {eyes}
          {/* nose */}
          <path d="M91 88 Q100 82 109 88 Q108 97 100 98 Q92 97 91 88 Z" fill={ink} />
          {mouth}
          {/* blush */}
          <ellipse cx="60" cy="94" rx="9" ry="4.6" fill="#f78fb0" opacity="0.75" />
          <ellipse cx="140" cy="94" rx="9" ry="4.6" fill="#f78fb0" opacity="0.75" />
          {/* mood extras */}
          {mood === "thinking" && (
            <g className="think-dots" fill={furDark}>
              <circle cx="160" cy="34" r="4" />
              <circle cx="172" cy="24" r="5" />
              <circle cx="186" cy="12" r="6" />
            </g>
          )}
          {mood === "sleep" && (
            <g className="zzz" fill={furDark} fontFamily="sans-serif" fontWeight="700">
              <text x="152" y="40" fontSize="17">Z</text>
              <text x="166" y="24" fontSize="13">Z</text>
              <text x="178" y="12" fontSize="10">Z</text>
            </g>
          )}
          {mood === "celebrate" && (
            <g className="sparkles" fill="#f5b301">
              <path d="M28 40 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 Z" />
              <path d="M168 52 l2.4 6.4 6.4 2.4 -6.4 2.4 -2.4 6.4 -2.4 -6.4 -6.4 -2.4 6.4 -2.4 Z" />
            </g>
          )}
          {mood === "urgent" && (
            <g className="alert-mark">
              <circle cx="168" cy="30" r="13" fill="#e5484d" stroke="#fff" strokeWidth="3" />
              <text x="168" y="37" textAnchor="middle" fontSize="17" fontWeight="800" fill="#fff" fontFamily="sans-serif">!</text>
            </g>
          )}
        </svg>
        {urgentCount > 0 && <span className="pet-badge">{urgentCount}</span>}
      </div>
    </div>
  );
}
