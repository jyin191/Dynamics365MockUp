import type { FormSpec, NavItem, TableSpec, View } from "../schema/spec";
import { wideTypes } from "../schema/spec";
import { getDashboards, getNav, pluralName, pluralize, singular } from "../schema/defaults";
import { columnOf, parseColumn } from "../infer/columns";
import { defaultColumns, sampleCell } from "../infer/sampleData";

export type TableRef = { entity: string; entityDisplayName: string; pluralName: string };

export type Page =
  | { kind: "form"; table: TableRef; recordTitle?: string }
  | { kind: "view"; table: TableRef; view?: number }
  | { kind: "dashboard"; d: number };

// Keys stored per table; everything else in the spec is app-level (shell, nav, dashboards, table list).
export const TABLE_KEYS = [
  "entity", "entityDisplayName", "pluralName", "status", "icon", "title", "subtitle", "commands", "viewCommands", "processName", "activeStage",
  "stages", "headerFields", "tabs", "related", "views",
] as const;

const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

export function tableEntity(t: TableSpec): string {
  return t.entity || slug(t.entityDisplayName);
}

export function mainRef(spec: FormSpec): TableRef {
  return { entity: spec.entity, entityDisplayName: spec.entityDisplayName, pluralName: pluralName(spec) };
}

export function allTables(spec: FormSpec): TableRef[] {
  return [
    mainRef(spec),
    ...(spec.tables ?? []).map((t) => ({ entity: tableEntity(t), entityDisplayName: t.entityDisplayName, pluralName: pluralName(t) })),
  ];
}

// Finds a table by logical, display or plural name; unknown names become a generated table.
export function refFor(spec: FormSpec, name: string): TableRef {
  const n = name.trim().toLowerCase();
  const hit = allTables(spec).find((t) =>
    t.entity.toLowerCase() === n || t.entityDisplayName.toLowerCase() === n || t.pluralName.toLowerCase() === n);
  if (hit) return hit;
  const display = singular(name.trim()) || "Record";
  return { entity: slug(display), entityDisplayName: display, pluralName: display === name.trim() ? pluralize(display) : name.trim() };
}

// A plausible form for a table nobody has designed yet.
export function generatedTable(ref: TableRef): FormSpec {
  const cols = defaultColumns(ref.pluralName).map(parseColumn);
  const fields = cols.filter((c) => !/^(created on|changed date|due date|owner)$/i.test(c.label));
  return {
    entity: ref.entity,
    entityDisplayName: ref.entityDisplayName,
    pluralName: ref.pluralName,
    title: sampleCell(cols[0].label, cols[0].type, 0),
    tabs: [{
      name: "Summary",
      sections: [
        { name: `${ref.entityDisplayName} Information`, columns: 2, fields: [...fields, { label: "Owner", type: "lookup" }] },
        { name: "Timeline", columns: 1, fields: [{ label: "Timeline", type: "timeline" }] },
      ],
    }],
  };
}

// A table with only a name and an owner, for designing from scratch.
export function blankTable(ref: TableRef): FormSpec {
  return {
    entity: ref.entity,
    entityDisplayName: ref.entityDisplayName,
    pluralName: ref.pluralName,
    title: generatedTable(ref).title,
    tabs: [{
      name: "General",
      sections: [{ name: `${ref.entityDisplayName} Information`, columns: 2, fields: [{ label: "Name", type: "text", required: true }, { label: "Owner", type: "lookup" }] }],
    }],
  };
}

export function tableStatus(spec: FormSpec, ref: TableRef): string {
  if (isGenerated(spec, ref)) return "Placeholder";
  const s = projectTable(spec, ref).status;
  return s === "new" ? "New (to be created)" : s === "existing" ? "Existing" : "Designed";
}

// Which existing table, if any, already uses one of these names.
export function nameClash(spec: FormSpec, ref: TableRef): TableRef | undefined {
  const names = [ref.entity, ref.entityDisplayName, ref.pluralName].map((n) => n.trim().toLowerCase());
  return allTables(spec).find((t) => [t.entity, t.entityDisplayName, t.pluralName].some((n) => names.includes(n.toLowerCase())));
}

function appPart(spec: FormSpec): Partial<FormSpec> {
  const out = copy(spec) as Record<string, unknown>;
  for (const k of TABLE_KEYS) delete out[k];
  return out as Partial<FormSpec>;
}

function tablePart(spec: FormSpec): TableSpec {
  const out: Record<string, unknown> = {};
  for (const k of TABLE_KEYS) if (spec[k] !== undefined) out[k] = copy(spec[k]);
  return out as TableSpec;
}

const isMain = (spec: FormSpec, ref: TableRef) => ref.entity === spec.entity;
const findTable = (spec: FormSpec, ref: TableRef) => (spec.tables ?? []).findIndex((t) => tableEntity(t) === ref.entity);

