import { useEffect, useState } from "react";
import {
  Avatar, Button, Dropdown, Input, Option, Popover, PopoverSurface, PopoverTrigger, Textarea, makeStyles, tokens, Text,
} from "@fluentui/react-components";
import {
  Search16Regular, CalendarLtr16Regular, ChevronDown16Regular, LockClosed16Regular,
  Mail16Regular, Call16Regular, Globe16Regular, Add16Regular,
} from "@fluentui/react-icons";
import type { Field } from "../schema/spec";
import { inferType } from "../infer/inferType";
import { choiceOptions, sampleValue } from "../infer/sampleData";
import { Subgrid, Timeline } from "./FormComponents";

const useStyles = makeStyles({
  row: {
    display: "grid",
    gridTemplateColumns: "140px 1fr",
    alignItems: "center",
    columnGap: "8px",
    minHeight: "32px",
  },
  rowTop: { alignItems: "start" },
  label: { color: tokens.colorNeutralForeground2, fontSize: tokens.fontSizeBase200, display: "flex", gap: "2px" },
  required: { color: tokens.colorPaletteRedForeground1 },
  input: { width: "100%", minWidth: 0 },
  muted: { color: tokens.colorNeutralForeground3 },
  lookup: {
    display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: "32px", padding: "0 8px",
    borderBottom: `1px solid ${tokens.colorNeutralStroke1}`, color: tokens.colorBrandForeground1, cursor: "pointer",
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
  },
  lookupText: { color: tokens.colorBrandForeground1, textDecoration: "underline", textDecorationColor: "transparent", ":hover": { textDecorationColor: "currentColor" } },
  lookupRow: {
    display: "flex", alignItems: "center", gap: "8px", padding: "6px 8px", cursor: "pointer", borderRadius: "4px",
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
  },
});

export function FieldControl({ field, editable, onLabelChange, sectionName, onOpen }: {
  field: Field;
  onOpen?: (row: number, title: string) => void;
  editable?: boolean;
  onLabelChange?: (label: string) => void;
  sectionName?: string;
}) {
  const s = useStyles();
  const [editingLabel, setEditingLabel] = useState(false);
  const [picked, setPicked] = useState<string | undefined>();
  const [lookupOpen, setLookupOpen] = useState(false);
  const type = inferType(field);
  const options = choiceOptions(field, type);
  const baseValue = sampleValue(field, type);
  const optionsKey = (field.options ?? []).join("|");
  useEffect(() => setPicked(undefined), [baseValue, optionsKey]);
  const value = baseValue;
  const shown = picked ?? baseValue;
  const multiline = type === "multiline";
  // In edit mode the whole row acts as a drag handle, so inner inputs must not capture the mouse.
  const inert = editable ? { pointerEvents: "none" as const } : undefined;

  const icon =
    field.locked ? <LockClosed16Regular /> :
    type === "lookup" ? <Search16Regular /> :
    type === "date" || type === "datetime" ? <CalendarLtr16Regular /> :
    type === "choice" || type === "twoOptions" ? <ChevronDown16Regular /> :
    type === "email" ? <Mail16Regular /> :
    type === "phone" ? <Call16Regular /> :
    type === "url" ? <Globe16Regular /> : null;

  const commit = (v: string) => {
    setEditingLabel(false);
    if (v.trim() && v !== field.label) onLabelChange?.(v.trim());
  };

  if (type === "subgrid" || type === "timeline") {
    // Avoid repeating the title when the section is already named after the component.
    const hideTitle = sectionName?.trim().toLowerCase() === field.label.trim().toLowerCase();
    return (
      <div style={inert}>
        {type === "subgrid" ? <Subgrid field={field} hideTitle={hideTitle} onOpen={onOpen} /> : <Timeline field={field} hideTitle={hideTitle} />}
      </div>
    );
  }

  if (type === "button") {
    return (
      <div className={s.row} style={{ gridTemplateColumns: "140px auto", justifyContent: "start" }}>
        <span />
        <div
          style={{ display: "flex", ...inert }}
          onDoubleClick={editable ? (e) => { e.stopPropagation(); setEditingLabel(true); } : undefined}
        >
          {editingLabel ? (
            <Input
              size="small" autoFocus defaultValue={field.label}
              style={{ pointerEvents: "auto" }}
              onBlur={(e) => commit(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
                if (e.key === "Escape") setEditingLabel(false);
                e.stopPropagation();
              }}
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <Button appearance="secondary" disabled={field.locked}>{field.label}</Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`${s.row} ${multiline ? s.rowTop : ""}`}>
      <div
        className={s.label}
        title={`${field.label} (${type})`}
        onDoubleClick={editable ? (e) => { e.stopPropagation(); setEditingLabel(true); } : undefined}
      >
        {editingLabel ? (
          <Input
            size="small"
            autoFocus
            defaultValue={field.label}
            onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
              if (e.key === "Escape") setEditingLabel(false);
              e.stopPropagation();
            }}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <>
            <Text size={200}>{field.label}</Text>
            {field.required && <span className={s.required}>*</span>}
          </>
        )}
      </div>
      {multiline ? (
        <Textarea className={s.input} style={inert} appearance="filled-lighter" value={value} readOnly rows={3} resize="none" />
      ) : type === "choice" || type === "twoOptions" ? (
        <Dropdown
          className={s.input}
          style={inert}
          appearance="underline"
          disabled={field.locked}
          value={shown}
          selectedOptions={[shown]}
          onOptionSelect={(_, d) => setPicked(d.optionValue)}
        >
          {options.map((o) => <Option key={o} value={o}>{o}</Option>)}
        </Dropdown>
      ) : type === "lookup" ? (
        <Popover open={lookupOpen && !editable && !field.locked} onOpenChange={(_, d) => setLookupOpen(d.open)} positioning="below-start">
          <PopoverTrigger disableButtonEnhancement>
            <div className={s.lookup} style={inert}>
              <span className={s.lookupText}>{shown}</span>
              <Search16Regular />
            </div>
          </PopoverTrigger>
          <PopoverSurface style={{ minWidth: 260, padding: 8 }}>
            <Input size="small" placeholder={`Look for ${field.label.toLowerCase()}`} contentAfter={<Search16Regular />} style={{ width: "100%" }} />
            <Text size={200} className={s.muted} block style={{ margin: "8px 0 4px" }}>Recent records</Text>
            {options.map((o) => (
              <div key={o} className={s.lookupRow} onClick={() => { setPicked(o); setLookupOpen(false); }}>
                <Avatar name={o} size={24} color="colorful" />
                <span className={s.lookupText}>{o}</span>
              </div>
            ))}
            <div className={s.lookupRow} style={{ borderTop: `1px solid ${tokens.colorNeutralStroke2}`, marginTop: 4 }} onClick={() => setLookupOpen(false)}>
              <Add16Regular /> <span>New {field.label.toLowerCase()}</span>
            </div>
          </PopoverSurface>
        </Popover>
      ) : (
        <Input
          className={s.input}
          style={inert}
          appearance="underline"
          value={value}
          readOnly
          disabled={field.locked}
          contentAfter={icon}
        />
      )}
    </div>
  );
}
