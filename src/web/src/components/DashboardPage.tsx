import {
  Button, Menu, MenuItem, MenuItemRadio, MenuList, MenuPopover, MenuTrigger, makeStyles, mergeClasses, tokens,
} from "@fluentui/react-components";
import { Add16Regular, ChevronDown16Regular, MoreHorizontal16Regular, ArrowExpand16Regular } from "@fluentui/react-icons";
import type { DashboardComponent, FormSpec } from "../schema/spec";
import { getDashboards, getViews } from "../schema/defaults";
import { addComponent, addDashboard, moveComponent, updateDashboard, type Selection } from "../editing/ops";
import { useReorder } from "../editing/dnd";
import { projectTable, refFor, viewColumns, type TableRef } from "../model/tables";
import { Chart } from "./Chart";
import { Grid } from "./FormComponents";
import { InlineText } from "./InlineText";

const useStyles = makeStyles({
  root: { height: "100%", overflow: "auto", backgroundColor: tokens.colorNeutralBackground2, padding: "12px 16px", boxSizing: "border-box" },
  head: { display: "flex", alignItems: "center", gap: "8px", minHeight: "40px", marginBottom: "8px" },
  name: {
    display: "flex", alignItems: "center", gap: "4px", fontSize: tokens.fontSizeBase500, fontWeight: tokens.fontWeightSemibold,
    padding: "2px 6px", borderRadius: "4px", cursor: "pointer", ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
  },
  grid: { display: "grid", gap: "12px" },
  card: {
    backgroundColor: tokens.colorNeutralBackground1, borderRadius: "4px", boxShadow: tokens.shadow2, padding: "8px 12px",
    display: "flex", flexDirection: "column", minWidth: 0, minHeight: "260px",
  },
  cardHead: { display: "flex", alignItems: "center", gap: "4px", minHeight: "32px", marginBottom: "4px" },
  cardTitle: { fontWeight: tokens.fontWeightSemibold, fontSize: tokens.fontSizeBase300, flex: 1, minWidth: 0 },
  editable: { cursor: "grab" },
  selected: { outline: `2px solid ${tokens.colorBrandStroke1}`, outlineOffset: "-2px" },
  selectedName: { outline: `2px solid ${tokens.colorBrandStroke1}`, outlineOffset: "-2px", backgroundColor: tokens.colorBrandBackground2 },
  over: { boxShadow: `inset 0 0 0 2px ${tokens.colorBrandStroke1}` },
});

type Props = {
  spec: FormSpec;
  d: number;
  editable: boolean;
  selection: Selection;
  onSelect: (s: Selection) => void;
  onChange: (spec: FormSpec) => void;
  onDashboard: (d: number) => void;
  onOpen: (table: TableRef, row: number, title: string) => void;
};

function ListCard({ spec, c, onOpen }: { spec: FormSpec; c: DashboardComponent; onOpen: Props["onOpen"] }) {
  const ref = refFor(spec, c.table || "Activities");
  const table = projectTable(spec, ref);
  return (
    <Grid
      columns={viewColumns(table, getViews(table)[0])}
      rows={c.rows ?? 5}
      firstTitle={table.title}
      onOpen={(r, title) => onOpen(ref, r, title)}
    />
  );
}

export function DashboardPage({ spec, d, editable, selection, onSelect, onChange, onDashboard, onOpen }: Props) {
  const s = useStyles();
  const dashboards = getDashboards(spec);
  const di = Math.min(d, dashboards.length - 1);
  const dash = dashboards[di];
  const comps = dash.components ?? [];
  const cols = dash.columns ?? 2;
  const dnd = useReorder("dashComps", editable, (from, to) => { onChange(moveComponent(spec, di, from, to)); onSelect({ kind: "dashComp", d: di, c: to }); });
  const pick = (sel: Selection) => (e: React.MouseEvent) => { e.stopPropagation(); if (editable) onSelect(sel); };
  const add = (c: DashboardComponent) => (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(addComponent(spec, di, c));
    onSelect({ kind: "dashComp", d: di, c: comps.length });
  };

  return (
    <div className={s.root}>
      <div className={s.head}>
        <Menu>
          <MenuTrigger disableButtonEnhancement>
            <div className={mergeClasses(s.name, selection?.kind === "dashboard" && s.selectedName)} onClick={pick({ kind: "dashboard", d: di })} data-testid="dashboard-name">
              <InlineText value={dash.name} editable={editable} onCommit={(name) => onChange(updateDashboard(spec, di, { name }))} />
              <ChevronDown16Regular />
            </div>
          </MenuTrigger>
          <MenuPopover>
            <MenuList
              checkedValues={{ dash: [String(di)] }}
              onCheckedValueChange={(_, x) => { const n = Number(x.checkedItems[0]); onDashboard(n); if (editable) onSelect({ kind: "dashboard", d: n }); }}
            >
              {dashboards.map((x, n) => <MenuItemRadio key={n} name="dash" value={String(n)}>{x.name}</MenuItemRadio>)}
              {editable && (
                <MenuItem
                  icon={<Add16Regular />}
                  onClick={() => { onChange(addDashboard(spec)); onDashboard(dashboards.length); onSelect({ kind: "dashboard", d: dashboards.length }); }}
                >
                  New dashboard
                </MenuItem>
              )}
            </MenuList>
          </MenuPopover>
        </Menu>
        <div style={{ flex: 1 }} />
        {editable && (
          <>
            <Button size="small" appearance="subtle" icon={<Add16Regular />} onClick={add({ title: "New chart", chart: "column" })}>Chart</Button>
            <Button size="small" appearance="subtle" icon={<Add16Regular />} onClick={add({ title: "New list", type: "list", table: "Activities" })}>List</Button>
          </>
        )}
      </div>
      <div className={s.grid} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {comps.map((c, i) => (
          <div
            key={i}
            {...dnd.bind(i)}
            className={mergeClasses(s.card, editable && s.editable, selection?.kind === "dashComp" && selection.c === i && s.selected, dnd.isOver(i) && s.over)}
            onClick={pick({ kind: "dashComp", d: di, c: i })}
          >
            <div className={s.cardHead}>
              <span className={s.cardTitle}>{c.title}</span>
              <Button size="small" appearance="subtle" icon={<ArrowExpand16Regular />} aria-label="Expand" />
              <Button size="small" appearance="subtle" icon={<MoreHorizontal16Regular />} aria-label="More" />
            </div>
            {c.type === "list" ? <ListCard spec={spec} c={c} onOpen={onOpen} /> : <Chart c={c} />}
          </div>
        ))}
      </div>
    </div>
  );
}