// The spec as seen from one table: app-level settings plus that table's form, so every editor works unchanged.
export function projectTable(spec: FormSpec, ref: TableRef): FormSpec {
  if (isMain(spec, ref)) return spec;
  const i = findTable(spec, ref);
  const own = i >= 0 ? spec.tables![i] : {};
  const out = { ...appPart(spec), ...generatedTable(ref), ...own, entity: ref.entity } as FormSpec;
  // The default navigation is built from the main table, so pin it before switching tables.
  if (!spec.nav && !spec.areas?.length) out.nav = getNav(spec);
  return out;
}

// Writes an edited projection back. A generated table is only saved once something in it changes.
export function mergeTable(spec: FormSpec, ref: TableRef, projected: FormSpec): FormSpec {
  if (isMain(spec, ref)) return projected;
  const next = { ...appPart(projected), ...tablePart(spec) } as FormSpec;
  if (!spec.nav && next.nav && JSON.stringify(next.nav) === JSON.stringify(getNav(spec))) delete next.nav;
  const table = tablePart(projected);
  const i = findTable(spec, ref);
  if (i < 0 && JSON.stringify(table) === JSON.stringify(tablePart(generatedTable(ref)))) return next;
  const tables = copy(next.tables ?? []);
  if (i >= 0) tables[i] = table; else tables.push(table);
  next.tables = tables;
  return next;
}

export function isGenerated(spec: FormSpec, ref: TableRef): boolean {
  return !isMain(spec, ref) && findTable(spec, ref) < 0;
}

export function removeTable(spec: FormSpec, ref: TableRef): FormSpec {
  const i = findTable(spec, ref);
  if (i < 0) return spec;
  const next = copy(spec);
  next.tables!.splice(i, 1);
  if (!next.tables!.length) delete next.tables;
  return next;
}

// Default view columns: the form's first ordinary fields.
export function viewColumns(table: FormSpec, view: View): string[] {
  if (view.columns?.some((c) => c.trim())) return view.columns.filter((c) => c.trim());
  const cols = table.tabs
    .flatMap((t) => t.sections.flatMap((s) => s.fields))
    .map(columnOf)
    .filter((c) => { const t = parseColumn(c).type; return !wideTypes.includes(t) && t !== "button" && t !== "multiline"; })
    .slice(0, 5);
  return cols.length ? cols : defaultColumns(pluralName(table));
}

export function resolveNav(spec: FormSpec, item: NavItem): Page | null {
  if (item.group) return null;
  const target = item.target?.trim();
  const dashboards = getDashboards(spec);
  const dash = (name?: string) => ({
    kind: "dashboard" as const,
    d: Math.max(0, dashboards.findIndex((d) => d.name.toLowerCase() === (name ?? "").toLowerCase())),
  });
  if (target) {
    if (/^dashboard/i.test(target)) return dash(target.split(":")[1]?.trim());
    return { kind: "view", table: refFor(spec, target) };
  }
  if (/dashboard|^home$/i.test(item.label.trim())) return dash();
  if (/^(recent|pinned)$/i.test(item.label.trim())) return null;
  return { kind: "view", table: refFor(spec, item.label) };
}

export function samePlace(a: Page | null, b: Page): boolean {
  if (!a) return false;
  if (a.kind === "dashboard" || b.kind === "dashboard") return a.kind === "dashboard" && b.kind === "dashboard" && a.d === b.d;
  return a.table.entity === b.table.entity;
}

export function activeNavIndex(spec: FormSpec, page: Page): number {
  const nav = getNav(spec);
  const hits = nav.map((n, i) => (samePlace(resolveNav(spec, n), page) ? i : -1)).filter((i) => i >= 0);
  // Home also opens the dashboard; prefer an item that names its target.
  const best = hits.find((i) => nav[i].target || !/^home$/i.test(nav[i].label.trim())) ?? hits[0];
  return best ?? nav.findIndex((n) => n.active);
}

// An imported table joins the app instead of replacing it, and gets a nav item if it has none.
export function importTable(spec: FormSpec, imported: FormSpec, addNav = true): FormSpec {
  if (imported.entity === spec.entity) return { ...appPart(spec), ...tablePart(imported) } as FormSpec;
  const ref: TableRef = { entity: imported.entity, entityDisplayName: imported.entityDisplayName, pluralName: pluralName(imported) };
  let next = mergeTable(spec, ref, { ...appPart(spec), ...tablePart(imported) } as FormSpec);
  const nav = getNav(next);
  const linked = nav.some((n) => { const p = resolveNav(next, n); return p?.kind === "view" && p.table.entity === ref.entity; });
  if (!linked && addNav) {
    next = copy(next);
    const items = [...nav, { label: ref.pluralName }];
    if (next.areas?.length) next.areas[Math.min(next.activeArea ?? 0, next.areas.length - 1)].nav = items;
    else next.nav = items;
  }
  return next;
}
