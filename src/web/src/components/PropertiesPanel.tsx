import { Button, Checkbox, Field as FluentField, Input, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Select, SpinButton, Text, Textarea, makeStyles, tokens } from "@fluentui/react-components";
import { ChevronDown16Regular, Delete20Regular, ImageAdd20Regular } from "@fluentui/react-icons";
import { chartKinds, fieldTypes, type Field, type FormSpec } from "../schema/spec";
import {
  DEFAULT_APP_NAME, DEFAULT_BRAND, DEFAULT_USER, activeAreaIndex, defaultRelated, getCommandList, getDashboards, getNav, getRelated,
  getViews, pluralName,
} from "../schema/defaults";
import { inferType } from "../infer/inferType";
import { defaultColumns } from "../infer/sampleData";
import {
  addArea, addBpf, moveArea, moveListItem, patchSpec, removeSelection, setActiveArea, updateArea, updateField, updateListItem,
  updateSection, updateTab, addComponent, addDashboard, moveComponent, moveView, updateComponent, updateDashboard, updateView,
  type Selection,
} from "../editing/ops";
import { startDrag } from "../editing/dnd";
import { iconFor, iconNames } from "./icons";
import { isImageUrl, pickImage } from "../editing/image";
import { DEFAULT_THEME, presetFor, themePresets } from "../schema/themes";
import { chartLabels } from "./Chart";
import { allTables, resolveNav, viewColumns } from "../model/tables";

const useStyles = makeStyles({
  root: {
    height: "100%", overflow: "auto", padding: "12px",
    backgroundColor: tokens.colorNeutralBackground1, borderLeft: `1px solid ${tokens.colorNeutralStroke2}`,
    display: "flex", flexDirection: "column", gap: "12px",
  },
  palette: { display: "flex", flexWrap: "wrap", gap: "6px" },
  chip: {
    padding: "4px 10px", border: `1px solid ${tokens.colorNeutralStroke1}`, borderRadius: "12px",
    fontSize: tokens.fontSizeBase200, cursor: "grab", backgroundColor: tokens.colorNeutralBackground2,
    userSelect: "none",
  },
  muted: { color: tokens.colorNeutralForeground3 },
  heading: { fontWeight: tokens.fontWeightSemibold },
  row: { display: "flex", gap: "6px" },
});

type Props = {
  spec: FormSpec;
  selection: Selection;
  onChange: (spec: FormSpec) => void;
  onSelect: (s: Selection) => void;
  connectedUser?: string | null;
  // The whole app spec (spec may be one table's projection) and table actions for the view editor.
  app?: FormSpec;
  table?: { main: boolean; generated: boolean; onDelete: () => void };
};

