import type { ReactNode } from "react";
import {
  Button, Divider, Avatar, FluentProvider, Menu, MenuItem, MenuItemRadio, MenuList, MenuPopover, MenuTrigger, makeStyles, tokens, mergeClasses,
} from "@fluentui/react-components";
import {
  Add16Regular, ArrowLeft20Regular, ChevronUpDown16Regular, Navigation24Regular, Search24Regular, Settings24Regular, MoreHorizontal24Regular,
} from "@fluentui/react-icons";
import type { FormSpec } from "../schema/spec";
import { DEFAULT_APP_NAME, DEFAULT_BRAND, DEFAULT_USER, activeAreaIndex, commandListFor, getCommandList, getNav } from "../schema/defaults";
import { addArea, addListItem, moveListItem, setActiveArea, updateListItem, patchSpec, type Selection } from "../editing/ops";
import { useReorder } from "../editing/dnd";
import { iconFor } from "./icons";
import { fluentTheme, presetFor } from "../schema/themes";
import { InlineText } from "./InlineText";

const areaColors = ["#0078d4", "#8764b8", "#038387", "#ca5010", "#498205", "#c239b3"];
const areaColor = (i: number) => areaColors[i % areaColors.length];
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

const useStyles = makeStyles({
  root: { display: "flex", flexDirection: "column", height: "100%" },
  topBar: {
    height: "48px", display: "flex", alignItems: "center",
    gap: "12px", padding: "0 12px", flexShrink: 0,
  },
  appName: { fontWeight: tokens.fontWeightSemibold, color: "inherit", padding: "2px 6px", borderRadius: "2px", display: "flex", alignItems: "center", gap: "8px" },
  logo: { height: "28px", maxWidth: "120px", objectFit: "contain" },
  spacer: { flex: 1 },
  main: { flex: 1, display: "flex", minHeight: 0 },
  nav: {
    width: "200px", backgroundColor: tokens.colorNeutralBackground3, borderRight: `1px solid ${tokens.colorNeutralStroke2}`,
    flexShrink: 0, display: "flex", flexDirection: "column",
  },
  navItems: { flex: 1, overflow: "auto", padding: "8px 0" },
  areaSwitch: {
    display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px", cursor: "pointer", flexShrink: 0,
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`, fontSize: tokens.fontSizeBase300,
    ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover },
  },
  areaBadge: {
    width: "24px", height: "24px", borderRadius: "4px", display: "flex", alignItems: "center", justifyContent: "center",
    fontSize: "11px", fontWeight: tokens.fontWeightSemibold, color: "white", flexShrink: 0,
  },
  navItem: {
    display: "flex", alignItems: "center", gap: "8px", padding: "8px 16px", fontSize: tokens.fontSizeBase300,
    borderLeft: "3px solid transparent", "& svg": { width: "20px", height: "20px" },
  },
  navActive: { borderLeft: `3px solid ${tokens.colorBrandForeground1}`, backgroundColor: tokens.colorNeutralBackground1 },
  navGroup: { padding: "12px 16px 4px", color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
  content: { flex: 1, display: "flex", flexDirection: "column", minWidth: 0 },
  commandBar: {
    display: "flex", alignItems: "center", gap: "2px", padding: "4px 12px", backgroundColor: tokens.colorNeutralBackground1,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`, flexShrink: 0, overflow: "hidden",
  },
  cmd: {
    display: "flex", alignItems: "center", gap: "6px", padding: "5px 10px", borderRadius: "4px", fontSize: tokens.fontSizeBase300,
    whiteSpace: "nowrap", "& svg": { width: "20px", height: "20px" },
  },
  editable: { cursor: "grab", ":hover": { backgroundColor: tokens.colorNeutralBackground1Hover } },
  selected: { outline: `2px solid ${tokens.colorBrandStroke1}`, outlineOffset: "-2px", backgroundColor: tokens.colorBrandBackground2 },
  selectedDark: { outline: "2px solid currentColor", outlineOffset: "-2px" },
  over: { boxShadow: `inset 0 0 0 2px ${tokens.colorBrandStroke1}` },
  form: { flex: 1, minHeight: 0 },
});

