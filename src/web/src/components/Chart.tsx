import { tokens } from "@fluentui/react-components";
import type { DashboardComponent } from "../schema/spec";

const palette = ["#0078d4", "#8764b8", "#038387", "#ca5010", "#498205", "#c239b3", "#986f0b", "#004e8c"];

const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

// Category labels guessed from the title when none are given.
export function chartLabels(c: DashboardComponent): string[] {
  const own = (c.labels ?? []).filter((l) => l.trim());
  if (own.length) return own;
  const t = c.title;
  if (/stage|pipeline|funnel/i.test(t)) return ["Qualify", "Develop", "Propose", "Close"];
  if (/industry/i.test(t)) return ["Retail", "Manufacturing", "Finance", "Healthcare", "Technology"];
  if (/trend|month|revenue|over time/i.test(t)) return ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
  if (/status/i.test(t)) return ["Active", "Won", "Lost", "Open"];
  if (/priority/i.test(t)) return ["High", "Normal", "Low"];
  if (/owner|user|rep/i.test(t)) return ["Alex Johnson", "Maria Garcia", "Chen Wei", "Priya Patel"];
  if (/source|origin/i.test(t)) return ["Web", "Email", "Phone", "Referral"];
  return ["Q1", "Q2", "Q3", "Q4"];
}

function values(c: DashboardComponent, labels: string[]): number[] {
  const trend = c.chart === "line";
  let v = 20 + (hash(c.title) % 30);
  return labels.map((l, i) => {
    if (trend) { v = Math.max(5, v + ((hash(c.title + l) % 30) - 8)); return v; }
    return 10 + ((hash(c.title + l + i) % 90));
  });
}

const W = 400, H = 220, PAD_L = 36, PAD_B = 34, PAD_T = 10, PAD_R = 10;
const axis = { stroke: tokens.colorNeutralStroke2, strokeWidth: 1 };
const text = { fontSize: 11, fill: tokens.colorNeutralForeground3 } as const;
const short = (l: string) => (l.length > 10 ? l.slice(0, 9) + "…" : l);

export function Chart({ c }: { c: DashboardComponent }) {
  const kind = c.chart ?? "column";
  const labels = chartLabels(c);
  const vals = values(c, labels);
  const max = Math.max(...vals, 1) * 1.1;

  if (kind === "pie" || kind === "donut") {
    const total = vals.reduce((a, b) => a + b, 0);
    const cx = 110, cy = H / 2, r = 85, inner = kind === "donut" ? 50 : 0;
    let a0 = -Math.PI / 2;
    const arcs = vals.map((v, i) => {
      const a1 = a0 + (v / total) * Math.PI * 2;
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (rad: number, a: number) => `${cx + rad * Math.cos(a)} ${cy + rad * Math.sin(a)}`;
      const d = inner
        ? `M ${p(r, a0)} A ${r} ${r} 0 ${large} 1 ${p(r, a1)} L ${p(inner, a1)} A ${inner} ${inner} 0 ${large} 0 ${p(inner, a0)} Z`
        : `M ${cx} ${cy} L ${p(r, a0)} A ${r} ${r} 0 ${large} 1 ${p(r, a1)} Z`;
      a0 = a1;
      return <path key={i} d={d} fill={palette[i % palette.length]} stroke="white" strokeWidth={1} />;
    });
    return (
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", maxHeight: 240 }}>
        {arcs}
        {inner > 0 && <text x={cx} y={cy + 5} textAnchor="middle" style={{ fontSize: 16, fontWeight: 600 }}>{total}</text>}
        {labels.map((l, i) => (
          <g key={i} transform={`translate(230 ${30 + i * 22})`}>
            <rect width={12} height={12} fill={palette[i % palette.length]} />
            <text x={18} y={10} style={text}>{short(l)} ({vals[i]})</text>
          </g>
        ))}
      </svg>
    );
  }

  const plotW = W - PAD_L - PAD_R, plotH = H - PAD_T - PAD_B;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f));
  const grid = ticks.map((t, i) => {
    const y = PAD_T + plotH - (t / max) * plotH;
    return (
      <g key={i}>
        <line x1={PAD_L} x2={W - PAD_R} y1={y} y2={y} {...axis} strokeDasharray={i ? "2 3" : undefined} />
        <text x={PAD_L - 4} y={y + 4} textAnchor="end" style={text}>{t}</text>
      </g>
    );
  });

  if (kind === "bar") {
    const band = plotH / labels.length;
    return (
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", maxHeight: 240 }}>
        {labels.map((l, i) => {
          const w = (vals[i] / max) * (plotW - 40);
          const y = PAD_T + i * band + band * 0.15;
          return (
            <g key={i}>
              <text x={PAD_L + 40} y={y + band * 0.45} textAnchor="end" style={text}>{short(l)}</text>
              <rect x={PAD_L + 46} y={y} width={w} height={band * 0.7} fill={palette[0]} rx={2} />
              <text x={PAD_L + 50 + w} y={y + band * 0.45} style={text}>{vals[i]}</text>
            </g>
          );
        })}
      </svg>
    );
  }

  const band = plotW / labels.length;
  const x = (i: number) => PAD_L + band * i + band / 2;
  const y = (v: number) => PAD_T + plotH - (v / max) * plotH;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", maxHeight: 240 }}>
      {grid}
      {kind === "line" ? (
        <>
          <polyline points={vals.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={palette[0]} strokeWidth={2} />
          {vals.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill={palette[0]} />)}
        </>
      ) : (
        vals.map((v, i) => (
          <rect key={i} x={x(i) - band * 0.3} y={y(v)} width={band * 0.6} height={PAD_T + plotH - y(v)} fill={palette[0]} rx={2} />
        ))
      )}
      {labels.map((l, i) => <text key={i} x={x(i)} y={H - PAD_B + 16} textAnchor="middle" style={text}>{short(l)}</text>)}
    </svg>
  );
}