function FieldEditor({ field, onPatch }: { field: Field; onPatch: (p: Partial<Field>) => void }) {
  const type = inferType(field);
  const typeSelect = (
    <FluentField label="Type" hint={field.type ? undefined : `Auto: ${type}`}>
      <Select value={field.type ?? ""} onChange={(_, d) => onPatch({ type: (d.value || undefined) as Field["type"] })}>
        <option value="">(auto)</option>
        {fieldTypes.map((t) => <option key={t} value={t}>{t}</option>)}
      </Select>
    </FluentField>
  );

  if (type === "subgrid") {
    return (
      <>
        <FluentField label="Table (shown as the grid title)">
          <Input value={field.label} onChange={(_, d) => onPatch({ label: d.value })} />
        </FluentField>
        {typeSelect}
        <FluentField label="Columns" hint="One per line. Add a type in brackets if needed, e.g. Est. Revenue (currency). Empty = guessed from the table.">
          <Textarea
            rows={5}
            value={(field.options ?? defaultColumns(field.label)).join("\n")}
            onChange={(_, d) => onPatch({ options: d.value ? d.value.split("\n") : undefined })}
          />
        </FluentField>
        <FluentField label="Rows">
          <SpinButton min={0} max={20} value={field.rows ?? 3} onChange={(_, d) => {
            const v = d.value ?? Number(d.displayValue);
            if (Number.isFinite(v)) onPatch({ rows: Math.max(0, Math.min(20, v)) });
          }} />
        </FluentField>
      </>
    );
  }

  if (type === "timeline") {
    return (
      <>
        <FluentField label="Label">
          <Input value={field.label} onChange={(_, d) => onPatch({ label: d.value })} />
        </FluentField>
        {typeSelect}
        <FluentField label="Entries" hint="One per line as type: subject. Types: note, email, phone, task, appointment, post. Empty = sample activities.">
          <Textarea
            rows={6}
            value={(field.options ?? []).join("\n")}
            placeholder={"email: Proposal for Q1 2027\nphone: Follow-up call\nnote: Wants a demo"}
            onChange={(_, d) => onPatch({ options: d.value ? d.value.split("\n") : undefined })}
          />
        </FluentField>
      </>
    );
  }

  return (
    <>
      <FluentField label="Label">
        <Input value={field.label} onChange={(_, d) => onPatch({ label: d.value })} />
      </FluentField>
      {typeSelect}
      <Checkbox label="Required" checked={!!field.required} onChange={(_, d) => onPatch({ required: !!d.checked })} />
      <Checkbox label="Locked (read-only)" checked={!!field.locked} onChange={(_, d) => onPatch({ locked: !!d.checked })} />
      <FluentField label="Sample value" hint="Leave empty for generated data">
        <Input value={field.value ?? ""} onChange={(_, d) => onPatch({ value: d.value })} />
      </FluentField>
      {["choice", "twoOptions", "lookup"].includes(inferType(field)) && (
        <FluentField label={inferType(field) === "lookup" ? "Records in lookup" : "Options"} hint="One per line; the first is the default. Click the field in preview to try it.">
          <Textarea
            rows={4}
            value={(field.options ?? []).join("\n")}
            onChange={(_, d) => onPatch({ options: d.value ? d.value.split("\n") : undefined })}
          />
        </FluentField>
      )}
    </>
  );
}

// A built-in icon or an uploaded image (stored as a data URL).
function IconSelect({ value, onChange, label = "Icon", auto = "(auto)" }: {
  value?: string; onChange: (v: string | undefined) => void; label?: string; auto?: string;
}) {
  const custom = isImageUrl(value);
  return (
    <FluentField label={label}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ width: 24, height: 24, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          {value && iconFor(value, "")}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Select value={custom ? "__image" : value ?? ""} onChange={(_, d) => { if (d.value !== "__image") onChange(d.value || undefined); }}>
            <option value="">{auto}</option>
            {custom && <option value="__image">Uploaded image</option>}
            {iconNames.map((n) => <option key={n} value={n}>{n}</option>)}
          </Select>
        </div>
        <Button
          icon={<ImageAdd20Regular />} title="Upload an image" aria-label="Upload icon image"
          onClick={async () => { const v = await pickImage(48); if (v) onChange(v); }}
        />
      </div>
    </FluentField>
  );
}

// A text box with a dropdown of known targets; any typed name also works (new names become generated tables).
function TargetPicker({ value, options, placeholder, onChange }: {
  value: string; options: { value: string; text: string }[]; placeholder?: string; onChange: (v: string) => void;
}) {
  return (
    <Input
      value={value}
      placeholder={placeholder}
      onChange={(_, d) => onChange(d.value)}
      contentAfter={
        <Menu positioning="below-end">
          <MenuTrigger disableButtonEnhancement>
            <Button size="small" appearance="transparent" icon={<ChevronDown16Regular />} aria-label="Pick" />
          </MenuTrigger>
          <MenuPopover>
            <MenuList>
              {options.map((o) => <MenuItem key={o.value} onClick={() => onChange(o.value)}>{o.text}</MenuItem>)}
            </MenuList>
          </MenuPopover>
        </Menu>
      }
    />
  );
}

