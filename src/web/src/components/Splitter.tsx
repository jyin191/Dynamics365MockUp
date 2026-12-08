import { useCallback, useRef, useState } from "react";
import { makeStyles, tokens, mergeClasses } from "@fluentui/react-components";

const useStyles = makeStyles({
  bar: {
    width: "6px", flexShrink: 0, cursor: "col-resize", backgroundColor: tokens.colorNeutralStroke2,
    ":hover": { backgroundColor: tokens.colorBrandStroke1 },
  },
  active: { backgroundColor: tokens.colorBrandStroke1 },
});

// Width that survives reloads, clamped to [min, max].
export function usePersistedWidth(key: string, initial: number, min: number, max: number) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  const [width, setWidth] = useState(() => {
    const saved = Number(localStorage.getItem(key));
    return clamp(saved > 0 ? saved : initial);
  });
  const set = useCallback((v: number) => {
    const next = Math.max(min, Math.min(max, v));
    setWidth(next);
    localStorage.setItem(key, String(Math.round(next)));
  }, [key, min, max]);
  return [width, set] as const;
}

// A vertical drag handle. `side` is which neighbour it resizes: the panel to its left or right.
export function Splitter({ width, onWidth, side, onReset }: {
  width: number;
  onWidth: (w: number) => void;
  side: "left" | "right";
  onReset?: () => void;
}) {
  const s = useStyles();
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; w: number } | null>(null);

  const end = (e: React.PointerEvent) => {
    if (!start.current) return;
    start.current = null;
    setDragging(false);
    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* not captured */ }
  };

  return (
    <div
      className={mergeClasses(s.bar, dragging && s.active)}
      role="separator"
      aria-orientation="vertical"
      title="Drag to resize. Double-click to reset."
      onDoubleClick={onReset}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
        start.current = { x: e.clientX, w: width };
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        const dx = e.clientX - start.current.x;
        onWidth(start.current.w + (side === "left" ? dx : -dx));
      }}
      onPointerUp={end}
      onPointerCancel={end}
    />
  );
}
