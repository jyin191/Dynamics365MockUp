import type { Dashboard, DashboardComponent, Field, FieldType, FormSpec, View } from "../schema/spec";
import { activeAreaIndex, getCommandList, getDashboards, type CommandList, getNav, getViews, newAreaNav } from "../schema/defaults";

export type Selection =
  | { kind: "app" }
  | { kind: "brand" }
  | { kind: "user" }
  | { kind: "title" }
  | { kind: "nav"; i: number }
  | { kind: "area"; i: number }
  | { kind: "related" }
  | { kind: "command"; i: number; list?: CommandList }
  | { kind: "header"; i: number }
  | { kind: "bpf" }
  | { kind: "stage"; i: number }
  | { kind: "tab"; t: number }
  | { kind: "section"; t: number; s: number }
  | { kind: "field"; t: number; s: number; f: number }
  | { kind: "view"; i: number }
  | { kind: "dashboard"; d: number }
  | { kind: "dashComp"; d: number; c: number }
  | null;

export type FieldRef = { t: number; s: number; f: number };
export type DropTarget = { t: number; s: number; index: number };

const copy = (spec: FormSpec): FormSpec => JSON.parse(JSON.stringify(spec));

export function moveTo<T>(arr: T[], from: number, to: number) {
  const [x] = arr.splice(from, 1);
  arr.splice(to, 0, x);
}

export function patchSpec(spec: FormSpec, patch: Partial<FormSpec>): FormSpec {
  const next = { ...copy(spec), ...patch };
  for (const k of Object.keys(next) as (keyof FormSpec)[]) {
    if (next[k] === undefined || next[k] === "") delete next[k];
  }
  return next;
}

export type ListKey = "nav" | CommandList | "headerFields" | "stages";

// nav and commands fall back to built-in defaults, so they are materialised on first edit.
function withList(spec: FormSpec, key: ListKey, fn: (items: any[]) => void): FormSpec {
  const next = copy(spec);
  const base = key === "nav" ? getNav(next) : key === "headerFields" || key === "stages" ? (next[key] ?? []) : getCommandList(next, key);
  const items: any[] = JSON.parse(JSON.stringify(base));
  fn(items);
  const out = next as Record<string, unknown>;
  if (items.length === 0 && key === "stages") {
    delete out.stages; delete out.processName; delete out.activeStage;
  } else if (key === "nav" && next.areas?.length) {
    next.areas[activeAreaIndex(next)].nav = items;
  } else {
    out[key] = items;
  }
  if (key === "stages" && next.activeStage !== undefined) next.activeStage = Math.min(next.activeStage, Math.max(0, items.length - 1));
  return next;
}

export const addListItem = (spec: FormSpec, key: ListKey, item: unknown, index?: number) =>
  withList(spec, key, (a) => a.splice(index ?? a.length, 0, item));

export const removeListItem = (spec: FormSpec, key: ListKey, i: number) =>
  withList(spec, key, (a) => { a.splice(i, 1); });

export const moveListItem = (spec: FormSpec, key: ListKey, from: number, to: number) =>
  withList(spec, key, (a) => moveTo(a, from, to));

export const updateListItem = (spec: FormSpec, key: ListKey, i: number, patch: object) =>
  withList(spec, key, (a) => {
    Object.assign(a[i], patch);
    for (const k of Object.keys(a[i])) {
      const v = a[i][k];
      if (k !== "label" && k !== "name" && (v === undefined || v === "" || v === false || (Array.isArray(v) && v.length === 0))) delete a[i][k];
    }
  });

export function addBpf(spec: FormSpec): FormSpec {
  return patchSpec(spec, { stages: ["Qualify", "Develop", "Propose", "Close"].map((name) => ({ name })), processName: "Sales Process", activeStage: 1 });
}

// The first area added adopts the current navigation, so nothing already designed is lost.
export function addArea(spec: FormSpec, name = "New area"): FormSpec {
  const next = copy(spec);
  if (!next.areas?.length) {
    next.areas = [{ name: "Sales", nav: getNav(spec) }];
    delete next.nav;
  }
  next.areas.push({ name, nav: newAreaNav() });
  next.activeArea = next.areas.length - 1;
  return next;
}

