import type { FieldRef } from "./ops";
import { useState } from "react";
import type { DragEvent } from "react";
import type { FieldType } from "../schema/spec";

export const DRAG_MIME = "text/plain";

export type ListName = "tabs" | "sections" | "nav" | "commands" | "headerFields" | "stages" | "views" | "dashComps";

export type Drag =
  | { kind: "field"; from: FieldRef }
  | { kind: "newField"; type: FieldType }
  | { kind: "list"; list: ListName; scope: number; from: number };

// dragover cannot read dataTransfer payloads, so the active drag lives here.
let current: Drag | null = null;
export const getDrag = () => current;
export const clearDrag = () => { current = null; };

export function startDrag(e: DragEvent, d: Drag, effect: "move" | "copy" = "move") {
  e.stopPropagation();
  current = d;
  e.dataTransfer.setData(DRAG_MIME, d.kind);
  e.dataTransfer.effectAllowed = effect;
}

// Drag-to-reorder for one list. Dropping on an item moves the dragged item to that item's position.
export function useReorder(list: ListName, enabled: boolean, onMove: (from: number, to: number) => void, scope = 0) {
  const [over, setOver] = useState<number | null>(null);
  const matches = () => current?.kind === "list" && current.list === list && current.scope === scope;

  const bind = (i: number) => ({
    draggable: enabled,
    onDragStart: (e: DragEvent) => { if (enabled) startDrag(e, { kind: "list", list, scope, from: i }); },
    onDragEnd: () => { clearDrag(); setOver(null); },
    onDragOver: (e: DragEvent) => {
      if (!enabled || !matches()) return;
      e.preventDefault();
      e.stopPropagation();
      if (over !== i) setOver(i);
    },
    onDragLeave: () => setOver((o) => (o === i ? null : o)),
    onDrop: (e: DragEvent) => {
      if (!enabled || !matches()) return;
      e.preventDefault();
      e.stopPropagation();
      const from = (current as Extract<Drag, { kind: "list" }>).from;
      clearDrag();
      setOver(null);
      if (from !== i) onMove(from, i);
    },
  });

  return { bind, isOver: (i: number) => over === i };
}
