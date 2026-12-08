import type { Block, ListItem, Shots } from "./designDoc";

const h = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const CSS = `
body { font-family: "Segoe UI", Arial, sans-serif; font-size: 10pt; color: #242424; max-width: 1000px; margin: 24px auto; padding: 0 24px; }
h1 { font-size: 22pt; font-weight: 600; color: #0f6cbd; margin: 0 0 4px; }
h2 { font-size: 15pt; font-weight: 600; color: #0f6cbd; border-bottom: 1px solid #d1d1d1; padding-bottom: 4px; margin: 28px 0 8px; page-break-before: always; }
h3 { font-size: 11.5pt; font-weight: 600; margin: 18px 0 6px; }
p { margin: 6px 0; }
.muted { color: #616161; }
table { border-collapse: collapse; width: 100%; margin: 6px 0 10px; }
th, td { border: 1px solid #d1d1d1; padding: 4px 6px; text-align: left; vertical-align: top; font-size: 9pt; }
th { background: #f0f0f0; font-weight: 600; }
ul { margin: 4px 0 8px; padding-left: 20px; }
figure { margin: 10px 0 16px; }
figure img { max-width: 100%; border: 1px solid #d1d1d1; }
figcaption { color: #616161; font-size: 9pt; margin-top: 4px; }
.toc a { color: #0f6cbd; text-decoration: none; }
@media print { body { max-width: none; margin: 0; } }
`;

function list(items: ListItem[]): string {
  return `<ul>${items.map((i) => `<li>${h(i.text)}${i.children?.length ? list(i.children) : ""}</li>`).join("")}</ul>`;
}

type ImgSrc = (key: string) => { src: string; width?: number; height?: number } | null;

function body(blocks: Block[], img: ImgSrc): string {
  let n = 0;
  const ids = blocks.map((b) => (b.k === "h" && b.level === 2 ? `s${++n}` : ""));
  const toc = blocks.flatMap((b, i) => (b.k === "h" && b.level === 2 ? [`<li><a href="#${ids[i]}">${h(b.text)}</a></li>`] : []));
  return blocks.map((b, i) => {
    switch (b.k) {
      case "h":
        return `<h${b.level}${ids[i] ? ` id="${ids[i]}"` : ""}${i === 2 ? ' style="page-break-before:auto"' : ""}>${h(b.text)}</h${b.level}>`;
      // The contents list goes right after the subtitle.
      case "p": return `<p${b.muted ? ' class="muted"' : ""}>${h(b.text)}</p>${i === 1 ? `<h3>Contents</h3><ul class="toc">${toc.join("")}</ul>` : ""}`;
      case "table":
        return `<table><thead><tr>${b.head.map((c) => `<th>${h(c)}</th>`).join("")}</tr></thead><tbody>${
          b.rows.map((r) => `<tr>${r.map((c) => `<td>${h(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
      case "list": return list(b.items);
      case "img": {
        const s = img(b.key);
        if (!s) return "";
        const size = s.width ? ` width="${s.width}" height="${s.height}"` : "";
        return `<figure><img src="${h(s.src)}"${size} alt="${h(b.caption)}"><figcaption>${h(b.caption)}</figcaption></figure>`;
      }
    }
  }).join("\n");
}

const title = (blocks: Block[]) => (blocks.find((b) => b.k === "h") as { text: string } | undefined)?.text ?? "Design Specification";

export function toHtml(blocks: Block[], shots: Shots): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${h(title(blocks))}</title><style>${CSS}</style></head>
<body>
${body(blocks, (k) => (shots[k] ? { src: shots[k].dataUrl } : null))}
</body></html>`;
}

function base64Utf8(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const wrap = (b64: string) => b64.replace(/.{1,76}/g, "$&\r\n");

// Word opens a MIME (MHTML) document saved as .doc, with the screenshots embedded as parts.
export function toWord(blocks: Block[], shots: Shots): string {
  const base = "file:///C:/XrmMockup/";
  const parts: { loc: string; type: string; data: string }[] = [];
  const PAGE = 624; // 6.5in of printable width at 96 dpi
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${h(title(blocks))}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>${CSS} @page { size: 8.5in 11in; margin: 0.8in 1in; } body { max-width: none; margin: 0; padding: 0; } figure { margin: 8px 0; }</style></head>
<body>
${body(blocks, (k) => {
    const s = shots[k];
    if (!s) return null;
    const m = s.dataUrl.match(/^data:([^;]+);base64,(.*)$/);
    if (!m) return null;
    const loc = `${base}image${parts.length + 1}.${m[1] === "image/jpeg" ? "jpg" : "png"}`;
    parts.push({ loc, type: m[1], data: m[2] });
    const width = Math.min(PAGE, s.width);
    return { src: loc, width, height: Math.round((s.height * width) / s.width) };
  })}
</body></html>`;
  const B = "----=_XrmMockup_Part";
  const out = [
    "MIME-Version: 1.0",
    `Content-Type: multipart/related; boundary="${B}"; type="text/html"`,
    "",
    `--${B}`,
    'Content-Type: text/html; charset="utf-8"',
    "Content-Transfer-Encoding: base64",
    `Content-Location: ${base}document.htm`,
    "",
    wrap(base64Utf8(html)),
  ];
  for (const p of parts) {
    out.push(`--${B}`, `Content-Type: ${p.type}`, "Content-Transfer-Encoding: base64", `Content-Location: ${p.loc}`, "", wrap(p.data));
  }
  out.push(`--${B}--`, "");
  return out.join("\r\n");
}

const md = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

function mdList(items: ListItem[], depth = 0): string[] {
  return items.flatMap((i) => [`${"  ".repeat(depth)}- ${i.text}`, ...(i.children?.length ? mdList(i.children, depth + 1) : [])]);
}

export function toMarkdown(blocks: Block[]): string {
  const out: string[] = [];
  blocks.forEach((b, i) => {
    switch (b.k) {
      case "h": out.push(`${"#".repeat(b.level)} ${b.text}`, ""); break;
      case "p":
        out.push(b.muted ? `_${b.text}_` : b.text, "");
        if (i === 1) {
          out.push("## Contents", "");
          for (const x of blocks) if (x.k === "h" && x.level === 2) {
            out.push(`- [${x.text}](#${x.text.toLowerCase().replace(/[^\w\- ]+/g, "").trim().replace(/\s/g, "-")})`);
          }
          out.push("");
        }
        break;
      case "table":
        out.push(`| ${b.head.map(md).join(" | ")} |`, `| ${b.head.map(() => "---").join(" | ")} |`,
          ...b.rows.map((r) => `| ${r.map(md).join(" | ")} |`), "");
        break;
      case "list": out.push(...mdList(b.items), ""); break;
      case "img": break; // Markdown export is text only
    }
  });
  return out.join("\n");
}
