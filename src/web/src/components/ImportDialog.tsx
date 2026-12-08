import { useEffect, useMemo, useRef, useState } from "react";
import {
  Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle,
  Field, Input, Select, Spinner, Text, makeStyles, tokens,
} from "@fluentui/react-components";
import { listen, send, type FormInfo } from "../bridge";

const useStyles = makeStyles({
  list: {
    height: "320px", overflow: "auto", marginTop: "8px",
    border: `1px solid ${tokens.colorNeutralStroke2}`, borderRadius: "4px",
  },
  item: {
    display: "flex", justifyContent: "space-between", padding: "6px 12px", cursor: "pointer",
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
  },
  selected: { backgroundColor: tokens.colorBrandBackground2 },
  muted: { color: tokens.colorNeutralForeground3 },
});

type Item = { logicalName: string; displayName: string };

export function ImportDialog({ open, onClose, onError }: {
  open: boolean; onClose: () => void; onError: (m: string) => void;
}) {
  const s = useStyles();
  const [items, setItems] = useState<Item[] | null>(null);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  // null while loading the selected table's forms.
  const [forms, setForms] = useState<{ items: FormInfo[]; error?: string | null } | null>(null);
  const [formId, setFormId] = useState("");

  useEffect(() => {
    if (!open) return;
    setItems(null);
    setSelected(null);
    selectedRef.current = null;
    setForms(null);
    const off = listen((msg) => {
      if (msg.type === "entities") setItems(msg.items);
      if (msg.type === "forms" && msg.logicalName === selectedRef.current) {
        setForms({ items: msg.items, error: msg.error });
        setFormId(msg.items[0]?.id ?? "");
      }
      if (msg.type === "error") { onError(msg.message); onClose(); }
    });
    send({ type: "listEntities" });
    return off;
  }, [open, onClose, onError]);

  const selectedRef = useRef<string | null>(null);
  const pick = (logicalName: string) => {
    if (logicalName === selectedRef.current) return;
    selectedRef.current = logicalName;
    setSelected(logicalName);
    setForms(null);
    setFormId("");
    send({ type: "listForms", logicalName });
  };
  const importTable = (logicalName: string, id?: string) => {
    send({ type: "loadEntity", logicalName, ...(id ? { formId: id } : {}) });
    onClose();
  };

  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (items ?? []).filter((i) => !f || i.displayName.toLowerCase().includes(f) || i.logicalName.includes(f));
  }, [items, filter]);

  return (
    <Dialog open={open} onOpenChange={(_, d) => { if (!d.open) onClose(); }}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Import a table as a starting point</DialogTitle>
          <DialogContent>
            <Input placeholder="Search tables" value={filter} onChange={(_, d) => setFilter(d.value)} style={{ width: "100%" }} />
            <div className={s.list}>
              {items === null && <Spinner size="small" label="Loading tables…" style={{ padding: 16 }} />}
              {shown.map((i) => (
                <div
                  key={i.logicalName}
                  className={`${s.item} ${selected === i.logicalName ? s.selected : ""}`}
                  onClick={() => pick(i.logicalName)}
                  onDoubleClick={() => importTable(i.logicalName, i.logicalName === selected ? formId : undefined)}
                >
                  <Text>{i.displayName}</Text>
                  <Text size={200} className={s.muted}>{i.logicalName}</Text>
                </div>
              ))}
            </div>
            {selected && (
              <Field label="Main form" style={{ marginTop: 8 }}
                validationMessage={forms?.error ?? (forms && forms.items.length === 0 ? "No active main form; the table's columns will be listed instead." : undefined)}
                validationState={forms?.error ? "error" : "none"}>
                {forms === null
                  ? <Spinner size="tiny" label="Loading forms…" labelPosition="after" style={{ justifyContent: "flex-start" }} />
                  : forms.items.length > 0 && (
                    <Select value={formId} onChange={(_, d) => setFormId(d.value)}>
                      {forms.items.map((f) => (
                        <option key={f.id} value={f.id}>{f.name}{f.isDefault ? " (default)" : ""}</option>
                      ))}
                    </Select>
                  )}
              </Field>
            )}
            <Text size={200} className={s.muted} block style={{ marginTop: 8 }}>
              Imports the form's visible tabs, sections, fields, header, subgrids and timeline, plus the table's
              public views and its first active business process flow. Nothing is written to the environment.
            </Text>
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={onClose}>Cancel</Button>
            <Button
              appearance="primary"
              disabled={!selected || forms === null}
              onClick={() => importTable(selected!, formId)}
            >
              Import
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
