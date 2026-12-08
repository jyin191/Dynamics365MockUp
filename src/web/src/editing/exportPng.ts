import { toJpeg, toPng } from "html-to-image";
import { isHosted, send } from "../bridge";

// A smaller JPEG capture of the element, for embedding in documents.
export async function capture(el: HTMLElement) {
  const width = el.scrollWidth, height = el.scrollHeight;
  const dataUrl = await toJpeg(el, { pixelRatio: 1.5, quality: 0.85, cacheBust: true, backgroundColor: "#ffffff", width, height });
  return { dataUrl, width, height };
}

// Saves text through the host's save dialog, or downloads it in a plain browser.
export function saveText(name: string, content: string, mime: string) {
  if (isHosted) {
    send({ type: "saveFile", suggestedName: name, content });
    return;
  }
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Renders the element to a PNG and either hands it to the host's save dialog or downloads it.
export async function exportPng(el: HTMLElement, baseName: string) {
  const dataUrl = await toPng(el, {
    pixelRatio: 2,
    cacheBust: true,
    backgroundColor: "#ffffff",
    width: el.scrollWidth,
    height: el.scrollHeight,
  });
  const name = `${baseName.replace(/[\\/:*?"<>|]+/g, "_") || "mockup"}.png`;
  if (isHosted) {
    send({ type: "savePng", suggestedName: name, dataUrl });
  } else {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = name;
    a.click();
  }
}
