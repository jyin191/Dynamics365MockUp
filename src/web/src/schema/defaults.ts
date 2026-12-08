import type { Command, Dashboard, FormSpec, NavItem, View } from "./spec";

export const DEFAULT_APP_NAME = "Sales Hub";
export const DEFAULT_BRAND = "Dynamics 365";
export const DEFAULT_USER = "Alex Johnson";

export function pluralize(name: string): string {
  if (/[^aeiou]y$/i.test(name)) return name.slice(0, -1) + "ies";
  if (/(s|x|ch|sh)$/i.test(name)) return name + (/s$/i.test(name) && !/ss$/i.test(name) ? "" : "es");
  return name + "s";
}

export const pluralName = (spec: { entityDisplayName: string; pluralName?: string }): string =>
  spec.pluralName ?? pluralize(spec.entityDisplayName);

export function defaultNav(spec: FormSpec): NavItem[] {
  const plural = pluralName(spec);
  const entities = Array.from(new Set([plural, "Contacts", "Leads", "Opportunities"]));
  return [
    { label: "Home", icon: "home" },
    { label: "Recent", icon: "recent" },
    { label: "Pinned", icon: "pin" },
    { label: "My Work", group: true },
    { label: "Dashboards", icon: "board" },
    { label: "Customers", group: true },
    ...entities.map((label): NavItem => ({ label })),
  ];
}

export const defaultCommands: Command[] = [
  { label: "Save" },
  { label: "Save & Close" },
  { label: "New" },
  { label: "Deactivate" },
  { label: "Delete" },
  { label: "Refresh" },
  { label: "Assign" },
  { label: "Share" },
  { label: "Email a Link" },
];

export const newAreaNav = (): NavItem[] => [{ label: "New group", group: true }, { label: "New item" }];

export const activeAreaIndex = (spec: FormSpec): number =>
  Math.max(0, Math.min(spec.activeArea ?? 0, (spec.areas?.length ?? 1) - 1));

export function getNav(spec: FormSpec): NavItem[] {
  if (spec.areas?.length) return spec.areas[activeAreaIndex(spec)].nav ?? newAreaNav();
  return spec.nav ?? defaultNav(spec);
}

export const getCommands = (spec: FormSpec): Command[] => spec.commands ?? defaultCommands;

// The three ribbons: a table's form, a table's list view, and dashboards (shared by all).
export type CommandList = "commands" | "viewCommands" | "dashboardCommands";
export const commandListFor = (pageKind: "form" | "view" | "dashboard"): CommandList =>
  pageKind === "form" ? "commands" : pageKind === "view" ? "viewCommands" : "dashboardCommands";
export function getCommandList(spec: FormSpec, list: CommandList): Command[] {
  if (list === "viewCommands") return spec.viewCommands ?? defaultViewCommands;
  if (list === "dashboardCommands") return spec.dashboardCommands ?? defaultDashboardCommands;
  return getCommands(spec);
}

export const defaultRelated = ["Activities", "Connections", "Contacts", "Opportunities", "Audit History"];
export const getRelated = (spec: FormSpec): string[] => (spec.related ?? defaultRelated).filter((r) => r.trim());

export function singular(label: string): string {
  if (/ies$/i.test(label)) return label.slice(0, -3) + "y";
  if (/(ches|shes|xes|sses)$/i.test(label)) return label.slice(0, -2);
  if (/s$/i.test(label) && !/ss$/i.test(label)) return label.slice(0, -1);
  return label;
}

export const defaultViewCommands: Command[] = [
  { label: "Show Chart", icon: "chart" }, { label: "New" }, { label: "Delete" }, { label: "Refresh" },
  { label: "Email a Link" }, { label: "Flow", icon: "play" }, { label: "Run Report", icon: "print" },
  { label: "Excel Templates", icon: "document" }, { label: "Export to Excel", icon: "download" },
];

export const defaultDashboardCommands: Command[] = [
  { label: "New" }, { label: "Save As", icon: "save" }, { label: "Set As Default", icon: "check" }, { label: "Refresh All", icon: "refresh" },
];

export const getViews = (spec: { entityDisplayName: string; pluralName?: string; views?: View[] }): View[] =>
  spec.views?.length ? spec.views : [{ name: "Active " + pluralName(spec) }, { name: "My Active " + pluralName(spec) }];

export function defaultDashboard(spec: FormSpec): Dashboard {
  return {
    name: "Sales Dashboard",
    columns: 2,
    components: [
      { title: "Opportunities by Stage", chart: "column", labels: ["Qualify", "Develop", "Propose", "Close"] },
      { title: `${pluralName(spec)} by Industry`, chart: "donut" },
      { title: "My Activities", type: "list", table: "Activities" },
      { title: "Revenue Trend", chart: "line" },
    ],
  };
}

export const getDashboards = (spec: FormSpec): Dashboard[] => spec.dashboards?.length ? spec.dashboards : [defaultDashboard(spec)];
