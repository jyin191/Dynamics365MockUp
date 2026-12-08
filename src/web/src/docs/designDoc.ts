import type { Field, FieldType, FormSpec, NavItem } from "../schema/spec";
import { wideTypes } from "../schema/spec";
import { inferType } from "../infer/inferType";
import { defaultColumns } from "../infer/sampleData";
import { parseColumn } from "../infer/columns";
import { DEFAULT_APP_NAME, DEFAULT_BRAND, getCommandList, getCommands, getDashboards, getNav, getRelated, getViews, newAreaNav } from "../schema/defaults";
import { presetFor } from "../schema/themes";
import { allTables, isGenerated, projectTable, refFor, resolveNav, tableStatus, viewColumns, type Page, type TableRef } from "../model/tables";
import { chartLabels } from "../components/Chart";

// A format-neutral document; renderers turn it into HTML, Word or Markdown.
export type ListItem = { text: string; children?: ListItem[] };
export type Block =
  | { k: "h"; level: 1 | 2 | 3; text: string }
  | { k: "p"; text: string; muted?: boolean }
  | { k: "table"; head: string[]; rows: string[][] }
  | { k: "list"; items: ListItem[] }
  | { k: "img"; key: string; caption: string };

export type Shot = { dataUrl: string; width: number; height: number };
export type Shots = Record<string, Shot>;

