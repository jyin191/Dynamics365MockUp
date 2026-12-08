import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Menu, MenuDivider, MenuItem, MenuItemRadio, MenuList, MenuPopover, MenuTrigger, Spinner, Switch, makeStyles, tokens } from "@fluentui/react-components";
import {
  ArrowExportUp20Regular, ArrowReset20Regular, Code20Regular, Color20Regular, Delete20Regular, ImageAdd20Regular, DatabaseArrowDown20Regular, DocumentText20Regular, FolderOpen20Regular,
  Globe20Regular, Image20Regular, TableAdd20Regular, Markdown20Regular, PanelRight20Regular, Save20Regular,
} from "@fluentui/react-icons";
import { isHosted, listen, send } from "./bridge";
import { Shell } from "./components/Shell";
import { FormRenderer } from "./components/FormRenderer";
import { SpecEditor, type TextLoad } from "./components/SpecEditor";
import { ImportDialog } from "./components/ImportDialog";
import { NewTableDialog } from "./components/NewTableDialog";
import { PropertiesPanel } from "./components/PropertiesPanel";
import { ViewPage } from "./components/ViewPage";
import { DashboardPage } from "./components/DashboardPage";
import { Splitter, usePersistedWidth } from "./components/Splitter";
import type { FormSpec } from "./schema/spec";
import { initialSpec, initialText, pretty, validate } from "./schema/draft";
import { accountForm } from "./data/accountForm";
import { patchSpec, removeSelection, type Selection } from "./editing/ops";
import { pickImage } from "./editing/image";
import { DEFAULT_THEME, presetFor, themePresets, type ThemePreset } from "./schema/themes";
import { capture, exportPng, saveText } from "./editing/exportPng";
import { buildDesignDoc, docFileName, docPages, type Shots } from "./docs/designDoc";
import { toHtml, toMarkdown, toWord } from "./docs/render";
import { getDashboards, getNav } from "./schema/defaults";
import {
  activeNavIndex, importTable, isGenerated, mainRef, mergeTable, projectTable, refFor, removeTable, resolveNav, type Page, type TableRef,
} from "./model/tables";

const JSON_DEFAULT = 380;
const PANEL_DEFAULT = 260;

