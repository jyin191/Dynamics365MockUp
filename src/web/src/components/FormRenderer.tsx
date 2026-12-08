import { useState } from "react";
import {
  Button, Input, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Popover, PopoverSurface, PopoverTrigger, Tab, TabList,
  Text, Title3, Avatar, makeStyles, tokens, mergeClasses,
} from "@fluentui/react-components";
import { Add16Regular, Checkmark12Filled, ChevronDown12Regular, ChevronLeft20Regular, ChevronRight20Regular } from "@fluentui/react-icons";
import { wideTypes, type FormSpec } from "../schema/spec";
import { getRelated } from "../schema/defaults";
import { FieldControl } from "./FieldControl";
import { Subgrid } from "./FormComponents";
import { InlineText } from "./InlineText";
import { iconFor } from "./icons";
import { isImageUrl } from "../editing/image";
import { inferType } from "../infer/inferType";
import { sampleValue } from "../infer/sampleData";
import {
  addBpf, addListItem, addSection, addTab, insertField, moveField, moveListItem, moveSection, moveTab, newField,
  patchSpec, updateField, updateListItem,
  type DropTarget, type Selection,
} from "../editing/ops";
import { clearDrag, getDrag, startDrag, useReorder } from "../editing/dnd";

const useStyles = makeStyles({
  tableIcon: {
    width: "40px", height: "40px", borderRadius: "4px", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
    backgroundColor: tokens.colorBrandBackground, color: tokens.colorNeutralForegroundOnBrand,
  },
  tableImage: { backgroundColor: "transparent" },
  root: { display: "flex", flexDirection: "column", height: "100%", backgroundColor: tokens.colorNeutralBackground2 },
  header: {
    backgroundColor: tokens.colorNeutralBackground1,
    padding: "12px 24px 0",
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  titleRow: { display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" },
  headerFields: { display: "flex", gap: "16px", marginLeft: "auto", alignItems: "center" },
  headerField: { display: "flex", flexDirection: "column", padding: "2px 8px", borderRadius: "2px", minWidth: "90px" },
  muted: { color: tokens.colorNeutralForeground3 },
  tabRow: { display: "flex", alignItems: "center" },
  bpf: {
    display: "flex", alignItems: "center", gap: "12px", padding: "6px 16px",
    backgroundColor: tokens.colorNeutralBackground1, borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    minHeight: "48px",
  },
  bpfInfo: { display: "flex", flexDirection: "column", padding: "2px 8px", borderRadius: "2px", minWidth: "140px", flexShrink: 0 },
  bpfTrack: { flex: 1, display: "flex", alignItems: "center", minWidth: 0 },
  stage: { display: "flex", alignItems: "center", gap: "8px", padding: "4px 6px", borderRadius: "2px", flexShrink: 0 },
  clickable: { cursor: "pointer", ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover } },
  dot: {
    width: "20px", height: "20px", borderRadius: "50%", boxSizing: "border-box", display: "flex", alignItems: "center",
    justifyContent: "center", border: `2px solid ${tokens.colorNeutralStroke1}`, backgroundColor: tokens.colorNeutralBackground1,
    flexShrink: 0,
  },
  dotDone: { backgroundColor: tokens.colorBrandBackground, border: `2px solid ${tokens.colorBrandBackground}`, color: tokens.colorNeutralForegroundOnBrand },
  dotActive: { border: `2px solid ${tokens.colorBrandBackground}`, backgroundColor: tokens.colorBrandBackground },
  dotInner: { width: "8px", height: "8px", borderRadius: "50%", backgroundColor: tokens.colorNeutralBackground1 },
  line: { flex: 1, minWidth: "16px", height: "2px", backgroundColor: tokens.colorNeutralStroke2 },
  lineDone: { backgroundColor: tokens.colorBrandBackground },
  body: { flex: 1, overflow: "auto", padding: "16px 24px" },
  section: {
    backgroundColor: tokens.colorNeutralBackground1,
    borderRadius: "4px",
    padding: "12px 16px 16px",
    marginBottom: "16px",
    boxShadow: tokens.shadow2,
    outline: "2px solid transparent",
  },
  sectionTitle: {
    fontWeight: tokens.fontWeightSemibold,
    paddingBottom: "6px",
    marginBottom: "10px",
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  empty: { color: tokens.colorNeutralForeground3, fontStyle: "italic" },
  cell: { borderRadius: "2px", outline: "2px solid transparent", borderTop: "2px solid transparent" },
  editable: { cursor: "grab", ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover } },
  selected: { outline: `2px solid ${tokens.colorBrandStroke1}`, backgroundColor: tokens.colorBrandBackground2 },
  dropBefore: { borderTop: `2px solid ${tokens.colorBrandStroke1}` },
  sectionDrop: { outline: `2px dashed ${tokens.colorBrandStroke1}` },
  over: { boxShadow: `inset 0 0 0 2px ${tokens.colorBrandStroke1}` },
});

type Props = {
  spec: FormSpec;
  editable?: boolean;
  selection?: Selection;
  onSelect?: (s: Selection) => void;
  onChange?: (spec: FormSpec) => void;
  recordTitle?: string;
  // Opens a record from a subgrid row (outside edit mode).
  onOpenRecord?: (table: string, row: number, title: string) => void;
};

const RELATED = "__related";
const REL_OPEN = "__relatedOpen";

export function FormRenderer({ spec, editable = false, selection = null, onSelect, onChange, recordTitle, onOpenRecord }: Props) {
  const s = useStyles();
  const [tabIdx, setTabIdx] = useState(0);
  const [over, setOver] = useState<string | null>(null);
  const [openStage, setOpenStage] = useState<number | null>(null);
  const [relatedPick, setRelatedPick] = useState<string | null>(null);
  const [showRelated, setShowRelated] = useState(false);
  const related = getRelated(spec);
  const viewingRelated = showRelated && !!relatedPick && related.includes(relatedPick);

  const t = Math.min(tabIdx, spec.tabs.length - 1);
  const current = spec.tabs[t];
  const stages = spec.stages ?? [];
  const activeStage = Math.min(spec.activeStage ?? 1, stages.length - 1);
  const change = (next: FormSpec) => onChange?.(next);
  const select = (sel: Selection) => onSelect?.(sel);
  const pick = (sel: Selection) => (e: React.MouseEvent) => { e.stopPropagation(); if (editable) select(sel); };
  const is = (kind: string, i?: number) => selection?.kind === kind && (i === undefined || (selection as { i: number }).i === i);

  const tabDnd = useReorder("tabs", editable, (from, to) => { change(moveTab(spec, from, to)); setTabIdx(to); select({ kind: "tab", t: to }); });
  const sectionDnd = useReorder("sections", editable, (from, to) => { change(moveSection(spec, t, from, to)); select({ kind: "section", t, s: to }); }, t);
  const headerDnd = useReorder("headerFields", editable, (from, to) => { change(moveListItem(spec, "headerFields", from, to)); select({ kind: "header", i: to }); });
  const stageDnd = useReorder("stages", editable, (from, to) => { change(moveListItem(spec, "stages", from, to)); select({ kind: "stage", i: to }); });

  const isSelected = (si: number, fi?: number) =>
    selection?.kind === "field" ? fi !== undefined && selection.t === t && selection.s === si && selection.f === fi
    : selection?.kind === "section" ? fi === undefined && selection.t === t && selection.s === si
    : false;

  const fieldDragging = () => { const d = getDrag(); return d?.kind === "field" || d?.kind === "newField"; };

  const dropField = (e: React.DragEvent, to: DropTarget) => {
    const d = getDrag();
    if (!d || (d.kind !== "field" && d.kind !== "newField")) return;
    e.preventDefault();
    e.stopPropagation();
    setOver(null);
    clearDrag();
    if (d.kind === "field") {
      change(moveField(spec, d.from, to));
      select({ kind: "field", t: to.t, s: to.s, f: Math.max(0, d.from.t === to.t && d.from.s === to.s && d.from.f < to.index ? to.index - 1 : to.index) });
    } else {
      change(insertField(spec, to, newField(d.type)));
      select({ kind: "field", t: to.t, s: to.s, f: to.index });
    }
  };

  const allowFieldDrop = (e: React.DragEvent, key: string) => {
    if (!editable || !fieldDragging()) return;
    e.preventDefault();
    e.stopPropagation();
    if (over !== key) setOver(key);
  };

  const headerFields = spec.headerFields ?? [];
  const title = (!editable && recordTitle) || spec.title;
  const openFrom = (table: string) => onOpenRecord && !editable ? (r: number, v: string) => onOpenRecord(table, r, v) : undefined;

  return (
    <div className={s.root} onClick={() => select(null)}>
      <div className={s.header}>
        <div className={s.titleRow}>
          {spec.icon
            ? <span className={mergeClasses(s.tableIcon, isImageUrl(spec.icon) && s.tableImage)}>{iconFor(spec.icon, spec.entityDisplayName, "flash", 28)}</span>
            : <Avatar name={title} color="colorful" size={40} shape="square" />}
          <div
            className={mergeClasses(editable && s.editable, is("title") && s.selected)}
            style={{ padding: "2px 6px", borderRadius: 2, cursor: editable ? "pointer" : undefined }}
            onClick={pick({ kind: "title" })}
          >
            <Title3 block>
              <InlineText value={title} editable={editable} onCommit={(title) => change(patchSpec(spec, { title }))} />
            </Title3>
            <Text className={s.muted} size={200}>{spec.subtitle ?? spec.entityDisplayName}</Text>
          </div>
          <div className={s.headerFields}>
            {headerFields.map((f, i) => (
              <div
                key={i}
                {...headerDnd.bind(i)}
                className={mergeClasses(s.headerField, editable && s.editable, is("header", i) && s.selected, headerDnd.isOver(i) && s.over)}
                onClick={pick({ kind: "header", i })}
              >
                <Text weight="semibold" size={300}>{sampleValue(f, inferType(f))}</Text>
                <Text className={s.muted} size={200}>
                  <InlineText value={f.label} editable={editable} onCommit={(label) => change(updateListItem(spec, "headerFields", i, { label }))} />
                </Text>
              </div>
            ))}
            {editable && headerFields.length < 4 && (
              <Button
                size="small" appearance="subtle" icon={<Add16Regular />} title="Add header field"
                onClick={(e) => { e.stopPropagation(); change(addListItem(spec, "headerFields", { label: "New field" })); select({ kind: "header", i: headerFields.length }); }}
              />
            )}
          </div>
        </div>
        <div className={s.tabRow}>
          <TabList
            selectedValue={viewingRelated ? REL_OPEN : String(t)}
            onTabSelect={(_, d) => {
              if (d.value === RELATED) { if (editable) select({ kind: "related" }); return; }
              if (d.value === REL_OPEN) { setShowRelated(true); return; }
              setShowRelated(false);
              setTabIdx(Number(d.value));
              if (editable) select({ kind: "tab", t: Number(d.value) });
            }}
          >
            {spec.tabs.map((tab, i) => (
              <Tab
                key={i}
                value={String(i)}
                {...tabDnd.bind(i)}
                className={tabDnd.isOver(i) ? s.over : undefined}
                onClick={(e) => e.stopPropagation()}
              >
                {tab.name}
              </Tab>
            ))}
            {/* An opened related table sits before Related, which always stays last. */}
            {relatedPick && related.includes(relatedPick) && (
              <Tab value={REL_OPEN} onClick={(e) => e.stopPropagation()}>{relatedPick}</Tab>
            )}
            {(related.length > 0 || editable) && (
              <Menu positioning="below-start">
                <MenuTrigger disableButtonEnhancement>
                  <Tab
                    value={RELATED}
                    className={mergeClasses(is("related") && s.selected)}
                    style={related.length === 0 ? { opacity: 0.45 } : undefined}
                    title={related.length === 0 ? "Hidden in preview. Select it and tick “Show Related tab”." : undefined}
                    onClick={(e) => e.stopPropagation()}
                  >
                    Related <ChevronDown12Regular style={{ verticalAlign: "middle" }} />
                  </Tab>
                </MenuTrigger>
                <MenuPopover style={related.length === 0 ? { display: "none" } : undefined}>
                  <MenuList>
                    {related.map((r) => (
                      <MenuItem key={r} onClick={() => { setRelatedPick(r); setShowRelated(true); }}>{r}</MenuItem>
                    ))}
                  </MenuList>
                </MenuPopover>
              </Menu>
            )}
          </TabList>
          {editable && (
            <Button
              size="small" appearance="subtle" icon={<Add16Regular />} title="Add tab"
              onClick={(e) => { e.stopPropagation(); change(addTab(spec)); setTabIdx(spec.tabs.length); select({ kind: "tab", t: spec.tabs.length }); }}
            />
          )}
        </div>
      </div>

      {stages.length > 0 ? (
        <div className={s.bpf}>
          <Button size="small" appearance="subtle" icon={<ChevronLeft20Regular />} aria-label="Collapse process" onClick={(e) => e.stopPropagation()} />
          <div
            className={mergeClasses(s.bpfInfo, editable && s.editable, is("bpf") && s.selected)}
            onClick={pick({ kind: "bpf" })}
          >
            <Text weight="semibold" size={300}>{spec.processName ?? "Business process flow"}</Text>
            <Text className={s.muted} size={200}>Active for 12 days</Text>
          </div>
          <div className={s.bpfTrack}>
            {stages.map((st, i) => {
              const done = i < activeStage;
              const active = i === activeStage;
              return (
                <div key={i} style={{ display: "contents" }}>
                  {i > 0 && <div className={mergeClasses(s.line, i <= activeStage && s.lineDone)} />}
                  <Popover open={!editable && openStage === i} onOpenChange={(_, d) => setOpenStage(d.open ? i : null)} positioning="below-start">
                    <PopoverTrigger disableButtonEnhancement>
                      <div
                        {...stageDnd.bind(i)}
                        className={mergeClasses(s.stage, editable ? s.editable : s.clickable, is("stage", i) && s.selected, stageDnd.isOver(i) && s.over)}
                        onClick={pick({ kind: "stage", i })}
                      >
                        <span className={mergeClasses(s.dot, done && s.dotDone, active && s.dotActive)}>
                          {done ? <Checkmark12Filled /> : active ? <span className={s.dotInner} /> : null}
                        </span>
                        <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.2 }}>
                          <Text size={300} weight={active ? "semibold" : "regular"}>
                            <InlineText value={st.name} editable={editable} onCommit={(name) => change(updateListItem(spec, "stages", i, { name }))} />
                          </Text>
                          {active && <Text size={200} className={s.muted}>(12 D)</Text>}
                        </div>
                      </div>
                    </PopoverTrigger>
                    <PopoverSurface style={{ minWidth: 260, padding: 12 }}>
                      <Text weight="semibold" block>{st.name}</Text>
                      <Text size={200} className={s.muted} block style={{ marginBottom: 8 }}>
                        {active ? "Active for 12 days" : done ? "Completed" : "Not started"}
                      </Text>
                      {(st.fields ?? []).map((label, k) => (
                        <div key={k} style={{ marginBottom: 6 }}>
                          <Text size={200} className={s.muted} block>{label}</Text>
                          <Input appearance="underline" readOnly value={sampleValue({ label }, inferType({ label }))} style={{ width: "100%" }} />
                        </div>
                      ))}
                      {!active && (
                        <Button
                          size="small" appearance="primary" style={{ marginTop: 8 }}
                          onClick={() => { change(patchSpec(spec, { activeStage: i })); setOpenStage(null); }}
                        >
                          Set Active
                        </Button>
                      )}
                    </PopoverSurface>
                  </Popover>
                </div>
              );
            })}
            {editable && (
              <Button
                size="small" appearance="subtle" icon={<Add16Regular />} title="Add stage" style={{ marginLeft: 8 }}
                onClick={(e) => { e.stopPropagation(); change(addListItem(spec, "stages", { name: "New stage" })); select({ kind: "stage", i: stages.length }); }}
              />
            )}
          </div>
          <Button size="small" appearance="subtle" icon={<ChevronRight20Regular />} iconPosition="after" onClick={(e) => { e.stopPropagation(); if (activeStage < stages.length - 1) change(patchSpec(spec, { activeStage: activeStage + 1 })); }}>
            Next Stage
          </Button>
        </div>
      ) : (
        editable && (
          <div className={s.bpf} style={{ minHeight: 0, padding: "4px 24px" }}>
            <Button size="small" appearance="subtle" icon={<Add16Regular />} onClick={(e) => { e.stopPropagation(); change(addBpf(spec)); select({ kind: "bpf" }); }}>
              Add business process flow
            </Button>
          </div>
        )
      )}

      <div className={s.body}>
        {viewingRelated ? (
          <div className={s.section}>
            <Subgrid field={{ label: relatedPick! }} full onOpen={openFrom(relatedPick!)} />
          </div>
        ) : current.sections.map((sec, si) => {
          const sd = sectionDnd.bind(si);
          return (
            <div
              key={si}
              className={mergeClasses(s.section, isSelected(si) && s.selected, over === `s${si}` && s.sectionDrop, sectionDnd.isOver(si) && s.over)}
              onClick={(e) => { e.stopPropagation(); if (editable) select({ kind: "section", t, s: si }); }}
              onDragOver={(e) => { sd.onDragOver(e); allowFieldDrop(e, `s${si}`); }}
              onDragLeave={sd.onDragLeave}
              onDrop={(e) => { sd.onDrop(e); dropField(e, { t, s: si, index: sec.fields.length }); }}
            >
              <div
                className={mergeClasses(s.sectionTitle, editable && s.editable)}
                title={editable ? "Drag to reorder section" : undefined}
                draggable={editable}
                onDragStart={sd.onDragStart}
                onDragEnd={sd.onDragEnd}
              >
                {sec.name}
              </div>
              {sec.fields.length === 0 ? (
                <Text className={s.empty}>{editable ? "Drop fields here." : "No fields in this section."}</Text>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: `repeat(${sec.columns}, 1fr)`, columnGap: 32, rowGap: 4 }}>
                  {sec.fields.map((f, fi) => (
                    <div
                      key={fi}
                      style={wideTypes.includes(inferType(f)) ? { gridColumn: "1 / -1" } : undefined}
                      className={mergeClasses(s.cell, editable && s.editable, isSelected(si, fi) && s.selected, over === `f${si}-${fi}` && s.dropBefore)}
                      draggable={editable}
                      onDragStart={(e) => startDrag(e, { kind: "field", from: { t, s: si, f: fi } })}
                      onDragEnd={() => { clearDrag(); setOver(null); }}
                      onDragOver={(e) => allowFieldDrop(e, `f${si}-${fi}`)}
                      onDragLeave={() => setOver(null)}
                      onDrop={(e) => dropField(e, { t, s: si, index: fi })}
                      onClick={(e) => { e.stopPropagation(); if (editable) select({ kind: "field", t, s: si, f: fi }); }}
                    >
                      <FieldControl
                        field={f}
                        editable={editable}
                        sectionName={sec.name}
                        onOpen={inferType(f) === "subgrid" ? openFrom(f.label) : undefined}
                        onLabelChange={(label) => change(updateField(spec, { t, s: si, f: fi }, { label }))}
                      />
                    </div>
                  ))}
                </div>
              )}
              {editable && (
                <Button
                  size="small" appearance="subtle" icon={<Add16Regular />} style={{ marginTop: 8 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    change(insertField(spec, { t, s: si, index: sec.fields.length }, newField("text")));
                    select({ kind: "field", t, s: si, f: sec.fields.length });
                  }}
                >
                  Field
                </Button>
              )}
            </div>
          );
        })}
        {editable && !viewingRelated && (
          <Button
            appearance="outline" icon={<Add16Regular />}
            onClick={(e) => { e.stopPropagation(); change(addSection(spec, t)); select({ kind: "section", t, s: current.sections.length }); }}
          >
            Section
          </Button>
        )}
      </div>
    </div>
  );
}