export function updateArea(spec: FormSpec, i: number, name: string): FormSpec {
  const next = copy(spec);
  if (next.areas?.[i]) next.areas[i].name = name;
  return next;
}

export function setActiveArea(spec: FormSpec, i: number): FormSpec {
  return { ...copy(spec), activeArea: i };
}

export function moveArea(spec: FormSpec, from: number, to: number): FormSpec {
  const next = copy(spec);
  if (!next.areas) return next;
  const active = next.areas[activeAreaIndex(next)];
  moveTo(next.areas, from, to);
  next.activeArea = next.areas.indexOf(active);
  return next;
}

// Removing the last area turns its navigation back into the plain nav list.
export function removeArea(spec: FormSpec, i: number): FormSpec {
  const next = copy(spec);
  if (!next.areas?.length) return next;
  if (next.areas.length === 1) {
    next.nav = next.areas[0].nav;
    delete next.areas;
    delete next.activeArea;
    return next;
  }
  const active = activeAreaIndex(next);
  next.areas.splice(i, 1);
  next.activeArea = Math.min(i < active ? active - 1 : active, next.areas.length - 1);
  return next;
}

export function moveTab(spec: FormSpec, from: number, to: number): FormSpec {
  const next = copy(spec);
  moveTo(next.tabs, from, to);
  return next;
}

export function moveSection(spec: FormSpec, t: number, from: number, to: number): FormSpec {
  const next = copy(spec);
  moveTo(next.tabs[t].sections, from, to);
  return next;
}

export function newField(type: FieldType): Field {
  if (type === "button") return { label: "Custom button", type };
  if (type === "subgrid") return { label: "Contacts", type };
  if (type === "timeline") return { label: "Timeline", type };
  return { label: "New " + type, type };
}

export function updateField(spec: FormSpec, r: FieldRef, patch: Partial<Field>): FormSpec {
  const next = copy(spec);
  const f = next.tabs[r.t].sections[r.s].fields[r.f];
  Object.assign(f, patch);
  // Drop cleared optional values so the JSON stays tidy.
  for (const k of Object.keys(f) as (keyof Field)[]) {
    if (k !== "label" && (f[k] === undefined || f[k] === "" || f[k] === false)) delete f[k];
  }
  return next;
}

export function insertField(spec: FormSpec, to: DropTarget, field: Field): FormSpec {
  const next = copy(spec);
  next.tabs[to.t].sections[to.s].fields.splice(to.index, 0, field);
  return next;
}

export function removeField(spec: FormSpec, r: FieldRef): FormSpec {
  const next = copy(spec);
  next.tabs[r.t].sections[r.s].fields.splice(r.f, 1);
  return next;
}

export function moveField(spec: FormSpec, from: FieldRef, to: DropTarget): FormSpec {
  const next = copy(spec);
  const [field] = next.tabs[from.t].sections[from.s].fields.splice(from.f, 1);
  let index = to.index;
  if (from.t === to.t && from.s === to.s && from.f < index) index -= 1;
  next.tabs[to.t].sections[to.s].fields.splice(index, 0, field);
  return next;
}

export function updateSection(spec: FormSpec, t: number, s: number, patch: { name?: string; columns?: number }): FormSpec {
  const next = copy(spec);
  Object.assign(next.tabs[t].sections[s], patch);
  return next;
}

export function addSection(spec: FormSpec, t: number): FormSpec {
  const next = copy(spec);
  next.tabs[t].sections.push({ name: "New section", columns: 2, fields: [] });
  return next;
}

export function removeSection(spec: FormSpec, t: number, s: number): FormSpec {
  const next = copy(spec);
  next.tabs[t].sections.splice(s, 1);
  return next;
}

export function updateTab(spec: FormSpec, t: number, name: string): FormSpec {
  const next = copy(spec);
  next.tabs[t].name = name;
  return next;
}

export function addTab(spec: FormSpec): FormSpec {
  const next = copy(spec);
  next.tabs.push({ name: "New tab", sections: [{ name: "New section", columns: 2, fields: [] }] });
  return next;
}

