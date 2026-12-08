import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

// Text that turns into an input on double-click while editing.
export function InlineText({ value, editable, onCommit, style, className }: {
  value: string;
  editable?: boolean;
  onCommit: (v: string) => void;
  style?: CSSProperties;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing) ref.current?.select(); }, [editing]);

  if (!editing) {
    return (
      <span
        className={className}
        style={style}
        onDoubleClick={editable ? (e) => { e.stopPropagation(); setEditing(true); } : undefined}
      >
        {value}
      </span>
    );
  }

  const commit = (v: string) => {
    setEditing(false);
    if (v.trim() && v.trim() !== value) onCommit(v.trim());
  };

  return (
    <input
      ref={ref}
      autoFocus
      defaultValue={value}
      draggable={false}
      style={{ font: "inherit", color: "inherit", background: "rgba(255,255,255,0.15)", border: "1px solid currentColor", borderRadius: 2, padding: "0 4px", width: Math.max(80, value.length * 9), ...style }}
      onBlur={(e) => commit(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
        if (e.key === "Escape") setEditing(false);
      }}
    />
  );
}
