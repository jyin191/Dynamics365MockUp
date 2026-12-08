import type { ReactElement } from "react";
import { Avatar, Button, Input, Text, makeStyles, tokens, mergeClasses } from "@fluentui/react-components";
import {
  Add16Regular, ArrowSync16Regular, CalendarLtr20Regular, Call20Regular, CheckmarkCircle20Regular, ChevronDown12Regular,
  Comment20Regular, Filter16Regular, Mail20Regular, MoreVertical16Regular, Note20Regular, Search16Regular,
} from "@fluentui/react-icons";
import type { Field, FieldType } from "../schema/spec";
import { singular } from "../schema/defaults";
import { parseColumn } from "../infer/columns";
import { defaultColumns, sampleCell, timelineEntries } from "../infer/sampleData";

const useStyles = makeStyles({
  box: { display: "flex", flexDirection: "column", gap: "6px", padding: "4px 0" },
  head: { display: "flex", alignItems: "center", gap: "4px", minHeight: "32px" },
  title: { fontWeight: tokens.fontWeightSemibold, fontSize: tokens.fontSizeBase300, marginRight: "auto" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: tokens.fontSizeBase200 },
  th: {
    textAlign: "left", fontWeight: tokens.fontWeightSemibold, padding: "6px 8px", whiteSpace: "nowrap",
    borderBottom: `1px solid ${tokens.colorNeutralStroke1}`, color: tokens.colorNeutralForeground2,
  },
  td: { padding: "8px", borderBottom: `1px solid ${tokens.colorNeutralStroke2}`, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "220px" },
  check: { width: "28px", padding: "6px 4px 6px 8px", borderBottom: `1px solid ${tokens.colorNeutralStroke2}` },
  circle: { display: "inline-block", width: "14px", height: "14px", borderRadius: "50%", border: `1px solid ${tokens.colorNeutralStroke1}`, verticalAlign: "middle" },
  link: { color: tokens.colorBrandForeground1, cursor: "pointer", ":hover": { textDecoration: "underline" } },
  rowHover: { ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover } },
  footer: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200, padding: "2px 8px" },
  empty: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200, padding: "16px 8px", textAlign: "center" },
  entry: { display: "flex", gap: "10px", padding: "10px 4px", borderBottom: `1px solid ${tokens.colorNeutralStroke2}` },
  entryIcon: {
    width: "32px", height: "32px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
    flexShrink: 0, color: "white",
  },
  entryBody: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
  muted: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
});

type GridProps = {
  columns: string[];
  rows: number;
  // Name shown in the first cell of row 0, so the grid agrees with the record it opens.
  firstTitle?: string;
  onOpen?: (row: number, title: string) => void;
};

