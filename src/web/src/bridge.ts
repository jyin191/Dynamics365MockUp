// Typed messages exchanged with the host (XrmToolBox via WebView2, or Power Platform ToolBox).
import { createPptbHost, hasPptb } from "./host/pptb";
export type HostToWeb =
  | { type: "hello"; connection: string | null; userName?: string | null }
  | { type: "pong"; payload: string }
  | { type: "specLoaded"; fileName: string | null; json: string; note?: string; imported?: boolean }
  | { type: "specSaved"; fileName: string }
  | { type: "pngSaved"; fileName: string }
  | { type: "fileSaved"; fileName: string }
  | { type: "entities"; items: { logicalName: string; displayName: string }[] }
  | { type: "forms"; logicalName: string; items: FormInfo[]; error?: string | null }
  | { type: "error"; message: string };

export type FormInfo = { id: string; name: string; isDefault: boolean; description?: string | null };

export type WebToHost =
  | { type: "ready" }
  | { type: "ping"; payload: string }
  | { type: "openSpec" }
  | { type: "saveSpec"; suggestedName: string; json: string }
  | { type: "savePng"; suggestedName: string; dataUrl: string }
  | { type: "saveFile"; suggestedName: string; content: string }
  | { type: "listEntities" }
  | { type: "listForms"; logicalName: string }
  | { type: "loadEntity"; logicalName: string; formId?: string };

type Listener = (msg: HostToWeb) => void;

interface WebViewApi {
  postMessage(message: unknown): void;
  addEventListener(type: "message", handler: (e: MessageEvent) => void): void;
  removeEventListener(type: "message", handler: (e: MessageEvent) => void): void;
}

const webview = (window as unknown as { chrome?: { webview?: WebViewApi } }).chrome?.webview;

// Power Platform ToolBox: the host runs in the page itself, so messages are routed in-process.
const pptb = !webview && hasPptb() ? createPptbHost((m) => listeners.forEach((l) => l(m))) : null;
const listeners = new Set<Listener>();

export const isHosted = !!webview || !!pptb;

export function send(msg: WebToHost) {
  if (webview) webview.postMessage(msg);
  else if (pptb) void pptb(msg);
  else console.info("[bridge:dev] ->host", msg);
}

export function listen(listener: Listener) {
  if (pptb) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }
  if (!webview) return () => {};
  const handler = (e: MessageEvent) => listener(e.data as HostToWeb);
  webview.addEventListener("message", handler);
  return () => webview.removeEventListener("message", handler);
}