type Props = {
  spec: FormSpec;
  editable: boolean;
  selection: Selection;
  onSelect: (s: Selection) => void;
  onChange: (spec: FormSpec) => void;
  children: ReactNode;
  connectedUser?: string | null;
  pageKind?: "form" | "view" | "dashboard";
  activeNav?: number;
  onNavigate?: (i: number) => void;
  onBack?: () => void;
  navIcons?: (string | undefined)[];
};

export function Shell({ spec, editable, selection, onSelect, onChange, children, connectedUser, pageKind = "form", activeNav = -1, onNavigate, onBack, navIcons }: Props) {
  const s = useStyles();
  const preset = presetFor(spec.theme);
  const barIcon = { color: preset.barText };
  const nav = getNav(spec);
  const isForm = pageKind === "form";
  const list = commandListFor(pageKind);
  const commands = getCommandList(spec, list);
  const cmdEditable = editable;
  const cmd = (i: number): Selection => ({ kind: "command", i, ...(list === "commands" ? {} : { list }) });
  const appName = spec.appName ?? DEFAULT_APP_NAME;
  const userName = spec.userName ?? connectedUser ?? DEFAULT_USER;
  const areas = spec.areas ?? [];
  const activeArea = activeAreaIndex(spec);
  const newArea = () => {
    const next = addArea(spec);
    onChange(next);
    onSelect({ kind: "area", i: next.areas!.length - 1 });
  };

  const navDnd = useReorder("nav", editable, (from, to) => { onChange(moveListItem(spec, "nav", from, to)); onSelect({ kind: "nav", i: to }); });
  const cmdDnd = useReorder("commands", cmdEditable, (from, to) => { onChange(moveListItem(spec, list, from, to)); onSelect(cmd(to)); });

  const pick = (sel: Selection) => (e: React.MouseEvent) => { e.stopPropagation(); if (editable) onSelect(sel); };
  const is = (kind: string, i?: number) => selection?.kind === kind && (i === undefined || (selection as { i: number }).i === i);

  return (
    <FluentProvider theme={fluentTheme(preset)} style={{ height: "100%" }}>
    <div className={s.root} onClick={() => editable && onSelect(null)}>
      <div className={s.topBar} style={{ backgroundColor: preset.bar, color: preset.barText }}>
        <Button appearance="transparent" icon={<Navigation24Regular style={barIcon} />} aria-label="Menu" />
        <span
          className={mergeClasses(s.appName, editable && s.editable, is("brand") && s.selectedDark)}
          style={{ cursor: editable ? "pointer" : undefined }}
          onClick={pick({ kind: "brand" })}
        >
          {spec.logo && <img src={spec.logo} alt="" className={s.logo} />}
          <InlineText value={spec.brandName ?? DEFAULT_BRAND} editable={editable} onCommit={(v) => onChange(patchSpec(spec, { brandName: v }))} />
        </span>
        <Divider vertical style={{ height: 20 }} />
        <span
          className={mergeClasses(s.appName, editable && s.editable, is("app") && s.selectedDark)}
          style={{ cursor: editable ? "pointer" : undefined }}
          onClick={pick({ kind: "app" })}
        >
          <InlineText value={appName} editable={editable} onCommit={(v) => onChange(patchSpec(spec, { appName: v }))} />
        </span>
        <div className={s.spacer} />
        <Button appearance="transparent" icon={<Search24Regular style={barIcon} />} aria-label="Search" />
        <Button appearance="transparent" icon={<Settings24Regular style={barIcon} />} aria-label="Settings" />
        <span
          className={mergeClasses(s.appName, editable && s.editable, is("user") && s.selectedDark)}
          style={{ display: "flex", alignItems: "center", gap: 8, cursor: editable ? "pointer" : undefined }}
          onClick={pick({ kind: "user" })}
        >
          <InlineText value={userName} editable={editable} onCommit={(v) => onChange(patchSpec(spec, { userName: v }))} style={{ fontWeight: 400, fontSize: 13 }} />
          <Avatar name={userName} size={28} />
        </span>
      </div>
      <div className={s.main}>
        <nav className={s.nav}>
          <div className={s.navItems}>
          {nav.map((n, i) => {
            const sel = is("nav", i);
            const common = {
              ...navDnd.bind(i),
              onClick: (e: React.MouseEvent) => { pick({ kind: "nav", i })(e); if (!n.group) onNavigate?.(i); },
            };
            const rename = (label: string) => onChange(updateListItem(spec, "nav", i, { label }));
            return n.group ? (
              <div key={i} {...common} className={mergeClasses(s.navGroup, editable && s.editable, sel && s.selected, navDnd.isOver(i) && s.over)}>
                <InlineText value={n.label} editable={editable} onCommit={rename} />
              </div>
            ) : (
              <div key={i} {...common} className={mergeClasses(s.navItem, i === activeNav && s.navActive, editable && s.editable, sel && s.selected, navDnd.isOver(i) && s.over)}>
                {(n.icon || navIcons?.[i]) && iconFor(n.icon || navIcons?.[i], n.label)}
                <InlineText value={n.label} editable={editable} onCommit={rename} />
              </div>
            );
          })}
          {editable && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, padding: "8px 12px" }}>
              <Button size="small" appearance="subtle" icon={<Add16Regular />} onClick={(e) => { e.stopPropagation(); onChange(addListItem(spec, "nav", { label: "New item" })); onSelect({ kind: "nav", i: nav.length }); }}>Item</Button>
              <Button size="small" appearance="subtle" icon={<Add16Regular />} onClick={(e) => { e.stopPropagation(); onChange(addListItem(spec, "nav", { label: "New group", group: true })); onSelect({ kind: "nav", i: nav.length }); }}>Group</Button>
              <Button size="small" appearance="subtle" icon={<Add16Regular />} onClick={(e) => { e.stopPropagation(); newArea(); }}>Area</Button>
            </div>
          )}
          </div>
          {areas.length > 0 && (
            <Menu positioning="above-start">
              <MenuTrigger disableButtonEnhancement>
                <div
                  className={mergeClasses(s.areaSwitch, is("area") && s.selected)}
                  title="Change area"
                  onClick={(e) => { e.stopPropagation(); if (editable) onSelect({ kind: "area", i: activeArea }); }}
                >
                  <span className={s.areaBadge} style={{ backgroundColor: areaColor(activeArea) }}>{initials(areas[activeArea].name)}</span>
                  <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{areas[activeArea].name}</span>
                  <ChevronUpDown16Regular />
                </div>
              </MenuTrigger>
              <MenuPopover>
                <MenuList
                  checkedValues={{ area: [String(activeArea)] }}
                  onCheckedValueChange={(_, d) => {
                    const i = Number(d.checkedItems[0]);
                    onChange(setActiveArea(spec, i));
                    onSelect(editable ? { kind: "area", i } : null);
                  }}
                >
                  {areas.map((a, i) => (
                    <MenuItemRadio
                      key={i} name="area" value={String(i)}
                      icon={<span className={s.areaBadge} style={{ backgroundColor: areaColor(i), width: 20, height: 20, fontSize: 10 }}>{initials(a.name)}</span>}
                    >
                      {a.name}
                    </MenuItemRadio>
                  ))}
                  {editable && <MenuItem icon={<Add16Regular />} onClick={newArea}>New area</MenuItem>}
                </MenuList>
              </MenuPopover>
            </Menu>
          )}
        </nav>
        <div className={s.content}>
          <div className={s.commandBar}>
            {onBack && (
              <Button
                appearance="subtle" icon={<ArrowLeft20Regular />} aria-label="Back" title="Back"
                onClick={(e) => { e.stopPropagation(); onBack(); }}
              />
            )}
            {commands.map((c, i) => (
              <div
                key={i}
                {...cmdDnd.bind(i)}
                className={mergeClasses(s.cmd, cmdEditable && s.editable, is("command", i) && ((selection as { list?: string }).list ?? "commands") === list && s.selected, cmdDnd.isOver(i) && s.over)}
                onClick={pick(cmd(i))}
              >
                {iconFor(c.icon, c.label)}
                <InlineText value={c.label} editable={cmdEditable} onCommit={(label) => onChange(updateListItem(spec, list, i, { label }))} />
              </div>
            ))}
            {cmdEditable && (
              <Button
                size="small" appearance="subtle" icon={<Add16Regular />} title="Add ribbon button"
                onClick={(e) => { e.stopPropagation(); onChange(addListItem(spec, list, { label: "New button" })); onSelect(cmd(commands.length)); }}
              />
            )}
            <div className={s.cmd}><MoreHorizontal24Regular /></div>
          </div>
          <div className={s.form}>{children}</div>
        </div>
      </div>
    </div>
    </FluentProvider>
  );
}