export const typeNames: Record<FieldType, string> = {
  text: "Single line of text", multiline: "Multiple lines of text", email: "Single line of text (Email)",
  phone: "Single line of text (Phone)", url: "Single line of text (URL)", number: "Whole number", currency: "Currency",
  percent: "Decimal (percent)", date: "Date only", datetime: "Date and time", choice: "Choice", twoOptions: "Yes/No",
  lookup: "Lookup", button: "Button", subgrid: "Subgrid", timeline: "Timeline",
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const yes = (b?: boolean) => (b ? "Yes" : "");
const isComponent = (type: FieldType) => wideTypes.includes(type) || type === "button";

export type DocTable = { ref: TableRef; generated: boolean };

// Designed tables plus any the navigation opens (those are generated placeholders until edited).
export function docTables(spec: FormSpec): DocTable[] {
  const refs = [...allTables(spec)];
  const nav = spec.areas?.length ? spec.areas.flatMap((a) => a.nav ?? newAreaNav()) : getNav(spec);
  for (const n of nav) {
    const p = resolveNav(spec, n);
    if (p && p.kind !== "dashboard" && !refs.some((r) => r.entity === p.table.entity)) refs.push(p.table);
  }
  return refs.map((ref) => ({ ref, generated: isGenerated(spec, ref) }));
}

// Every page worth a screenshot, keyed so the document can place it.
export function docPages(spec: FormSpec): { key: string; page: Page }[] {
  return [
    ...getDashboards(spec).map((_, d): { key: string; page: Page } => ({ key: `dash:${d}`, page: { kind: "dashboard", d } })),
    ...docTables(spec).flatMap(({ ref }): { key: string; page: Page }[] => [
      { key: `form:${ref.entity}`, page: { kind: "form", table: ref } },
      { key: `view:${ref.entity}`, page: { kind: "view", table: ref } },
    ]),
  ];
}

// Lookups don't name their target table, so guess it from the label.
export function lookupTarget(label: string, tables: TableRef[]): string {
  const hit = tables.find((t) => new RegExp(`\\b${esc(t.entityDisplayName)}\\b`, "i").test(label));
  if (hit) return hit.entityDisplayName;
  if (/^owner$/i.test(label)) return "User or Team";
  if (/created by|modified by|manager|\buser\b/i.test(label)) return "User";
  if (/customer/i.test(label)) return "Account or Contact";
  if (/regarding/i.test(label)) return "Any activity-enabled table";
  return label.replace(/^(parent|primary|related|default)\s+/i, "").trim();
}

function fieldDetails(f: Field, type: FieldType, tables: TableRef[]): string {
  const opts = (f.options ?? []).filter((o) => o.trim());
  const parts: string[] = [];
  if (type === "choice") parts.push(opts.length ? `Options: ${opts.join(", ")}` : "Options not defined (the mockup shows sample values)");
  else if (type === "twoOptions") parts.push(`Options: ${(opts.length ? opts : ["Yes", "No"]).join(" / ")}`);
  else if (type === "lookup") parts.push(`Target: ${lookupTarget(f.label, tables)}`);
  if (f.value !== undefined && type !== "choice" && type !== "twoOptions") parts.push(`Sample value: ${f.value}`);
  return parts.join("; ");
}

function navText(spec: FormSpec, n: NavItem): string {
  const p = resolveNav(spec, n);
  if (!p) return /^(recent|pinned)$/i.test(n.label.trim()) ? `${n.label} (built-in)` : n.label;
  if (p.kind === "dashboard") return `${n.label} → dashboard "${getDashboards(spec)[p.d]?.name}"`;
  return `${n.label} → ${p.table.pluralName} (list view)`;
}

function navTree(spec: FormSpec, nav: NavItem[]): ListItem[] {
  const out: ListItem[] = [];
  for (const n of nav) {
    const last = out[out.length - 1];
    if (n.group) out.push({ text: n.label, children: [] });
    else if (last?.children) last.children.push({ text: navText(spec, n) });
    else out.push({ text: navText(spec, n) });
  }
  return out;
}

function subgridColumns(f: Field): string {
  const own = (f.options ?? []).filter((o) => o.trim());
  return (own.length ? own : defaultColumns(f.label)).map((c) => parseColumn(c).label).join(", ");
}

function tableBlocks(spec: FormSpec, { ref, generated }: DocTable, tables: TableRef[]): Block[] {
  const t = projectTable(spec, ref);
  const views = getViews(t);
  const b: Block[] = [{ k: "h", level: 2, text: `Table: ${ref.entityDisplayName}` }];
  if (generated) b.push({ k: "p", muted: true, text: "Placeholder: the navigation opens this table but it hasn't been designed yet. The layout below was generated by the mockup." });
  b.push({
    k: "table", head: ["Property", "Value"], rows: [
      ["Display name", ref.entityDisplayName], ["Plural name", ref.pluralName], ["Logical name", ref.entity],
      ["Status", tableStatus(spec, ref)],
      ["Sample record", t.title + (t.subtitle ? ` (${t.subtitle})` : "")],
    ],
  });
  b.push({ k: "img", key: `form:${ref.entity}`, caption: `${ref.entityDisplayName}: main form` });

  // Header fields first, then the form body; a field in both places is listed once with both locations.
  const cols: { f: Field; type: FieldType; where: string[] }[] = [];
  const comps: { f: Field; type: FieldType; where: string }[] = [];
  const add = (f: Field, where: string) => {
    const type = inferType(f);
    if (isComponent(type)) { comps.push({ f, type, where }); return; }
    const hit = cols.find((c) => c.f.label.toLowerCase() === f.label.toLowerCase());
    if (hit) { hit.where.push(where); hit.f = { ...hit.f, required: hit.f.required || f.required, options: hit.f.options ?? f.options }; }
    else cols.push({ f, type, where: [where] });
  };
  (t.headerFields ?? []).forEach((f) => add(f, "Header"));
  t.tabs.forEach((tab) => tab.sections.forEach((s) => s.fields.forEach((f) => add(f, `${tab.name} › ${s.name || "(unnamed)"}`))));

  b.push({ k: "h", level: 3, text: "Columns" });
  b.push(cols.length
    ? {
      k: "table", head: ["Column", "Data type", "Required", "Read-only", "Form location", "Details"],
      rows: cols.map(({ f, type, where }) => [f.label, typeNames[type], yes(f.required), yes(f.locked), where.join("; "), fieldDetails(f, type, tables)]),
    }
    : { k: "p", text: "No columns." });

  b.push({ k: "h", level: 3, text: "Form layout" });
  const layout: ListItem[] = t.tabs.map((tab) => ({
    text: `Tab: ${tab.name}`,
    children: tab.sections.map((s) => ({
      text: `Section: ${s.name || "(unnamed)"} (${s.columns} column${s.columns > 1 ? "s" : ""})`,
      children: s.fields.map((f) => ({ text: `${f.label}${f.required ? " *" : ""} (${typeNames[inferType(f)]})` })),
    })),
  }));
  const related = getRelated(t);
  if (related.length) layout.push({ text: `Tab: Related (menu: ${related.join(", ")})` });
  b.push({ k: "list", items: layout });
  if (t.headerFields?.length) b.push({ k: "p", text: `Header: ${t.headerFields.map((f) => f.label).join(", ")}` });

  if (comps.length) {
    b.push({ k: "h", level: 3, text: "Form components" });
    b.push({
      k: "table", head: ["Component", "Type", "Form location", "Details"],
      rows: comps.map(({ f, type, where }) => [f.label, typeNames[type], where,
        type === "subgrid" ? `Related table: ${refFor(spec, f.label).entityDisplayName}; columns: ${subgridColumns(f)}`
          : type === "timeline" ? "Activities, notes and posts for the record"
            : "Custom button on the form"]),
    });
  }

  if (t.stages?.length) {
    b.push({ k: "h", level: 3, text: t.processName ? `Business process flow: ${t.processName}` : "Business process flow" });
    b.push({ k: "table", head: ["#", "Stage", "Steps (fields)"], rows: t.stages.map((s, i) => [String(i + 1), s.name, (s.fields ?? []).join(", ")]) });
  }

  b.push({ k: "h", level: 3, text: "Command bar" });
  b.push({ k: "p", text: "Form: " + getCommands(t).map((c) => c.label).join(" · ") + (t.commands ? "" : " (standard)") });
  b.push({ k: "p", text: "List: " + getCommandList(t, "viewCommands").map((c) => c.label).join(" · ") + (t.viewCommands ? "" : " (standard)") });

  b.push({ k: "h", level: 3, text: "Views" });
  b.push({ k: "table", head: ["View", "Columns"], rows: views.map((v) => [v.name, viewColumns(t, v).map((c) => parseColumn(c).label).join(", ")]) });
  b.push({ k: "img", key: `view:${ref.entity}`, caption: `${ref.entityDisplayName}: ${views[0].name}` });
  return b;
}

export function buildDesignDoc(spec: FormSpec, opts: { connection?: string | null; date?: Date } = {}): Block[] {
  const appName = spec.appName ?? DEFAULT_APP_NAME;
  const tables = docTables(spec);
  const refs = tables.map((t) => t.ref);
  const dashboards = getDashboards(spec);
  const b: Block[] = [
    { k: "h", level: 1, text: `${appName}: Design Specification` },
    { k: "p", muted: true, text: `Generated by XrmMockup on ${(opts.date ?? new Date()).toLocaleString()}${opts.connection ? ` · Environment: ${opts.connection}` : ""}` },
    { k: "h", level: 2, text: "Application" },
    {
      k: "table", head: ["Property", "Value"], rows: [
        ["App name", appName], ["Brand", (spec.brandName ?? DEFAULT_BRAND) + (spec.logo ? " (with logo)" : "")],
        ["Theme", (() => { const p = presetFor(spec.theme); return `${p.name}: top bar ${p.bar}, accent ${p.accent ?? "#0f6cbd"}`; })()],
        ["Tables", String(tables.length)], ["Dashboards", dashboards.map((d) => d.name).join(", ")],
      ],
    },
    { k: "h", level: 3, text: "Site map" },
    {
      k: "list", items: spec.areas?.length
        ? spec.areas.map((a) => ({ text: `Area: ${a.name}`, children: navTree(spec, a.nav ?? newAreaNav()) }))
        : navTree(spec, getNav(spec)),
    },
    { k: "h", level: 3, text: "Tables" },
    {
      k: "table", head: ["Table", "Logical name", "Columns", "Views", "Status"],
      rows: tables.map(({ ref, generated }) => {
        const t = projectTable(spec, ref);
        const n = t.tabs.flatMap((x) => x.sections.flatMap((s) => s.fields)).filter((f) => !isComponent(inferType(f))).length;
        return [ref.entityDisplayName, ref.entity, String(n), String(getViews(t).length), tableStatus(spec, ref)];
      }),
    },
  ];

  const rels: string[][] = [];
  for (const { ref } of tables) {
    for (const tab of projectTable(spec, ref).tabs) for (const s of tab.sections) for (const f of s.fields) {
      const type = inferType(f);
      if (type === "lookup") rels.push([ref.entityDisplayName, f.label, lookupTarget(f.label, refs), "Many-to-one (lookup)"]);
      else if (type === "subgrid") rels.push([ref.entityDisplayName, `${f.label} subgrid`, refFor(spec, f.label).entityDisplayName, "One-to-many (subgrid)"]);
    }
  }
  if (rels.length) {
    b.push({ k: "h", level: 3, text: "Relationships" });
    b.push({ k: "table", head: ["Table", "Via", "Related table", "Kind"], rows: rels });
  }

  for (const t of tables) b.push(...tableBlocks(spec, t, refs));

  dashboards.forEach((d, i) => {
    b.push({ k: "h", level: 2, text: `Dashboard: ${d.name}` });
    b.push({ k: "p", text: `Layout: ${d.columns ?? 2} columns` });
    if (i === 0) b.push({ k: "p", text: "Command bar (all dashboards): " + getCommandList(spec, "dashboardCommands").map((c) => c.label).join(" · ") + (spec.dashboardCommands ? "" : " (standard)") });
    b.push({
      k: "table", head: ["Component", "Type", "Details"],
      rows: (d.components ?? []).map((c) => c.type === "list"
        ? [c.title, "List", `Table: ${c.table ?? "Activities"}`]
        : [c.title, `Chart (${c.chart ?? "column"})`, `Categories: ${chartLabels(c).join(", ")}`]),
    });
    b.push({ k: "img", key: `dash:${i}`, caption: `${d.name} dashboard` });
  });
  return b;
}

export const docFileName = (spec: FormSpec) =>
  `${spec.appName ?? DEFAULT_APP_NAME} - Design Specification`.replace(/[\\/:*?"<>|]+/g, "_");