export function PropertiesPanel({ spec, selection, onChange, onSelect, connectedUser, app = spec, table }: Props) {
  const s = useStyles();
  const sel = selection;

  const remove = (label: string) => (
    <Button icon={<Delete20Regular />} onClick={() => { onChange(removeSelection(spec, sel)); onSelect(null); }}>{label}</Button>
  );

  const field = sel?.kind === "field" ? spec.tabs[sel.t]?.sections[sel.s]?.fields[sel.f] : undefined;
  const section = sel?.kind === "section" ? spec.tabs[sel.t]?.sections[sel.s] : undefined;
  const tab = sel?.kind === "tab" ? spec.tabs[sel.t] : undefined;
  const header = sel?.kind === "header" ? spec.headerFields?.[sel.i] : undefined;
  const nav = sel?.kind === "nav" ? getNav(spec)[sel.i] : undefined;
  const cmdList = sel?.kind === "command" ? sel.list ?? "commands" : "commands";
  const commands = getCommandList(spec, cmdList);
  const command = sel?.kind === "command" ? commands[sel.i] : undefined;
  const areas = spec.areas ?? [];
  const area = sel?.kind === "area" ? areas[sel.i] : undefined;
  const stages = spec.stages ?? [];
  const views = getViews(spec);
  const view = sel?.kind === "view" ? views[sel.i] : undefined;
  const dashboards = getDashboards(spec);
  const dash = sel?.kind === "dashboard" || sel?.kind === "dashComp" ? dashboards[sel.d] : undefined;
  const comp = sel?.kind === "dashComp" ? dash?.components?.[sel.c] : undefined;
  const tableOptions = allTables(app).map((t) => ({ value: t.pluralName, text: t.pluralName }));
  const navTargets = [
    ...getDashboards(app).map((x, i) => ({ value: i === 0 ? "dashboard" : `dashboard:${x.name}`, text: `Dashboard: ${x.name}` })),
    ...tableOptions,
  ];
  const resolved = nav ? resolveNav(app, nav) : null;
  const opens = !resolved ? "nothing" : resolved.kind === "dashboard" ? `dashboard "${getDashboards(app)[resolved.d]?.name}"` : `${resolved.table.pluralName} view`;

  return (
    <div className={s.root} onClick={(e) => e.stopPropagation()}>
      <div>
        <Text className={s.heading} block>Field types</Text>
        <Text size={200} className={s.muted} block style={{ marginBottom: 6 }}>Drag onto the form. “button” is a custom button; “subgrid” and “timeline” span the section.</Text>
        <div className={s.palette}>
          {fieldTypes.map((type) => (
            <div key={type} className={s.chip} draggable onDragStart={(e) => startDrag(e, { kind: "newField", type }, "copy")}>
              {type}
            </div>
          ))}
        </div>
      </div>

      {!sel && (
        <Text size={200} className={s.muted}>
          Click anything to edit it: the app name, navigation items, areas, ribbon buttons, title, header fields, process stages, tabs (including Related), sections or fields.
          Drag to reorder. Double-click a label to rename it in place.
          <br /><br />
          Navigation items open a view of their table (any name works; new tables get a generated form), or a dashboard. Click a row in a view to open the record's form.
        </Text>
      )}

      {sel?.kind === "app" && (
        <>
          <Text className={s.heading}>App</Text>
          <FluentField label="App name">
            <Input value={spec.appName ?? DEFAULT_APP_NAME} onChange={(_, d) => onChange(patchSpec(spec, { appName: d.value }))} />
          </FluentField>
          <FluentField label="Theme">
            <Select
              value={presetFor(spec.theme).key}
              onChange={(_, d) => onChange(patchSpec(spec, { theme: d.value === DEFAULT_THEME.key ? undefined : d.value }))}
            >
              {themePresets.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
            </Select>
          </FluentField>
        </>
      )}

      {sel?.kind === "brand" && (
        <>
          <Text className={s.heading}>Brand</Text>
          <FluentField label="Text">
            <Input value={spec.brandName ?? DEFAULT_BRAND} onChange={(_, d) => onChange(patchSpec(spec, { brandName: d.value }))} />
          </FluentField>
          <FluentField label="Logo" hint="Shown before the text in the top bar. PNG, JPG, GIF or SVG.">
            <div className={s.row}>
              {spec.logo && <img src={spec.logo} alt="Logo" style={{ height: 28, maxWidth: 96, objectFit: "contain", background: presetFor(spec.theme).bar, padding: 2, borderRadius: 2 }} />}
              <Button icon={<ImageAdd20Regular />} onClick={async () => { const logo = await pickImage(128); if (logo) onChange(patchSpec(spec, { logo })); }}>
                {spec.logo ? "Change" : "Upload"}
              </Button>
              {spec.logo && <Button icon={<Delete20Regular />} onClick={() => onChange(patchSpec(spec, { logo: undefined }))}>Remove</Button>}
            </div>
          </FluentField>
        </>
      )}

      {sel?.kind === "user" && (
        <>
          <Text className={s.heading}>Signed-in user</Text>
          <FluentField
            label="User name"
            hint={connectedUser ? `Leave empty to use the connected user (${connectedUser})` : "Leave empty for the default user"}
          >
            <Input
              value={spec.userName ?? ""}
              placeholder={connectedUser ?? DEFAULT_USER}
              onChange={(_, d) => onChange(patchSpec(spec, { userName: d.value }))}
            />
          </FluentField>
        </>
      )}

      {sel?.kind === "title" && (
        <>
          <Text className={s.heading}>Record</Text>
          <FluentField label="Title">
            <Input value={spec.title} onChange={(_, d) => onChange(patchSpec(spec, { title: d.value }))} />
          </FluentField>
          <FluentField label="Subtitle" hint="Defaults to the table name">
            <Input value={spec.subtitle ?? ""} onChange={(_, d) => onChange(patchSpec(spec, { subtitle: d.value }))} />
          </FluentField>
        </>
      )}

      {sel?.kind === "nav" && nav && (
        <>
          <Text className={s.heading}>{nav.group ? "Navigation group" : "Navigation item"}</Text>
          <FluentField label="Label">
            <Input value={nav.label} onChange={(_, d) => onChange(updateListItem(spec, "nav", sel.i, { label: d.value }))} />
          </FluentField>
          {!nav.group && (
            <>
              <IconSelect value={nav.icon} onChange={(icon) => onChange(updateListItem(spec, "nav", sel.i, { icon }))} />
              <FluentField label="Opens" hint={`Now opens: ${opens}. Leave empty to guess from the label. Use a table name, "dashboard" or "dashboard:Name".`}>
                <TargetPicker
                  value={nav.target ?? ""}
                  placeholder="(from label)"
                  options={navTargets}
                  onChange={(target) => onChange(updateListItem(spec, "nav", sel.i, { target }))}
                />
              </FluentField>
              <Checkbox
                label="Selected (current page)"
                checked={!!nav.active}
                onChange={(_, d) => {
                  const cleared = getNav(spec).reduce((acc, _n, i) => updateListItem(acc, "nav", i, { active: false }), spec);
                  onChange(updateListItem(cleared, "nav", sel.i, { active: !!d.checked }));
                }}
              />
            </>
          )}
          <div className={s.row}>
            <Button disabled={sel.i === 0} onClick={() => { onChange(moveListItem(spec, "nav", sel.i, sel.i - 1)); onSelect({ kind: "nav", i: sel.i - 1 }); }}>Move up</Button>
            <Button disabled={sel.i >= getNav(spec).length - 1} onClick={() => { onChange(moveListItem(spec, "nav", sel.i, sel.i + 1)); onSelect({ kind: "nav", i: sel.i + 1 }); }}>Move down</Button>
          </div>
          {remove("Delete")}
        </>
      )}

      {sel?.kind === "area" && area && (
        <>
          <Text className={s.heading}>Area</Text>
          <Text size={200} className={s.muted}>Each area has its own navigation. The left nav shows the current area; switch areas from the bottom of the nav.</Text>
          <FluentField label="Name">
            <Input value={area.name} onChange={(_, d) => onChange(updateArea(spec, sel.i, d.value))} />
          </FluentField>
          <Button disabled={activeAreaIndex(spec) === sel.i} onClick={() => onChange(setActiveArea(spec, sel.i))}>Make current area</Button>
          <div className={s.row}>
            <Button disabled={sel.i === 0} onClick={() => { onChange(moveArea(spec, sel.i, sel.i - 1)); onSelect({ kind: "area", i: sel.i - 1 }); }}>Move up</Button>
            <Button disabled={sel.i >= areas.length - 1} onClick={() => { onChange(moveArea(spec, sel.i, sel.i + 1)); onSelect({ kind: "area", i: sel.i + 1 }); }}>Move down</Button>
          </div>
          <Button onClick={() => { const next = addArea(spec); onChange(next); onSelect({ kind: "area", i: next.areas!.length - 1 }); }}>Add another area</Button>
          {remove(areas.length === 1 ? "Delete area (keep its navigation)" : "Delete area")}
        </>
      )}

      {sel?.kind === "related" && (
        <>
          <Text className={s.heading}>Related tab</Text>
          <Checkbox
            label="Show Related tab"
            checked={getRelated(spec).length > 0}
            onChange={(_, d) => onChange(patchSpec(spec, { related: d.checked ? undefined : [] }))}
          />
          <FluentField label="Related tables" hint="One per line. In preview, pick one from the Related menu to open its grid.">
            <Textarea
              rows={6}
              value={(spec.related ?? defaultRelated).join("\n")}
              onChange={(_, d) => onChange(patchSpec(spec, { related: d.value.split("\n") }))}
            />
          </FluentField>
        </>
      )}

      {sel?.kind === "command" && command && (
        <>
          <Text className={s.heading}>Ribbon button</Text>
          <Text size={200} className={s.muted}>
            {cmdList === "commands" ? `On the ${spec.entityDisplayName} form` : cmdList === "viewCommands" ? `On the ${pluralName(spec)} list` : "On every dashboard"}
          </Text>
          <FluentField label="Label">
            <Input value={command.label} onChange={(_, d) => onChange(updateListItem(spec, cmdList, sel.i, { label: d.value }))} />
          </FluentField>
          <IconSelect value={command.icon} onChange={(icon) => onChange(updateListItem(spec, cmdList, sel.i, { icon }))} />
          <div className={s.row}>
            <Button disabled={sel.i === 0} onClick={() => { onChange(moveListItem(spec, cmdList, sel.i, sel.i - 1)); onSelect({ ...sel, i: sel.i - 1 }); }}>Move left</Button>
            <Button disabled={sel.i >= commands.length - 1} onClick={() => { onChange(moveListItem(spec, cmdList, sel.i, sel.i + 1)); onSelect({ ...sel, i: sel.i + 1 }); }}>Move right</Button>
          </div>
          {remove("Delete button")}
        </>
      )}

      {sel?.kind === "header" && header && (
        <>
          <Text className={s.heading}>Header field</Text>
          <FieldEditor field={header} onPatch={(p) => onChange(updateListItem(spec, "headerFields", sel.i, p))} />
          {remove("Delete header field")}
        </>
      )}

      {sel?.kind === "bpf" && (
        <>
          <Text className={s.heading}>Business process flow</Text>
          <FluentField label="Process name">
            <Input value={spec.processName ?? ""} onChange={(_, d) => onChange(patchSpec(spec, { processName: d.value }))} />
          </FluentField>
          <FluentField label="Active stage">
            <Select value={String(Math.min(spec.activeStage ?? 1, stages.length - 1))} onChange={(_, d) => onChange(patchSpec(spec, { activeStage: Number(d.value) }))}>
              {stages.map((st, i) => <option key={i} value={i}>{st.name}</option>)}
            </Select>
          </FluentField>
          {stages.length === 0 && <Button onClick={() => onChange(addBpf(spec))}>Add process</Button>}
          {remove("Remove process")}
        </>
      )}

      {sel?.kind === "stage" && stages[sel.i] !== undefined && (
        <>
          <Text className={s.heading}>Stage</Text>
          <FluentField label="Name">
            <Input value={stages[sel.i].name} onChange={(_, d) => onChange(updateListItem(spec, "stages", sel.i, { name: d.value }))} />
          </FluentField>
          <FluentField label="Fields in flyout" hint="One per line; shown when the stage is clicked in preview">
            <Textarea
              rows={4}
              value={(stages[sel.i].fields ?? []).join("\n")}
              onChange={(_, d) => onChange(updateListItem(spec, "stages", sel.i, { fields: d.value ? d.value.split("\n") : undefined }))}
            />
          </FluentField>
          <Button onClick={() => onChange(patchSpec(spec, { activeStage: sel.i }))}>Make active stage</Button>
          <div className={s.row}>
            <Button disabled={sel.i === 0} onClick={() => { onChange(moveListItem(spec, "stages", sel.i, sel.i - 1)); onSelect({ kind: "stage", i: sel.i - 1 }); }}>Move left</Button>
            <Button disabled={sel.i >= stages.length - 1} onClick={() => { onChange(moveListItem(spec, "stages", sel.i, sel.i + 1)); onSelect({ kind: "stage", i: sel.i + 1 }); }}>Move right</Button>
          </div>
          {remove("Delete stage")}
        </>
      )}

      {sel?.kind === "field" && field && (
        <>
          <Text className={s.heading}>Field</Text>
          <FieldEditor field={field} onPatch={(p) => onChange(updateField(spec, sel, p))} />
          {remove("Delete field")}
        </>
      )}

      {sel?.kind === "section" && section && (
        <>
          <Text className={s.heading}>Section</Text>
          <FluentField label="Name">
            <Input value={section.name} onChange={(_, d) => onChange(updateSection(spec, sel.t, sel.s, { name: d.value }))} />
          </FluentField>
          <FluentField label="Columns">
            <Select value={String(section.columns)} onChange={(_, d) => onChange(updateSection(spec, sel.t, sel.s, { columns: Number(d.value) }))}>
              {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </FluentField>
          {remove("Delete section")}
        </>
      )}

      {sel?.kind === "tab" && tab && (
        <>
          <Text className={s.heading}>Tab</Text>
          <FluentField label="Name">
            <Input value={tab.name} onChange={(_, d) => onChange(updateTab(spec, sel.t, d.value))} />
          </FluentField>
          <Button icon={<Delete20Regular />} disabled={spec.tabs.length <= 1} onClick={() => { onChange(removeSelection(spec, sel)); onSelect(null); }}>Delete tab</Button>
        </>
      )}

      {sel?.kind === "view" && view && (
        <>
          <Text className={s.heading}>View</Text>
          <FluentField label="Name">
            <Input value={view.name} onChange={(_, d) => onChange(updateView(spec, sel.i, { name: d.value }))} />
          </FluentField>
          <FluentField label="Columns" hint="One per line, optionally with a type, e.g. Revenue (currency). Empty = the form's first fields.">
            <Textarea
              rows={6}
              value={(view.columns ?? viewColumns(spec, view)).join("\n")}
              onChange={(_, d) => onChange(updateView(spec, sel.i, { columns: d.value ? d.value.split("\n") : undefined }))}
            />
          </FluentField>
          <FluentField label="Rows">
            <SpinButton min={0} max={50} value={view.rows ?? 8} onChange={(_, d) => {
              const v = d.value ?? Number(d.displayValue);
              if (Number.isFinite(v)) onChange(updateView(spec, sel.i, { rows: Math.max(0, Math.min(50, v)) }));
            }} />
          </FluentField>
          <div className={s.row}>
            <Button disabled={sel.i === 0} onClick={() => { onChange(moveView(spec, sel.i, sel.i - 1)); onSelect({ kind: "view", i: sel.i - 1 }); }}>Move up</Button>
            <Button disabled={sel.i >= views.length - 1} onClick={() => { onChange(moveView(spec, sel.i, sel.i + 1)); onSelect({ kind: "view", i: sel.i + 1 }); }}>Move down</Button>
          </div>
          {views.length > 1 && remove("Delete view")}

          <Text className={s.heading} style={{ marginTop: 8 }}>Table</Text>
          {table?.generated && (
            <Text size={200} className={s.muted}>
              Generated from the navigation label. It is saved to the spec’s "tables" list as soon as you change it or its form.
            </Text>
          )}
          <FluentField label="Display name">
            <Input value={spec.entityDisplayName} onChange={(_, d) => d.value && onChange(patchSpec(spec, { entityDisplayName: d.value }))} />
          </FluentField>
          <FluentField label="Plural name" hint="Navigation items with this label open this table">
            <Input
              value={spec.pluralName ?? ""}
              placeholder={pluralName({ entityDisplayName: spec.entityDisplayName })}
              onChange={(_, d) => onChange(patchSpec(spec, { pluralName: d.value }))}
            />
          </FluentField>
          <FluentField label="Logical name">
            <Input value={spec.entity} onChange={(_, d) => d.value && onChange(patchSpec(spec, { entity: d.value }))} />
          </FluentField>
          <IconSelect
            label="Table icon" auto="(record initials)" value={spec.icon}
            onChange={(icon) => onChange(patchSpec(spec, { icon }))}
          />
          <FluentField label="Status" hint="Shown in the design document">
            <Select value={spec.status ?? ""} onChange={(_, d) => onChange(patchSpec(spec, { status: (d.value || undefined) as FormSpec["status"] }))}>
              <option value="">Not specified</option>
              <option value="new">New (to be created)</option>
              <option value="existing">Existing in Dataverse</option>
            </Select>
          </FluentField>
          {table && !table.main && !table.generated && (
            <Button icon={<Delete20Regular />} onClick={() => { onSelect(null); table.onDelete(); }}>Reset table to generated</Button>
          )}
        </>
      )}

      {sel?.kind === "dashboard" && dash && (
        <>
          <Text className={s.heading}>Dashboard</Text>
          <FluentField label="Name">
            <Input value={dash.name} onChange={(_, d) => onChange(updateDashboard(spec, sel.d, { name: d.value }))} />
          </FluentField>
          <FluentField label="Columns">
            <Select value={String(dash.columns ?? 2)} onChange={(_, d) => onChange(updateDashboard(spec, sel.d, { columns: Number(d.value) }))}>
              {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </FluentField>
          <div className={s.row}>
            <Button onClick={() => { onChange(addComponent(spec, sel.d, { title: "New chart", chart: "column" })); onSelect({ kind: "dashComp", d: sel.d, c: dash.components?.length ?? 0 }); }}>Add chart</Button>
            <Button onClick={() => { onChange(addComponent(spec, sel.d, { title: "New list", type: "list", table: "Activities" })); onSelect({ kind: "dashComp", d: sel.d, c: dash.components?.length ?? 0 }); }}>Add list</Button>
          </div>
          <Button onClick={() => { onChange(addDashboard(spec)); onSelect({ kind: "dashboard", d: dashboards.length }); }}>New dashboard</Button>
          {remove(dashboards.length > 1 ? "Delete dashboard" : "Reset dashboard")}
        </>
      )}

      {sel?.kind === "dashComp" && comp && (
        <>
          <Text className={s.heading}>{comp.type === "list" ? "Dashboard list" : "Dashboard chart"}</Text>
          <FluentField label="Title">
            <Input value={comp.title} onChange={(_, d) => onChange(updateComponent(spec, sel.d, sel.c, { title: d.value }))} />
          </FluentField>
          <FluentField label="Type">
            <Select
              value={comp.type === "list" ? "list" : comp.chart ?? "column"}
              onChange={(_, d) => onChange(updateComponent(spec, sel.d, sel.c, d.value === "list"
                ? { type: "list", chart: undefined, labels: undefined, table: comp.table ?? "Activities" }
                : { type: undefined, chart: d.value as (typeof chartKinds)[number], table: undefined, rows: undefined }))}
            >
              {chartKinds.map((k) => <option key={k} value={k}>{k} chart</option>)}
              <option value="list">list (records)</option>
            </Select>
          </FluentField>
          {comp.type === "list" ? (
            <>
              <FluentField label="Table" hint="Pick one or type any name (e.g. Activities). Rows open the table's form.">
                <TargetPicker
                  value={comp.table ?? ""}
                  options={[...tableOptions, ...["Activities", "Opportunities", "Leads", "Cases"].filter((n) => !tableOptions.some((o) => o.value === n)).map((n) => ({ value: n, text: n }))]}
                  onChange={(table) => onChange(updateComponent(spec, sel.d, sel.c, { table }))}
                />
              </FluentField>
              <FluentField label="Rows">
                <SpinButton min={0} max={20} value={comp.rows ?? 5} onChange={(_, d) => {
                  const v = d.value ?? Number(d.displayValue);
                  if (Number.isFinite(v)) onChange(updateComponent(spec, sel.d, sel.c, { rows: Math.max(0, Math.min(20, v)) }));
                }} />
              </FluentField>
            </>
          ) : (
            <FluentField label="Categories" hint="One per line. Empty = guessed from the title.">
              <Textarea
                rows={5}
                value={(comp.labels ?? chartLabels(comp)).join("\n")}
                onChange={(_, d) => onChange(updateComponent(spec, sel.d, sel.c, { labels: d.value ? d.value.split("\n") : undefined }))}
              />
            </FluentField>
          )}
          <div className={s.row}>
            <Button disabled={sel.c === 0} onClick={() => { onChange(moveComponent(spec, sel.d, sel.c, sel.c - 1)); onSelect({ kind: "dashComp", d: sel.d, c: sel.c - 1 }); }}>Move back</Button>
            <Button disabled={sel.c >= (dash?.components?.length ?? 1) - 1} onClick={() => { onChange(moveComponent(spec, sel.d, sel.c, sel.c + 1)); onSelect({ kind: "dashComp", d: sel.d, c: sel.c + 1 }); }}>Move forward</Button>
          </div>
          {remove("Delete component")}
        </>
      )}
    </div>
  );
}
