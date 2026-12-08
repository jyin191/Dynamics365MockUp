import { z } from "zod";

export const fieldTypes = [
  "text", "multiline", "email", "phone", "url", "number", "currency", "percent",
  "date", "datetime", "choice", "twoOptions", "lookup", "button", "subgrid", "timeline",
] as const;
// Form components that render full-width instead of as a label/value row.
export const wideTypes: readonly FieldType[] = ["subgrid", "timeline"];
export type FieldType = (typeof fieldTypes)[number];

const fieldObject = z.object({
  label: z.string().min(1),
  type: z.enum(fieldTypes).optional(),
  required: z.boolean().optional(),
  locked: z.boolean().optional(),
  value: z.string().optional(),
  // choice/lookup: options; subgrid: column names; timeline: "type: subject" entries.
  options: z.array(z.string()).optional(),
  rows: z.number().int().min(0).max(20).optional(), // subgrid record count
});

// Shorthand: "Account Name*", "Industry (choice)", "Owner (lookup)*", "Rating !" (locked).
function parseShorthand(s: string) {
  let label = s.trim();
  let required = false;
  let locked = false;
  let type: string | undefined;
  if (label.endsWith("*")) { required = true; label = label.slice(0, -1).trim(); }
  if (label.endsWith("!")) { locked = true; label = label.slice(0, -1).trim(); }
  const m = label.match(/^(.*)\((\w+)\)$/);
  if (m) { label = m[1].trim(); type = m[2]; }
  return { label, required: required || undefined, locked: locked || undefined, type };
}

export const fieldSchema = z.preprocess(
  (v) => (typeof v === "string" ? parseShorthand(v) : v),
  fieldObject
);

export const sectionSchema = z.object({
  name: z.string(),
  columns: z.number().int().min(1).max(3).default(2),
  fields: z.array(fieldSchema),
});

export const tabSchema = z.object({
  name: z.string(),
  sections: z.array(sectionSchema),
});

const asLabel = (v: unknown) => (typeof v === "string" ? { label: v } : v);
const asLabel2 = (v: unknown) => (typeof v === "string" ? { name: v } : v);

export const navItemSchema = z.preprocess(asLabel, z.object({
  label: z.string(),
  group: z.boolean().optional(), // a group heading rather than a link
  icon: z.string().optional(),
  active: z.boolean().optional(),
  // What the item opens: a table (logical, display or plural name) or "dashboard" / "dashboard:Name".
  // When omitted it is guessed from the label.
  target: z.string().optional(),
}));

export const commandSchema = z.preprocess(asLabel, z.object({
  label: z.string(),
  icon: z.string().optional(),
}));

export const stageSchema = z.preprocess(asLabel2, z.object({
  name: z.string(),
  fields: z.array(z.string()).optional(), // shown in the stage flyout
}));

// A sitemap area; each has its own navigation. Switched from the bottom of the left nav.
export const areaSchema = z.preprocess(asLabel2, z.object({
  name: z.string(),
  nav: z.array(navItemSchema).optional(),
}));

export const viewSchema = z.preprocess(asLabel2, z.object({
  name: z.string(),
  columns: z.array(z.string()).optional(), // "Label" or "Label (type)"; defaults to the form's first fields
  rows: z.number().int().min(0).max(50).optional(),
}));

export const chartKinds = ["column", "bar", "line", "pie", "donut"] as const;

export const dashboardComponentSchema = z.preprocess(
  (v) => (typeof v === "string" ? { title: v } : v),
  z.object({
    title: z.string(),
    type: z.enum(["chart", "list"]).optional(), // default chart
    chart: z.enum(chartKinds).optional(),
    labels: z.array(z.string()).optional(), // chart categories
    table: z.string().optional(), // list: which table's records
    rows: z.number().int().min(0).max(20).optional(),
  }),
);

export const dashboardSchema = z.preprocess(asLabel2, z.object({
  name: z.string(),
  columns: z.number().int().min(1).max(3).optional(),
  components: z.array(dashboardComponentSchema).optional(),
}));

// Everything that belongs to one table: its form, views and record title.
const tableShape = {
  entity: z.string(),
  entityDisplayName: z.string(),
  pluralName: z.string().optional(),
  status: z.enum(["new", "existing"]).optional(), // new = still to be created in Dataverse
  icon: z.string().optional(), // built-in icon name or an image data URL
  title: z.string(),
  subtitle: z.string().optional(),
  commands: z.array(commandSchema).optional(),
  viewCommands: z.array(commandSchema).optional(), // the table's list (view) ribbon
  processName: z.string().optional(),
  activeStage: z.number().int().min(0).optional(),
  stages: z.array(stageSchema).optional(),
  headerFields: z.array(fieldSchema).max(4).optional(),
  tabs: z.array(tabSchema).min(1),
  related: z.array(z.string()).optional(), // Related tab menu; [] hides the tab
  views: z.array(viewSchema).optional(),
};

// Additional tables only need a name; the rest is generated until edited.
export const tableSchema = z.preprocess(
  (v) => (typeof v === "string" ? { entityDisplayName: v } : v),
  z.object({
    ...tableShape,
    entity: z.string().optional(),
    title: z.string().optional(),
    tabs: z.array(tabSchema).min(1).optional(),
  }),
);

export const formSpecSchema = z.object({
  appName: z.string().optional(),
  brandName: z.string().optional(),
  userName: z.string().optional(),
  theme: z.string().optional(), // preset key, see themes.ts
  logo: z.string().optional(), // image data URL shown in the top bar
  areas: z.array(areaSchema).optional(), // when set, nav lives inside the areas
  activeArea: z.number().int().min(0).optional(),
  nav: z.array(navItemSchema).optional(),
  ...tableShape, // the main table
  tables: z.array(tableSchema).optional(), // additional tables
  dashboards: z.array(dashboardSchema).optional(),
  dashboardCommands: z.array(commandSchema).optional(),
});

export type Area = z.infer<typeof areaSchema>;
export type View = z.infer<typeof viewSchema>;
export type Dashboard = z.infer<typeof dashboardSchema>;
export type DashboardComponent = z.infer<typeof dashboardComponentSchema>;
export type TableSpec = z.infer<typeof tableSchema>;
export type Stage = z.infer<typeof stageSchema>;
export type NavItem = z.infer<typeof navItemSchema>;
export type Command = z.infer<typeof commandSchema>;
export type Field = z.infer<typeof fieldObject>;
export type Section = z.infer<typeof sectionSchema>;
export type Tab = z.infer<typeof tabSchema>;
export type FormSpec = z.infer<typeof formSpecSchema>;
export type FormSpecInput = z.input<typeof formSpecSchema>;
