import { createLightTheme, webLightTheme, type BrandVariants, type Theme } from "@fluentui/react-components";

export type ThemePreset = { key: string; name: string; bar: string; barText: string; accent?: string };

export const themePresets: ThemePreset[] = [
  { key: "dynamics", name: "Dynamics 365 (default)", bar: "#002050", barText: "#ffffff" },
  { key: "blue", name: "Blue", bar: "#0f548c", barText: "#ffffff", accent: "#0f6cbd" },
  { key: "light", name: "Light", bar: "#f3f2f1", barText: "#242424" },
  { key: "teal", name: "Teal", bar: "#024e52", barText: "#ffffff", accent: "#038387" },
  { key: "purple", name: "Purple", bar: "#3b2470", barText: "#ffffff", accent: "#8764b8" },
  { key: "green", name: "Green", bar: "#1f4a1a", barText: "#ffffff", accent: "#498205" },
  { key: "orange", name: "Orange", bar: "#7a2e05", barText: "#ffffff", accent: "#ca5010" },
  { key: "red", name: "Red", bar: "#6e0811", barText: "#ffffff", accent: "#c50f1f" },
  { key: "graphite", name: "Graphite", bar: "#252423", barText: "#ffffff", accent: "#5c5b5a" },
];

export const DEFAULT_THEME = themePresets[0];

export function presetFor(key?: string): ThemePreset {
  return themePresets.find((p) => p.key === key) ?? DEFAULT_THEME;
}

const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);

// Fluent's 16-step brand ramp with the accent at step 80: darker below, lighter above.
function ramp(accent: string): BrandVariants {
  const base = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
  const out: Record<number, string> = {};
  for (let i = 0; i < 16; i++) {
    const c = i < 7 ? mix(base, [0, 0, 0], ((7 - i) / 7) * 0.85) : mix(base, [255, 255, 255], ((i - 7) / 8) * 0.92);
    out[(i + 1) * 10] = hex(c);
  }
  return out as unknown as BrandVariants;
}

const cache = new Map<string, Theme>();

export function fluentTheme(preset: ThemePreset): Theme {
  if (!preset.accent) return webLightTheme;
  let t = cache.get(preset.accent);
  if (!t) { t = createLightTheme(ramp(preset.accent)); cache.set(preset.accent, t); }
  return t;
}
