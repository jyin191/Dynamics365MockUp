// Host adapter for Power Platform ToolBox: answers the same messages as the XrmToolBox plugin.
import type { HostToWeb, WebToHost } from "../bridge";
import { buildSpec, listForms, type Dv } from "./importer";

type Win = { toolboxAPI?: any; dataverseAPI?: any };
const w = window as unknown as Win;

export const hasPptb = () => !!w.toolboxAPI && !!w.dataverseAPI;

const SPEC_FILTERS = [{ name: "Mockup spec", extensions: ["json"] }];
const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;

const dv: Dv = { query: (odata) => w.dataverseAPI.queryData(odata) };

async function hello(post: (m: HostToWeb) => void) {
  let connection: string | null = null;
  let userName: string | null = null;
  try {
    connection = (await w.toolboxAPI.connections.getActiveConnection())?.name ?? null;
  } catch { /* no connection yet */ }
  post({ type: "hello", connection, userName });
  if (!connection) return;
  try {
    const who = await w.dataverseAPI.execute({ operationName: "WhoAmI", operationType: "function" });
    const user = await w.dataverseAPI.retrieve("systemuser", String(who.UserId), ["fullname"]);
    userName = (user.fullname as string) ?? null;
    post({ type: "hello", connection, userName });
  } catch { /* the user name is optional */ }
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

const filtersFor = (name: string) => {
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  const names: Record<string, string> = { doc: "Word document", md: "Markdown", html: "HTML document", png: "PNG image" };
  return ext && names[ext] ? [{ name: names[ext], extensions: [ext] }] : [{ name: "All files", extensions: ["*"] }];
};

export function createPptbHost(post: (m: HostToWeb) => void) {
  const err = (e: unknown) => post({ type: "error", message: e instanceof Error ? e.message : String(e) });

  // Connection changes refresh the connection and user shown in the status bar.
  try {
    w.toolboxAPI.events.on((_e: unknown, p: { event?: string }) => {
      if (p?.event === "connection:updated" || p?.event === "connection:created") void hello(post);
    });
  } catch { /* events are optional */ }

  return async (msg: WebToHost) => {
    try {
      switch (msg.type) {
        case "ready":
          await hello(post);
          break;
        case "ping":
          post({ type: "pong", payload: msg.payload });
          break;
        case "openSpec": {
          const path = await w.toolboxAPI.fileSystem.selectPath({ type: "file", title: "Open mockup spec", filters: SPEC_FILTERS });
          if (!path) return;
          post({ type: "specLoaded", fileName: baseName(path), json: await w.toolboxAPI.fileSystem.readText(path) });
          break;
        }
        case "saveSpec": {
          const path = await w.toolboxAPI.fileSystem.saveFile(msg.suggestedName, msg.json, SPEC_FILTERS);
          if (path) post({ type: "specSaved", fileName: baseName(path) });
          break;
        }
        case "saveFile": {
          const path = await w.toolboxAPI.fileSystem.saveFile(msg.suggestedName, msg.content ?? "", filtersFor(msg.suggestedName));
          if (path) post({ type: "fileSaved", fileName: baseName(path) });
          break;
        }
        case "savePng": {
          if (!msg.dataUrl?.includes(",")) throw new Error("Screenshot data was empty.");
          const path = await w.toolboxAPI.fileSystem.saveFile(msg.suggestedName, dataUrlToBytes(msg.dataUrl), filtersFor("x.png"));
          if (path) post({ type: "pngSaved", fileName: baseName(path) });
          break;
        }
        case "listEntities": {
          const r = await w.dataverseAPI.getAllEntitiesMetadata(["LogicalName", "DisplayName", "IsIntersect", "IsValidForAdvancedFind"]);
          const items = ((r?.value ?? []) as any[])
            .filter((e) => e.IsIntersect !== true && e.IsValidForAdvancedFind?.Value !== false && e.IsValidForAdvancedFind !== false)
            .map((e) => ({ logicalName: e.LogicalName as string, displayName: e.DisplayName?.UserLocalizedLabel?.Label as string }))
            .filter((e) => e.displayName)
            .sort((a, b) => a.displayName.localeCompare(b.displayName));
          post({ type: "entities", items });
          break;
        }
        case "listForms":
          // Errors travel with the reply so they do not close the import dialog.
          try {
            post({ type: "forms", logicalName: msg.logicalName, items: await listForms(dv, msg.logicalName), error: null });
          } catch (e) {
            post({ type: "forms", logicalName: msg.logicalName, items: [], error: e instanceof Error ? e.message : String(e) });
          }
          break;
        case "loadEntity": {
          const r = await buildSpec(dv, msg.logicalName, msg.formId);
          post({ type: "specLoaded", fileName: null, note: r.summary, imported: true, json: JSON.stringify(r.spec, null, 2) });
          break;
        }
      }
    } catch (e) {
      err(e);
    }
  };
}