const useStyles = makeStyles({
  root: { display: "flex", height: "100%", overflow: "hidden" },
  json: { flexShrink: 0, minWidth: 0, height: "100%" },
  center: { flex: 1, minWidth: "320px", display: "flex", flexDirection: "column" },
  hidden: { display: "none" },
  sep: { width: "1px", alignSelf: "stretch", margin: "4px 2px", backgroundColor: tokens.colorNeutralStroke2 },
  strip: {
    display: "flex", alignItems: "center", gap: "6px", padding: "2px 8px", flexShrink: 0, whiteSpace: "nowrap", overflow: "hidden",
    "& > *:not([data-note])": { flexShrink: 0 },
    backgroundColor: tokens.colorNeutralBackground3, borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  note: { marginLeft: "auto", minWidth: 0, fontSize: "12px", color: tokens.colorNeutralForeground3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  shell: { flex: 1, minHeight: 0 },
  panel: { flexShrink: 0, minWidth: 0, height: "100%" },
});

// The top bar colour beside the accent colour.
function Swatch({ preset }: { preset: ThemePreset }) {
  return (
    <span style={{ display: "inline-flex", width: 20, height: 20, borderRadius: 3, overflow: "hidden", border: `1px solid ${tokens.colorNeutralStroke1}` }}>
      <span style={{ flex: 1, background: preset.bar }} />
      <span style={{ flex: 1, background: preset.accent ?? "#0f6cbd" }} />
    </span>
  );
}

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

export function App() {
  const s = useStyles();
  const [connection, setConnection] = useState<string | null>(null);
  const [connectedUser, setConnectedUser] = useState<string | null>(null);
  const [spec, setSpec] = useState<FormSpec>(initialSpec);
  const [selection, setSelection] = useState<Selection>(null);
  const [editMode, setEditMode] = useState(true);
  const [showJson, setShowJson] = useState(true);
  const [showPanel, setShowPanel] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [note, setNote] = useState("");
  const [jsonWidth, setJsonWidth] = usePersistedWidth("xrmmockup.jsonWidth", JSON_DEFAULT, 220, 1200);
  const [panelWidth, setPanelWidth] = usePersistedWidth("xrmmockup.panelWidth", PANEL_DEFAULT, 200, 600);
  const shotRef = useRef<HTMLDivElement>(null);
  const onSpec = useCallback((next: FormSpec) => setSpec(next), []);
  const [fileName, setFileName] = useState<string | null>(null);
  const [load, setLoad] = useState<TextLoad>();
  const [importing, setImporting] = useState(false);
  const closeImport = useCallback(() => setImporting(false), []);
  const [creating, setCreating] = useState(false);
  const importError = useCallback((m: string) => setNote(`Error: ${m}`), []);
  const textRef = useRef(initialText);
  const onText = useCallback((t: string) => { textRef.current = t; }, []);
  const specRef = useRef(spec);
  specRef.current = spec;
  const loadText = (text: string) => setLoad((l) => ({ text, seq: (l?.seq ?? 0) + 1 }));
  const [page, setPage] = useState<Page>(() => ({ kind: "form", table: mainRef(initialSpec) }));
  const ref = page.kind === "dashboard" ? null : page.table;

  // Keep the page on the main table when its names are edited (e.g. in the JSON).
  const lastMain = useRef(mainRef(spec));
  useEffect(() => {
    const prev = lastMain.current;
    const now = mainRef(spec);
    lastMain.current = now;
    if (prev.entity !== now.entity || prev.pluralName !== now.pluralName || prev.entityDisplayName !== now.entityDisplayName) {
      setPage((p) => (p.kind !== "dashboard" && p.table.entity === prev.entity ? { ...p, table: now } : p));
    }
  }, [spec]);

  // Editors work on the current table's projection of the spec; edits are merged back.
  const pageSpec = useMemo(() => (ref ? projectTable(spec, ref) : spec), [spec, ref]);
  const onPageSpec = useCallback((next: FormSpec) => {
    if (!ref) { setSpec(next); return; }
    setSpec((cur) => mergeTable(cur, ref, next));
    // Follow the table if its names were edited.
    const moved = mainRef(next);
    if (moved.entity !== ref.entity || moved.entityDisplayName !== ref.entityDisplayName || moved.pluralName !== ref.pluralName) {
      setPage((p) => (p.kind === "dashboard" ? p : { ...p, table: moved }));
    }
  }, [ref]);

  const go = (p: Page) => { setPage(p); setSelection((cur) => (cur?.kind === "nav" || cur?.kind === "area" || cur?.kind === "app" || cur?.kind === "brand" || cur?.kind === "user" ? cur : null)); };
  const openRecord = (table: TableRef, title: string) => go({ kind: "form", table, recordTitle: title });
  const navigate = (i: number) => {
    const p = resolveNav(spec, getNav(spec)[i]);
    if (p) go(p);
  };

  useEffect(() => {
    const off = listen((msg) => {
      if (msg.type === "hello") {
        setConnection(msg.connection);
        if (msg.userName !== undefined) setConnectedUser(msg.userName);
      } else if (msg.type === "pngSaved" || msg.type === "fileSaved") {
        setNote(`Exported ${msg.fileName}`);
      } else if (msg.type === "specLoaded" && msg.imported) {
        // An imported table joins the current app instead of replacing it.
        const imported = validate(msg.json).spec;
        if (imported) { setSpec(importTable(specRef.current, imported)); setNote(msg.note ?? "Imported"); }
        else { loadText(msg.json); setShowJson(true); setNote("Import returned an invalid spec; see the JSON panel"); }
      } else if (msg.type === "specLoaded") {
        loadText(msg.json);
        setFileName(msg.fileName);
        if (!validate(msg.json).spec) setShowJson(true);
        setNote(msg.note ?? `Opened ${msg.fileName}`);
      } else if (msg.type === "specSaved") {
        setFileName(msg.fileName);
        setNote(`Saved ${msg.fileName}`);
      } else if (msg.type === "error") {
        setNote(`Error: ${msg.message}`);
      }
    });
    send({ type: "ready" });
    return off;
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== "Delete" || !selection || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      setSpec((cur) => (ref ? mergeTable(cur, ref, removeSelection(projectTable(cur, ref), selection)) : removeSelection(cur, selection)));
      setSelection(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection, ref]);

  const save = () => {
    const name = (fileName ?? `${spec.entity || "mockup"}.mockup.json`).replace(/^.*[\\/]/, "");
    const json = validate(textRef.current).spec ? textRef.current : pretty(spec);
    if (isHosted) send({ type: "saveSpec", suggestedName: name, json });
    else { saveText(name, json, "application/json"); setNote(`Saved ${name}`); }
  };

  const startFromSample = () => {
    loadText(pretty(accountForm));
    setFileName(null);
    setPage({ kind: "form", table: mainRef(validate(pretty(accountForm)).spec!) });
    setSelection(null);
    setNote("Started from the sample");
  };

  // Render without edit chrome (outlines, + buttons), capture, then restore.
  const doExport = async () => {
    if (!shotRef.current) return;
    setExporting(true);
    setNote("");
    try {
      await nextFrame();
      const name = page.kind === "dashboard" ? getDashboards(spec)[page.d]?.name ?? "dashboard"
        : page.kind === "view" ? `${page.table.pluralName}-view` : `${pageSpec.entity}-${page.recordTitle ?? pageSpec.title}`;
      await exportPng(shotRef.current, name);
    } catch (e) {
      setNote(`Export failed: ${(e as Error).message}`);
    } finally {
      setExporting(false);
    }
  };

  // Steps through every page to screenshot it, then builds the design document.
  const exportDoc = async (format: "html" | "word" | "md") => {
    if (!shotRef.current) return;
    const back = page;
    setExporting(true);
    setNote("");
    try {
      const shots: Shots = {};
      if (format !== "md") {
        const pages = docPages(spec);
        for (const [i, p] of pages.entries()) {
          setNote(`Capturing page ${i + 1} of ${pages.length}...`);
          setPage(p.page);
          await nextFrame();
          await new Promise((r) => setTimeout(r, 100));
          shots[p.key] = await capture(shotRef.current);
        }
      }
      const blocks = buildDesignDoc(spec, { connection });
      const base = docFileName(spec);
      const name = base + (format === "md" ? ".md" : format === "word" ? ".doc" : ".html");
      if (format === "md") saveText(name, toMarkdown(blocks), "text/markdown");
      else if (format === "word") saveText(name, toWord(blocks, shots), "application/msword");
      else saveText(name, toHtml(blocks, shots), "text/html");
      setNote(isHosted ? "" : `Exported ${name}`);
    } catch (e) {
      setNote(`Export failed: ${(e as Error).message}`);
    } finally {
      setPage(back);
      setExporting(false);
    }
  };

  const uploadLogo = async () => {
    const logo = await pickImage(128);
    if (logo) setSpec((cur) => patchSpec(cur, { logo }));
  };
  // Navigation items without their own icon show their table's icon.
  const navIcons = useMemo(() => getNav(spec).map((n) => {
    const p = resolveNav(spec, n);
    return p && p.kind !== "dashboard" ? projectTable(spec, p.table).icon : undefined;
  }), [spec]);

  const editable = editMode && !exporting;
  const sel = exporting ? null : selection;

  return (
    <div className={s.root}>
      {/* Stays mounted while hidden so the text (even if invalid) survives collapsing the panel. */}
      <div className={showJson ? s.json : s.hidden} style={{ width: jsonWidth }}>
        <SpecEditor spec={spec} onSpec={onSpec} load={load} onText={onText} />
      </div>
      {showJson && <Splitter side="left" width={jsonWidth} onWidth={setJsonWidth} onReset={() => setJsonWidth(JSON_DEFAULT)} />}
      <div className={s.center}>
        <div className={s.strip}>
          <Menu>
            <MenuTrigger disableButtonEnhancement>
              <Button size="small" appearance="subtle" icon={<FolderOpen20Regular />}>Open</Button>
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                <MenuItem icon={<FolderOpen20Regular />} disabled={!isHosted} onClick={() => send({ type: "openSpec" })}>Open mockup file...</MenuItem>
                <MenuItem icon={<ArrowReset20Regular />} onClick={startFromSample}>Start from the sample</MenuItem>
              </MenuList>
            </MenuPopover>
          </Menu>
          <Button size="small" appearance="subtle" icon={<Save20Regular />} onClick={save}>Save</Button>
          <Menu>
            <MenuTrigger disableButtonEnhancement>
              <Button size="small" appearance="subtle" icon={<TableAdd20Regular />}>Add table</Button>
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                <MenuItem icon={<TableAdd20Regular />} onClick={() => setCreating(true)}>New table (mockup only)...</MenuItem>
                <MenuItem
                  icon={<DatabaseArrowDown20Regular />} disabled={!isHosted || !connection}
                  title={isHosted && !connection ? "Connect to an environment first" : undefined}
                  onClick={() => setImporting(true)}
                >
                  Import from the environment...
                </MenuItem>
              </MenuList>
            </MenuPopover>
          </Menu>
          <Menu>
            <MenuTrigger disableButtonEnhancement>
              <Button
                size="small" appearance="primary" disabled={exporting}
                icon={exporting ? <Spinner size="extra-tiny" /> : <ArrowExportUp20Regular />}
              >
                Export
              </Button>
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                <MenuItem icon={<Image20Regular />} onClick={doExport}>Screenshot of this page (PNG)</MenuItem>
                <MenuItem icon={<DocumentText20Regular />} onClick={() => exportDoc("word")}>Design document (Word)</MenuItem>
                <MenuItem icon={<Globe20Regular />} onClick={() => exportDoc("html")}>Design document (HTML)</MenuItem>
                <MenuItem icon={<Markdown20Regular />} onClick={() => exportDoc("md")}>Design document (Markdown)</MenuItem>
              </MenuList>
            </MenuPopover>
          </Menu>
          <span data-note className={s.note} title={note}>
            {note || [fileName ?? "Unsaved draft", connection && `Connected: ${connection}${connectedUser ? ` as ${connectedUser}` : ""}`].filter(Boolean).join(" · ")}
          </span>
          <span className={s.sep} />
          <Button size="small" appearance={showJson ? "secondary" : "subtle"} icon={<Code20Regular />} onClick={() => setShowJson((v) => !v)}>
            JSON
          </Button>
          <Switch
            label="Edit mode"
            checked={editMode}
            onChange={(_, d) => { setEditMode(d.checked); if (!d.checked) setSelection(null); }}
          />
          {editMode && (
            <Button size="small" appearance={showPanel ? "secondary" : "subtle"} icon={<PanelRight20Regular />} onClick={() => setShowPanel((v) => !v)}>
              Properties
            </Button>
          )}
          <Menu>
            <MenuTrigger disableButtonEnhancement>
              <Button size="small" appearance="subtle" icon={<Color20Regular />}>Theme</Button>
            </MenuTrigger>
            <MenuPopover>
              <MenuList
                checkedValues={{ theme: [presetFor(spec.theme).key] }}
                onCheckedValueChange={(_, d) => setSpec((cur) => patchSpec(cur, { theme: d.checkedItems[0] === DEFAULT_THEME.key ? undefined : d.checkedItems[0] }))}
              >
                {themePresets.map((p) => (
                  <MenuItemRadio key={p.key} name="theme" value={p.key} icon={<Swatch preset={p} />}>{p.name}</MenuItemRadio>
                ))}
                <MenuDivider />
                <MenuItem icon={<ImageAdd20Regular />} onClick={uploadLogo}>{spec.logo ? "Change logo..." : "Add logo..."}</MenuItem>
                {spec.logo && (
                  <MenuItem icon={<Delete20Regular />} onClick={() => setSpec((cur) => patchSpec(cur, { logo: undefined }))}>Remove logo</MenuItem>
                )}
              </MenuList>
            </MenuPopover>
          </Menu>
        </div>
        <div className={s.shell} ref={shotRef}>
          <Shell
            spec={pageSpec} editable={editable} selection={sel} onSelect={setSelection} onChange={onPageSpec} connectedUser={connectedUser}
            pageKind={page.kind} activeNav={activeNavIndex(spec, page)} onNavigate={navigate} navIcons={navIcons}
            onBack={page.kind === "form" ? () => go({ kind: "view", table: page.table }) : undefined}
          >
            {page.kind === "form" && (
              <FormRenderer
                key={page.table.entity + "|" + (page.recordTitle ?? "")}
                spec={pageSpec} editable={editable} selection={sel} onSelect={setSelection} onChange={onPageSpec}
                recordTitle={page.recordTitle}
                onOpenRecord={(name, _r, title) => openRecord(refFor(spec, name), title)}
              />
            )}
            {page.kind === "view" && (
              <ViewPage
                key={page.table.entity}
                table={pageSpec} view={page.view ?? 0} editable={editable} selection={sel} onSelect={setSelection} onChange={onPageSpec}
                onView={(v) => setPage({ ...page, view: v })}
                onOpen={(_r, title) => openRecord(page.table, title)}
              />
            )}
            {page.kind === "dashboard" && (
              <DashboardPage
                spec={spec} d={page.d} editable={editable} selection={sel} onSelect={setSelection} onChange={setSpec}
                onDashboard={(d) => setPage({ kind: "dashboard", d })}
                onOpen={(table, _r, title) => openRecord(table, title)}
              />
            )}
          </Shell>
        </div>
      </div>
      {editMode && showPanel && (
        <>
          <Splitter side="right" width={panelWidth} onWidth={setPanelWidth} onReset={() => setPanelWidth(PANEL_DEFAULT)} />
          <div className={s.panel} style={{ width: panelWidth }}>
            <PropertiesPanel
              spec={pageSpec} app={spec} selection={selection} onChange={onPageSpec} onSelect={setSelection} connectedUser={connectedUser}
              table={ref ? {
                main: ref.entity === spec.entity,
                generated: isGenerated(spec, ref),
                onDelete: () => setSpec((cur) => removeTable(cur, ref)),
              } : undefined}
            />
          </div>
        </>
      )}
      <ImportDialog open={importing} onClose={closeImport} onError={importError} />
      <NewTableDialog
        open={creating} app={spec} onClose={() => setCreating(false)}
        onCreate={(table, addNav) => {
          setSpec((cur) => importTable(cur, table, addNav));
          setCreating(false);
          go({ kind: "form", table: { entity: table.entity, entityDisplayName: table.entityDisplayName, pluralName: table.pluralName! } });
          setNote(`Added ${table.entityDisplayName} (mockup only; not created in Dataverse)`);
        }}
      />
    </div>
  );
}