export function Grid({ columns, rows, firstTitle, onOpen }: GridProps) {
  const s = useStyles();
  const cols = columns.map(parseColumn);
  // Primary names for rows 1+, skipping the pinned row-0 title so it is not repeated.
  const names: string[] = [];
  if (firstTitle && cols[0]) {
    for (let k = 0; names.length < rows && k < rows + 10; k++) {
      const v = sampleCell(cols[0].label, cols[0].type, k);
      if (v !== firstTitle) names.push(v);
    }
  }
  const cell = (c: { label: string; type: FieldType }, i: number, r: number) =>
    i === 0 && firstTitle ? (r === 0 ? firstTitle : names[r - 1] ?? sampleCell(c.label, c.type, r)) : sampleCell(c.label, c.type, r);

  return (
    <>
      <table className={s.table}>
        <thead>
          <tr>
            <th className={mergeClasses(s.th, s.check)}><span className={s.circle} /></th>
            {cols.map((c, i) => (
              <th key={i} className={s.th}>
                {c.label} <ChevronDown12Regular style={{ verticalAlign: "middle", marginLeft: 2 }} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r} className={s.rowHover}>
              <td className={s.check}><span className={s.circle} /></td>
              {cols.map((c, i) => {
                const v = cell(c, i, r);
                const open = i === 0 && onOpen ? (e: React.MouseEvent) => { e.stopPropagation(); onOpen(r, v); } : undefined;
                return (
                  <td key={i} className={s.td} title={v}>
                    {i === 0 || c.type === "lookup" ? <span className={s.link} onClick={open} data-open-row={open ? r : undefined}>{v}</span> : v}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {rows === 0 ? <div className={s.empty}>No data available.</div> : <div className={s.footer}>1 - {rows} of {rows}</div>}
    </>
  );
}

export function Subgrid({ field, full, hideTitle, onOpen }: { field: Field; full?: boolean; hideTitle?: boolean; onOpen?: GridProps["onOpen"] }) {
  const s = useStyles();
  const own = (field.options ?? []).filter((c) => c.trim());
  const columns = own.length ? own : defaultColumns(field.label);
  const rows = field.rows ?? (full ? 5 : 3);
  const one = singular(field.label);

  return (
    <div className={s.box}>
      <div className={s.head}>
        <span className={s.title}>{hideTitle ? "" : field.label}</span>
        {full && <Input size="small" placeholder="Search this view" contentAfter={<Search16Regular />} style={{ width: 200 }} />}
        <Button size="small" appearance="subtle" icon={<Add16Regular />}>New {one}</Button>
        {full && <Button size="small" appearance="subtle" icon={<ArrowSync16Regular />}>Refresh</Button>}
        <Button size="small" appearance="subtle" icon={<MoreVertical16Regular />} aria-label="More commands" />
      </div>
      <Grid columns={columns} rows={rows} onOpen={onOpen} />
    </div>
  );
}

const kinds: Record<string, { icon: ReactElement; color: string; label: string; verb: string }> = {
  note: { icon: <Note20Regular />, color: "#8764b8", label: "Note", verb: "Note modified by" },
  email: { icon: <Mail20Regular />, color: "#0078d4", label: "Email", verb: "Email from" },
  phone: { icon: <Call20Regular />, color: "#038387", label: "Phone Call", verb: "Phone Call from" },
  task: { icon: <CheckmarkCircle20Regular />, color: "#ca5010", label: "Task", verb: "Task modified by" },
  appointment: { icon: <CalendarLtr20Regular />, color: "#498205", label: "Appointment", verb: "Appointment from" },
  post: { icon: <Comment20Regular />, color: "#69797e", label: "Post", verb: "Auto-post on" },
};

export function Timeline({ field, hideTitle }: { field: Field; hideTitle?: boolean }) {
  const s = useStyles();
  const entries = timelineEntries(field);

  return (
    <div className={s.box}>
      <div className={s.head}>
        <span className={s.title}>{hideTitle ? "" : field.label}</span>
        <Button size="small" appearance="subtle" icon={<Add16Regular />} aria-label="Create a timeline record" />
        <Button size="small" appearance="subtle" icon={<Filter16Regular />} aria-label="Filter" />
        <Button size="small" appearance="subtle" icon={<MoreVertical16Regular />} aria-label="More commands" />
      </div>
      <Input size="small" placeholder="Search timeline" contentAfter={<Search16Regular />} />
      <Input size="small" appearance="filled-darker" placeholder="Enter a note..." />
      <div>
        {entries.map((e, i) => {
          const k = kinds[e.kind] ?? kinds.note;
          return (
            <div key={i} className={s.entry}>
              <div className={s.entryIcon} style={{ backgroundColor: k.color }}>{k.icon}</div>
              <div className={s.entryBody}>
                <div style={{ display: "flex", gap: 8 }}>
                  <span className={s.muted} style={{ flex: 1 }}>{k.verb} <span className={s.link}>{e.by}</span></span>
                  <span className={s.muted}>{e.when}</span>
                </div>
                <Text weight="semibold" size={300}>{e.subject}</Text>
                {e.kind === "task" && <span className={s.muted}>Active · Due 12/{String(10 + i).padStart(2, "0")}/2026</span>}
                {e.kind === "post" && <span className={s.muted}><Avatar size={16} name={e.by} /> {e.by} commented</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
