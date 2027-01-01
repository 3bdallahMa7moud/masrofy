import { useState } from "react";
import type { SankeyData } from "@/lib/insights";
import { formatMoney } from "@/lib/format";

export default function SankeyFlow({ flow }: { flow: SankeyData }) {
  const [hoverId, setHoverId] = useState<string | null>(null);
  const total = Math.max(flow.totalIn, flow.totalOut, 1);

  const W = 820;
  const H = 260;
  const padY = 24;
  const usableH = H - padY * 2;
  const gap = 12;

  const layoutColumn = (items: { id: string; label: string; amount: number; color: string }[], x: number) => {
    const sum = items.reduce((s, i) => s + i.amount, 0) || 1;
    const avail = Math.max(80, usableH - gap * Math.max(0, items.length - 1));
    let y = padY;
    return items.map((item) => {
      const h = Math.max(16, (item.amount / Math.max(sum, total)) * avail);
      const node = { ...item, x, y, h };
      y += h + gap;
      return node;
    });
  };

  // RTL layout: Income sources on RIGHT, Total pool in CENTER, Outflows/Savings on LEFT
  const srcNodes = layoutColumn(flow.sources, W - 150);
  const tgtNodes = layoutColumn(flow.targets, 130);
  const centerH = Math.min(usableH, Math.max(54, (Math.max(flow.totalIn, flow.totalOut) / total) * usableH * 0.72));
  const centerX = W / 2 - 12;
  const centerW = 24;
  const centerY = (H - centerH) / 2;

  const srcSum = srcNodes.reduce((s, n) => s + n.h, 0) || 1;
  const tgtSum = tgtNodes.reduce((s, n) => s + n.h, 0) || 1;
  let cySrc = centerY;
  let cyTgt = centerY;

  const ribbonPath = (x1: number, y1: number, h1: number, x2: number, y2: number, h2: number) => {
    const mx = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2} L ${x2} ${y2 + h2} C ${mx} ${y2 + h2}, ${mx} ${y1 + h1}, ${x1} ${y1 + h1} Z`;
  };

  if (!flow.sources.length && !flow.targets.length) {
    return (
      <div className="flex h-44 items-center justify-center rounded-2xl border border-dashed border-background-200 bg-background-100/50 text-sm text-foreground-500">
        سجّل دخلاً ومصروفات في هذه الفترة ليظهر مخطط التدفق النقدي التفاعلي.
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-auto" dir="ltr">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto min-w-[600px] w-full select-none" role="img" aria-label="مخطط التدفق النقدي">
        {/* Source ribbons (Right -> Center) */}
        {srcNodes.map((n) => {
          const ch = (n.h / srcSum) * centerH;
          const d = ribbonPath(n.x, n.y, n.h, centerX + centerW, cySrc, ch);
          cySrc += ch;
          const dim = hoverId && hoverId !== n.id;
          return (
            <path
              key={n.id}
              d={d}
              fill={n.color}
              fillOpacity={dim ? 0.14 : hoverId === n.id ? 0.56 : 0.34}
              className="transition-all duration-200"
              onMouseEnter={() => setHoverId(n.id)}
              onMouseLeave={() => setHoverId(null)}
            />
          );
        })}

        {/* Target ribbons (Center -> Left) */}
        {tgtNodes.map((n) => {
          const ch = (n.h / tgtSum) * centerH;
          const d = ribbonPath(centerX, cyTgt, ch, n.x + 14, n.y, n.h);
          cyTgt += ch;
          const dim = hoverId && hoverId !== n.id;
          return (
            <path
              key={n.id}
              d={d}
              fill={n.color}
              fillOpacity={dim ? 0.14 : hoverId === n.id ? 0.58 : 0.36}
              className="transition-all duration-200"
              onMouseEnter={() => setHoverId(n.id)}
              onMouseLeave={() => setHoverId(null)}
            />
          );
        })}

        {/* Center Pool Bar */}
        <rect x={centerX} y={centerY} width={centerW} height={centerH} rx={8} fill="#073d3a" />
        <rect x={centerX} y={centerY} width={centerW} height={centerH} rx={8} fill="url(#poolGlow)" opacity={0.45} />
        <text x={centerX + centerW / 2} y={centerY - 12} textAnchor="middle" fill="var(--ink)" fontSize={12} fontWeight={700}>
          إجمالي التدفق
        </text>
        <text x={centerX + centerW / 2} y={centerY + centerH + 17} textAnchor="middle" fill="var(--muted)" fontSize={11.5} fontWeight={600}>
          {formatMoney(Math.max(flow.totalIn, flow.totalOut), { compact: true })}
        </text>

        {/* Source Nodes (Right) */}
        {srcNodes.map((n) => (
          <g
            key={`node-${n.id}`}
            onMouseEnter={() => setHoverId(n.id)}
            onMouseLeave={() => setHoverId(null)}
            className="cursor-default"
          >
            <rect x={n.x} y={n.y} width={14} height={n.h} rx={5} fill={n.color} />
            <text x={n.x + 22} y={n.y + n.h / 2 - 4} textAnchor="start" fill="var(--ink)" fontSize={12.5} fontWeight={600}>
              {n.label.length > 14 ? `${n.label.slice(0, 14)}…` : n.label}
            </text>
            <text x={n.x + 22} y={n.y + n.h / 2 + 12} textAnchor="start" fill="var(--muted)" fontSize={11}>
              {formatMoney(n.amount, { compact: true })}
            </text>
          </g>
        ))}

        {/* Target Nodes (Left) */}
        {tgtNodes.map((n) => (
          <g
            key={`node-${n.id}`}
            onMouseEnter={() => setHoverId(n.id)}
            onMouseLeave={() => setHoverId(null)}
            className="cursor-default"
          >
            <rect x={n.x} y={n.y} width={14} height={n.h} rx={5} fill={n.color} />
            <text x={n.x - 10} y={n.y + n.h / 2 - 4} textAnchor="end" fill="var(--ink)" fontSize={12.5} fontWeight={600}>
              {n.label}
            </text>
            <text x={n.x - 10} y={n.y + n.h / 2 + 12} textAnchor="end" fill="var(--muted)" fontSize={11}>
              {formatMoney(n.amount, { compact: true })}
            </text>
          </g>
        ))}

        <defs>
          <linearGradient id="poolGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#36d3a3" />
            <stop offset="100%" stopColor="#c9983a" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}