export function removeTab(spec: FormSpec, t: number): FormSpec {
  if (spec.tabs.length <= 1) return spec;
  const next = copy(spec);
  next.tabs.splice(t, 1);
  return next;
}

export function removeSelection(spec: FormSpec, sel: Selection): FormSpec {
  if (!sel) return spec;
  switch (sel.kind) {
    case "field": return removeField(spec, sel);
    case "section": return removeSection(spec, sel.t, sel.s);
    case "tab": return removeTab(spec, sel.t);
    case "nav": return removeListItem(spec, "nav", sel.i);
    case "area": return removeArea(spec, sel.i);
    case "related": return patchSpec(spec, { related: [] });
    case "command": return removeListItem(spec, sel.list ?? "commands", sel.i);
    case "header": return removeListItem(spec, "headerFields", sel.i);
    case "stage": return removeListItem(spec, "stages", sel.i);
    case "bpf": return patchSpec(spec, { stages: undefined, processName: undefined, activeStage: undefined });
    case "view": return removeView(spec, sel.i);
    case "dashboard": return removeDashboard(spec, sel.d);
    case "dashComp": return removeComponent(spec, sel.d, sel.c);
    default: return spec;
  }
}

// Views and dashboards also fall back to defaults and are materialised on first edit.
function withViews(spec: FormSpec, fn: (views: View[]) => void): FormSpec {
  const next = copy(spec);
  const views = JSON.parse(JSON.stringify(getViews(next))) as View[];
  fn(views);
  if (views.length) next.views = views; else delete next.views;
  return next;
}

export const addView = (spec: FormSpec, name: string) => withViews(spec, (v) => { v.push({ name }); });
export const moveView = (spec: FormSpec, from: number, to: number) => withViews(spec, (v) => moveTo(v, from, to));
export const removeView = (spec: FormSpec, i: number) => withViews(spec, (v) => { v.splice(i, 1); });
export const updateView = (spec: FormSpec, i: number, patch: Partial<View>) =>
  withViews(spec, (v) => {
    Object.assign(v[i], patch);
    const o = v[i] as Record<string, unknown>;
    for (const k of Object.keys(o)) if (k !== "name" && (o[k] === undefined || (Array.isArray(o[k]) && !(o[k] as unknown[]).length))) delete o[k];
  });

function withDashboards(spec: FormSpec, fn: (d: Dashboard[]) => void): FormSpec {
  const next = copy(spec);
  const ds = JSON.parse(JSON.stringify(getDashboards(next))) as Dashboard[];
  for (const d of ds) d.components ??= [];
  fn(ds);
  if (ds.length) next.dashboards = ds; else delete next.dashboards;
  return next;
}

export const addDashboard = (spec: FormSpec) =>
  withDashboards(spec, (d) => { d.push({ name: "New Dashboard", columns: 2, components: [{ title: "New chart", chart: "column" }] }); });
export const removeDashboard = (spec: FormSpec, i: number) => withDashboards(spec, (d) => { d.splice(i, 1); });
export const updateDashboard = (spec: FormSpec, i: number, patch: Partial<Dashboard>) =>
  withDashboards(spec, (d) => { Object.assign(d[i], patch); });

export const addComponent = (spec: FormSpec, d: number, c: DashboardComponent) =>
  withDashboards(spec, (ds) => { ds[d].components!.push(c); });
export const moveComponent = (spec: FormSpec, d: number, from: number, to: number) =>
  withDashboards(spec, (ds) => moveTo(ds[d].components!, from, to));
export const removeComponent = (spec: FormSpec, d: number, c: number) =>
  withDashboards(spec, (ds) => { ds[d].components!.splice(c, 1); });
export const updateComponent = (spec: FormSpec, d: number, c: number, patch: Partial<DashboardComponent>) =>
  withDashboards(spec, (ds) => {
    const o = Object.assign(ds[d].components![c], patch) as Record<string, unknown>;
    for (const k of Object.keys(o)) if (k !== "title" && (o[k] === undefined || o[k] === "" || (Array.isArray(o[k]) && !(o[k] as unknown[]).length))) delete o[k];
  });
