// Reads table metadata, a main form, views and the business process flow through the Dataverse Web API
// and turns them into the app's spec. Port of MetadataImporter.cs (XrmToolBox host).
import type { FormInfo } from "../bridge";

export interface Dv {
  /** Runs an OData query relative to /api/data/vX and returns the parsed response. */
  query(odata: string): Promise<{ value?: any[] } & Record<string, any>>;
}

type Attr = {
  logicalName: string;
  label: string;
  type: string; // AttributeType
  typeName: string; // AttributeTypeName.Value
  required: boolean;
  validForCreate: boolean;
  validForUpdate: boolean;
  isPrimaryId: boolean;
  isPrimaryName: boolean;
  options?: string[];
  format?: string;
};

const SUBGRID = "E7A81278-8635-4D9E-8D4D-59480B391C5B";
const TIMELINE = "06375649-C143-495E-A496-C962E5B4488E";

const lit = (s: string) => s.replace(/'/g, "''");
const label = (l: any): string | undefined => l?.UserLocalizedLabel?.Label ?? undefined;

export async function listForms(dv: Dv, logicalName: string): Promise<FormInfo[]> {
  const r = await dv.query(
    `systemforms?$select=formid,name,isdefault,description&$filter=objecttypecode eq '${lit(logicalName)}' and type eq 2 and formactivationstate eq 1&$orderby=isdefault desc,name asc`,
  );
  return (r.value ?? []).map((f) => ({
    id: f.formid,
    name: f.name,
    isDefault: !!f.isdefault,
    description: f.description ?? null,
  }));
}

class Ctx {
  private meta = new Map<string, Promise<{ display?: string; plural?: string; attrs: Map<string, Attr> }>>();
  constructor(readonly dv: Dv) {}

  get(logicalName: string) {
    let p = this.meta.get(logicalName);
    if (!p) {
      p = load(this.dv, logicalName);
      this.meta.set(logicalName, p);
    }
    return p;
  }
}

async function safe<T>(p: Promise<T>): Promise<T | undefined> {
  try {
    return await p;
  } catch {
    return undefined;
  }
}

async function load(dv: Dv, logicalName: string) {
  const base = `EntityDefinitions(LogicalName='${lit(logicalName)}')`;
  const [ent, attrsRes] = await Promise.all([
    dv.query(`${base}?$select=LogicalName,DisplayName,DisplayCollectionName`),
    dv.query(
      `${base}/Attributes?$select=LogicalName,DisplayName,AttributeType,AttributeTypeName,RequiredLevel,IsValidForCreate,IsValidForUpdate,IsPrimaryId,IsPrimaryName,AttributeOf`,
    ),
  ]);
  const attrs = new Map<string, Attr>();
  for (const a of attrsRes.value ?? []) {
    const l = label(a.DisplayName);
    if (a.AttributeOf != null || !l) continue;
    attrs.set(a.LogicalName, {
      logicalName: a.LogicalName,
      label: l,
      type: a.AttributeType,
      typeName: a.AttributeTypeName?.Value ?? "",
      required: a.RequiredLevel?.Value === "ApplicationRequired",
      validForCreate: a.IsValidForCreate === true,
      validForUpdate: a.IsValidForUpdate !== false,
      isPrimaryId: a.IsPrimaryId === true,
      isPrimaryName: a.IsPrimaryName === true,
    });
  }

  // Option sets and string/date formats live on typed derived attributes, so they are fetched per type.
  const cast = (t: string, select: string) =>
    safe(dv.query(`${base}/Attributes/Microsoft.Dynamics.CRM.${t}?$select=${select}`)).then((r) => r?.value ?? []);
  const enumSel = "LogicalName&$expand=OptionSet($select=Options)";
  const [pick, status, state, multi, bool, str, date] = await Promise.all([
    cast("PicklistAttributeMetadata", enumSel),
    cast("StatusAttributeMetadata", enumSel),
    cast("StateAttributeMetadata", enumSel),
    cast("MultiSelectPicklistAttributeMetadata", enumSel),
    cast("BooleanAttributeMetadata", "LogicalName&$expand=OptionSet($select=TrueOption,FalseOption)"),
    cast("StringAttributeMetadata", "LogicalName,Format"),
    cast("DateTimeAttributeMetadata", "LogicalName,Format"),
  ]);
  for (const a of [...pick, ...status, ...state, ...multi]) {
    const t = attrs.get(a.LogicalName);
    if (t) t.options = (a.OptionSet?.Options ?? []).map((o: any) => label(o.Label)).filter(Boolean) as string[];
  }
  for (const a of bool) {
    const t = attrs.get(a.LogicalName);
    if (t) {
      t.options = [label(a.OptionSet?.TrueOption?.Label), label(a.OptionSet?.FalseOption?.Label)].filter(Boolean) as string[];
    }
  }
  for (const a of [...str, ...date]) {
    const t = attrs.get(a.LogicalName);
    if (t) t.format = a.Format;
  }
  return { display: label(ent.DisplayName), plural: label(ent.DisplayCollectionName), attrs };
}

function mapType(a: Attr): string {
  switch (a.type) {
    case "Memo": return "multiline";
    case "Integer":
    case "BigInt":
    case "Double":
    case "Decimal": return "number";
    case "Money": return "currency";
    case "DateTime": return a.format === "DateOnly" ? "date" : "datetime";
    case "Picklist":
    case "Status":
    case "State": return "choice";
    case "Virtual": return a.typeName === "MultiSelectPicklistType" ? "choice" : "text";
    case "Boolean": return "twoOptions";
    case "Lookup":
    case "Customer":
    case "Owner": return "lookup";
    case "String":
      switch (a.format) {
        case "Email": return "email";
        case "Phone": return "phone";
        case "Url": return "url";
        case "TextArea": return "multiline";
        default: return "text";
      }
    default: return "text";
  }
}

function toField(a: Attr, labelOverride?: string | null) {
  const f: Record<string, unknown> = {
    label: labelOverride && labelOverride.trim() ? labelOverride : a.label,
    type: mapType(a),
  };
  if (a.required || a.isPrimaryName) f.required = true;
  if (!a.validForUpdate) f.locked = true;
  const options = a.options?.filter(Boolean);
  if (options && options.length > 0) f.options = options;
  return f;
}

const hidden = (e: Element) => e.getAttribute("visible")?.toLowerCase() === "false";
const kids = (e: Element, tag: string) => Array.from(e.children).filter((c) => c.tagName === tag);
const elLabel = (e: Element) => {
  const labels = kids(e, "labels")[0];
  return labels ? kids(labels, "label")[0]?.getAttribute("description") : null;
};
const parse = (xml: string) => new DOMParser().parseFromString(xml, "text/xml");

function viewColumns(layoutXml: string | undefined | null, attrs: Map<string, Attr>): string[] | undefined {
  if (!layoutXml) return undefined;
  return Array.from(parse(layoutXml).getElementsByTagName("cell"))
    .map((c) => c.getAttribute("name"))
    .filter((n): n is string => !!n && !n.includes(".") && attrs.has(n))
    .map((n) => `${attrs.get(n)!.label} (${mapType(attrs.get(n)!)})`);
}

async function controlToField(ctx: Ctx, control: Element, cellLabel: string | null | undefined, attrs: Map<string, Attr>) {
  const classId = (control.getAttribute("classid") ?? "").replace(/[{}]/g, "").toUpperCase();
  if (classId === TIMELINE) return { label: cellLabel?.trim() ? cellLabel : "Timeline", type: "timeline" };
  if (classId === SUBGRID) {
    const p = kids(control, "parameters")[0];
    const target = p && kids(p, "TargetEntityType")[0]?.textContent;
    if (!p || !target) return null;
    let lbl = cellLabel ?? undefined;
    let columns: string[] | undefined;
    try {
      const m = await ctx.get(target);
      if (!lbl?.trim()) lbl = m.plural;
      const viewId = kids(p, "ViewId")[0]?.textContent?.replace(/[{}]/g, "");
      if (viewId) {
        const r = await ctx.dv.query(`savedqueries?$select=layoutxml&$filter=savedqueryid eq ${viewId}`);
        columns = viewColumns(r.value?.[0]?.layoutxml, m.attrs);
      }
    } catch {
      // a missing view or table only loses the column list
    }
    const f: Record<string, unknown> = { label: lbl?.trim() ? lbl : target, type: "subgrid" };
    if (columns && columns.length > 0) f.options = columns;
    return f;
  }
  const name = control.getAttribute("datafieldname");
  const attr = name ? attrs.get(name) : undefined;
  return attr ? toField(attr, cellLabel) : null;
}

async function buildTabs(ctx: Ctx, doc: Document, attrs: Map<string, Attr>) {
  const tabs: unknown[] = [];
  const tabsEl = doc.getElementsByTagName("tabs")[0];
  for (const tab of tabsEl ? kids(tabsEl, "tab").filter((t) => !hidden(t)) : []) {
    const sections: unknown[] = [];
    for (const sec of Array.from(tab.getElementsByTagName("section")).filter((s) => !hidden(s))) {
      const fields: unknown[] = [];
      for (const cell of Array.from(sec.getElementsByTagName("cell")).filter((c) => !hidden(c))) {
        const control = kids(cell, "control")[0];
        if (!control) continue;
        const f = await controlToField(ctx, control, elLabel(cell), attrs);
        if (f) fields.push(f);
      }
      if (fields.length === 0) continue;
      const cols = parseInt(sec.getAttribute("columns") ?? "", 10);
      sections.push({
        name: elLabel(sec) || "Section",
        columns: Math.max(1, Math.min(3, Number.isNaN(cols) ? 1 : cols)),
        fields,
      });
    }
    if (sections.length > 0) tabs.push({ name: elLabel(tab) || "General", sections });
  }
  return tabs.length > 0 ? tabs : null;
}

function buildHeader(doc: Document, attrs: Map<string, Attr>) {
  const header = doc.documentElement && kids(doc.documentElement, "header")[0];
  const fields = Array.from(header?.getElementsByTagName("cell") ?? [])
    .filter((c) => !hidden(c))
    .map((c) => ({ cell: c, name: kids(c, "control")[0]?.getAttribute("datafieldname") }))
    .filter((x) => x.name && attrs.has(x.name))
    .map((x) => toField(attrs.get(x.name!)!, elLabel(x.cell)));
  return { fields: fields.slice(0, 4), dropped: Math.max(0, fields.length - 4) };
}

function buildTabsFromAttributes(attrs: Map<string, Attr>) {
  const fields = Array.from(attrs.values())
    .filter((a) => a.validForCreate && a.type !== "Virtual" && !a.isPrimaryId)
    .sort((a, b) => Number(b.isPrimaryName) - Number(a.isPrimaryName) || a.label.localeCompare(b.label))
    .slice(0, 24)
    .map((a) => toField(a));
  return [{ name: "General", sections: [{ name: "Details", columns: 2, fields }] }];
}

async function buildViews(ctx: Ctx, logicalName: string, attrs: Map<string, Attr>) {
  const r = await ctx.dv.query(
    `savedqueries?$select=name,layoutxml,isdefault&$filter=returnedtypecode eq '${lit(logicalName)}' and querytype eq 0 and statecode eq 0&$orderby=isdefault desc,name asc&$top=10`,
  );
  return (r.value ?? []).map((v) => {
    const view: Record<string, unknown> = { name: v.name };
    const cols = viewColumns(v.layoutxml, attrs);
    if (cols && cols.length > 0) view.columns = cols;
    return view;
  });
}

type Stage = { name: string; fields: string[] };

// clientdata nests StageStep objects; fields are the ControlStep entries (with dataFieldName) below each stage.
function collectStages(token: any, stage: Stage | null, stages: Stage[], attrs: Map<string, Attr>) {
  if (Array.isArray(token)) {
    for (const t of token) collectStages(t, stage, stages, attrs);
    return;
  }
  if (!token || typeof token !== "object") return;
  if (typeof token.__class === "string" && token.__class.startsWith("StageStep")) {
    stage = { name: token.description ?? "Stage", fields: [] };
    stages.push(stage);
  } else if (stage && typeof token.dataFieldName === "string") {
    let lbl = token.controlDisplayName;
    if (!lbl || !String(lbl).trim()) lbl = attrs.get(token.dataFieldName)?.label ?? token.dataFieldName;
    if (!stage.fields.includes(lbl)) stage.fields.push(lbl);
  }
  for (const v of Object.values(token)) collectStages(v, stage, stages, attrs);
}

async function buildBpf(dv: Dv, logicalName: string, attrs: Map<string, Attr>) {
  const r = await dv.query(
    `workflows?$select=name,clientdata&$filter=category eq 4 and primaryentity eq '${lit(logicalName)}' and type eq 1 and statecode eq 1&$orderby=name&$top=1`,
  );
  const wf = r.value?.[0];
  const stages: Stage[] = [];
  if (!wf?.clientdata) return { name: null as string | null, stages };
  collectStages(JSON.parse(wf.clientdata), null, stages, attrs);
  return { name: wf.name as string, stages };
}

export async function buildSpec(dv: Dv, logicalName: string, formId?: string) {
  const ctx = new Ctx(dv);
  const meta = await ctx.get(logicalName);
  const attrs = meta.attrs;
  const display = meta.display ?? logicalName;
  const spec: Record<string, unknown> = { entity: logicalName, entityDisplayName: display };
  if (meta.plural) spec.pluralName = meta.plural;
  spec.status = "existing";
  spec.title = "Sample " + display;
  spec.subtitle = display;

  const notes: string[] = [];
  let form: any;
  if (formId) {
    form = await dv.query(`systemforms(${formId})?$select=formxml,name`);
  } else {
    const r = await dv.query(
      `systemforms?$select=formxml,name&$filter=objecttypecode eq '${lit(logicalName)}' and type eq 2 and formactivationstate eq 1&$orderby=isdefault desc,name asc&$top=1`,
    );
    form = r.value?.[0];
  }
  let tabs: unknown[] | null = null;
  if (form?.formxml) {
    const doc = parse(form.formxml);
    tabs = await buildTabs(ctx, doc, attrs);
    const h = buildHeader(doc, attrs);
    if (h.fields.length > 0) spec.headerFields = h.fields;
    if (h.dropped > 0) notes.push(`${h.dropped} header field(s) beyond the first 4 skipped`);
  }
  notes.unshift(tabs ? `form "${form.name}"` : "no main form, so columns were listed");
  spec.tabs = tabs ?? buildTabsFromAttributes(attrs);

  try {
    const views = await buildViews(ctx, logicalName, attrs);
    if (views.length > 0) {
      spec.views = views;
      notes.push(`${views.length} view(s)`);
    }
  } catch (e) {
    notes.push("views skipped: " + (e as Error).message);
  }
  try {
    const bpf = await buildBpf(dv, logicalName, attrs);
    if (bpf.stages.length > 0) {
      spec.processName = bpf.name;
      spec.stages = bpf.stages;
      notes.push(`process "${bpf.name}"`);
    }
  } catch (e) {
    notes.push("process skipped: " + (e as Error).message);
  }
  return { spec, summary: `Imported ${display}: ` + notes.join(", ") };
}
