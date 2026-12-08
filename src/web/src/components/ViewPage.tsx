import {
  Button, Input, Menu, MenuItem, MenuItemRadio, MenuList, MenuPopover, MenuTrigger, makeStyles, mergeClasses, tokens,
} from "@fluentui/react-components";
import { Add16Regular, ChevronDown16Regular, Search16Regular } from "@fluentui/react-icons";
import type { FormSpec } from "../schema/spec";
import { getViews } from "../schema/defaults";
import { addView, updateView, type Selection } from "../editing/ops";
import { viewColumns } from "../model/tables";
import { Grid } from "./FormComponents";
import { InlineText } from "./InlineText";

const useStyles = makeStyles({
  root: { height: "100%", overflow: "auto", backgroundColor: tokens.colorNeutralBackground2, padding: "12px 16px", boxSizing: "border-box" },
  card: { backgroundColor: tokens.colorNeutralBackground1, borderRadius: "4px", boxShadow: tokens.shadow2, padding: "8px 12px" },
  head: { display: "flex", alignItems: "center", gap: "8px", minHeight: "40px", marginBottom: "4px" },
  name: {
    display: "flex", alignItems: "center", gap: "4px", fontSize: tokens.fontSizeBase500, fontWeight: tokens.fontWeightSemibold,
    padding: "2px 6px", borderRadius: "4px", cursor: "pointer", ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
  },
  selected: { outline: `2px solid ${tokens.colorBrandStroke1}`, outlineOffset: "-2px", backgroundColor: tokens.colorBrandBackground2 },
});

type Props = {
  table: FormSpec;
  view: number;
  editable: boolean;
  selection: Selection;
  onSelect: (s: Selection) => void;
  onChange: (table: FormSpec) => void;
  onView: (i: number) => void;
  onOpen: (row: number, title: string) => void;
};

export function ViewPage({ table, view, editable, selection, onSelect, onChange, onView, onOpen }: Props) {
  const s = useStyles();
  const views = getViews(table);
  const i = Math.min(view, views.length - 1);
  const v = views[i];
  const selected = selection?.kind === "view";

  return (
    <div className={s.root}>
      <div className={s.card}>
        <div className={s.head}>
          <Menu>
            <MenuTrigger disableButtonEnhancement>
              <div
                className={mergeClasses(s.name, selected && s.selected)}
                onClick={(e) => { e.stopPropagation(); if (editable) onSelect({ kind: "view", i }); }}
                data-testid="view-name"
              >
                <InlineText value={v.name} editable={editable} onCommit={(name) => onChange(updateView(table, i, { name }))} />
                <ChevronDown16Regular />
              </div>
            </MenuTrigger>
            <MenuPopover>
              <MenuList
                checkedValues={{ view: [String(i)] }}
                onCheckedValueChange={(_, d) => { const n = Number(d.checkedItems[0]); onView(n); if (editable) onSelect({ kind: "view", i: n }); }}
              >
                {views.map((x, n) => <MenuItemRadio key={n} name="view" value={String(n)}>{x.name}</MenuItemRadio>)}
                {editable && (
                  <MenuItem
                    icon={<Add16Regular />}
                    onClick={() => { onChange(addView(table, "New view")); onView(views.length); onSelect({ kind: "view", i: views.length }); }}
                  >
                    New view
                  </MenuItem>
                )}
              </MenuList>
            </MenuPopover>
          </Menu>
          <div style={{ flex: 1 }} />
          <Input size="small" placeholder="Filter by keyword" contentAfter={<Search16Regular />} style={{ width: 220 }} />
          {editable && <Button size="small" appearance="subtle" onClick={(e) => { e.stopPropagation(); onSelect({ kind: "view", i }); }}>Edit columns</Button>}
        </div>
        <Grid columns={viewColumns(table, v)} rows={v.rows ?? 8} firstTitle={table.title} onOpen={onOpen} />
      </div>
    </div>
  );
}
