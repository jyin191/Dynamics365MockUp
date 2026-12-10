// Follows the Power Platform ToolBox theme; everywhere else (XrmToolBox, browser) stays light.
import { useEffect, useState } from "react";
import { webDarkTheme, webLightTheme, type Theme } from "@fluentui/react-components";

export type HostTheme = "light" | "dark";

const api = () => (window as unknown as { toolboxAPI?: any }).toolboxAPI;

async function readTheme(): Promise<HostTheme | null> {
  try {
    const t = await api()?.utils?.getCurrentTheme?.();
    return t === "dark" || t === "light" ? t : null;
  } catch {
    return null;
  }
}

export function useHostTheme(): { theme: Theme; mode: HostTheme } {
  const [mode, setMode] = useState<HostTheme>("light");

  useEffect(() => {
    let alive = true;
    const refresh = () => void readTheme().then((t) => { if (alive && t) setMode(t); });
    refresh();
    try {
      api()?.events?.on((_e: unknown, p: { event?: string }) => {
        if (p?.event === "settings:updated") refresh();
      });
    } catch { /* events are optional */ }
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const dark = mode === "dark";
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    document.documentElement.style.setProperty("--app-bg", dark ? "#1f1f1f" : "#f5f5f5");
  }, [mode]);

  return { theme: mode === "dark" ? webDarkTheme : webLightTheme, mode };
}
