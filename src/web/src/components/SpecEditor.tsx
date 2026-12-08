import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Text, makeStyles, tokens } from "@fluentui/react-components";
import { TextAlignLeft20Regular } from "@fluentui/react-icons";
import type { FormSpec } from "../schema/spec";
import { DRAFT_KEY, initialText, pretty, validate } from "../schema/draft";

const useStyles = makeStyles({
  root: { display: "flex", flexDirection: "column", height: "100%", backgroundColor: tokens.colorNeutralBackground1, borderRight: `1px solid ${tokens.colorNeutralStroke2}` },
  toolbar: {
    display: "flex", alignItems: "center", gap: "4px", padding: "4px 8px", flexWrap: "wrap", flexShrink: 0,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  grow: { flex: 1 },
  editor: { flex: 1, minHeight: 0, display: "flex" },
  textarea: {
    flex: 1, width: "100%", height: "100%", boxSizing: "border-box", margin: 0, padding: "8px 10px",
    border: "none", outline: "none", resize: "none", backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1, fontFamily: "Consolas, 'Courier New', monospace", fontSize: "12px",
    lineHeight: "1.45", whiteSpace: "pre", overflow: "auto", tabSize: 2,
  },
  status: { padding: "6px 12px", borderTop: `1px solid ${tokens.colorNeutralStroke2}`, maxHeight: "30%", overflow: "auto", flexShrink: 0 },
  ok: { color: tokens.colorPaletteGreenForeground1 },
  err: { color: tokens.colorPaletteRedForeground1, display: "block", fontFamily: "Consolas, monospace", fontSize: "12px" },
});

// Replaces the editor text, e.g. after opening a file; `seq` makes repeated loads of the same text apply.
export type TextLoad = { text: string; seq: number };

export function SpecEditor({ spec, onSpec, load, onText }: {
  spec: FormSpec; onSpec: (spec: FormSpec) => void; load?: TextLoad; onText?: (text: string) => void;
}) {
  const s = useStyles();
  const [text, setText] = useState(initialText);
  const lastEmitted = useRef<FormSpec | null>(spec);
  const firstRun = useRef(true);

  const result = useMemo(() => validate(text), [text]);

  // Typed JSON -> spec. The first run is skipped: the app already starts from the same document.
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    if (result.spec) {
      lastEmitted.current = result.spec;
      onSpec(result.spec);
    }
  }, [result.spec, onSpec]);

  // Spec changed elsewhere (visual editing) -> rewrite the JSON.
  useEffect(() => {
    if (spec !== lastEmitted.current) {
      lastEmitted.current = spec;
      setText(pretty(spec));
    }
  }, [spec]);

  useEffect(() => { if (load) setText(load.text); }, [load]);

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, text);
    onText?.(text);
  }, [text, onText]);

  const format = () => {
    try { setText(pretty(JSON.parse(text))); } catch { /* invalid JSON: leave as is */ }
  };

  return (
    <div className={s.root}>
      <div className={s.toolbar}>
        <Text size={200} weight="semibold">JSON</Text>
        <div className={s.grow} />
        <Button size="small" appearance="subtle" icon={<TextAlignLeft20Regular />} onClick={format}>Format</Button>
      </div>
      <div className={s.editor}>
        <textarea className={s.textarea} value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className={s.status}>
        {result.errors.length === 0
          ? <Text size={200} className={s.ok}>✓ Valid spec</Text>
          : result.errors.slice(0, 20).map((e, i) => <span key={i} className={s.err}>{e}</span>)}
      </div>
    </div>
  );
}
