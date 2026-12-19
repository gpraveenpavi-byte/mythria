"use client";

import React, { useState } from "react";
import { BarChart3, TrendingUp } from "lucide-react";
import { formatINR } from "@/lib/currency";

export interface DonutSlice {
  label: string;
  value: number;
  displayValue?: string;
  color: string;
  sublabel?: string;
}

interface InteractiveDonutChartProps {
  title: string;
  subtitle?: string;
  slices: DonutSlice[];
  centerValue: string;
  centerLabel: string;
  emptyText?: string;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeDonutArc(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const p1 = polarToCartesian(cx, cy, outerR, startAngle);
  const p2 = polarToCartesian(cx, cy, outerR, endAngle);
  const p3 = polarToCartesian(cx, cy, innerR, endAngle);
  const p4 = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

export function InteractiveDonutChart({
  title,
  subtitle,
  slices,
  centerValue,
  centerLabel,
  emptyText = "No data recorded for this period.",
}: InteractiveDonutChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const nonZero = slices.filter((s) => s.value > 0);
  const total = nonZero.reduce((sum, s) => sum + s.value, 0);

  let runningAngle = 0;
  const computed = nonZero.map((s) => {
    const pct = total > 0 ? (s.value / total) * 100 : 0;
    const sweep = total > 0 ? (s.value / total) * 360 : 0;
    const startAngle = runningAngle;
    const endAngle = runningAngle + sweep;
    runningAngle = endAngle;
    return { ...s, pct, startAngle, endAngle };
  });

  const activeSlice = hoveredIdx !== null ? computed[hoveredIdx] : null;

  return (
    <div className="flex flex-col justify-between rounded-xl border border-mythria-stone bg-white p-5 shadow-sm">
      <div>
        <h3 className="font-editorial text-xl font-medium text-mythria-obsidian">{title}</h3>
        {subtitle && <p className="mt-0.5 text-[11px] text-mythria-muted">{subtitle}</p>}
      </div>

      {total <= 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <div className="h-28 w-28 rounded-full border-[14px] border-mythria-sand" />
          <p className="mt-3 text-xs text-mythria-muted">{emptyText}</p>
        </div>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
          {/* SVG Donut Ring */}
          <div className="relative h-44 w-44 shrink-0">
            <svg viewBox="0 0 200 200" className="h-full w-full overflow-visible">
              {computed.length === 1 ? (
                <circle
                  cx={100}
                  cy={100}
                  r={66}
                  fill="none"
                  stroke={computed[0].color}
                  strokeWidth={hoveredIdx === 0 ? 34 : 30}
                  className="cursor-pointer transition-all duration-200"
                  onMouseEnter={() => setHoveredIdx(0)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              ) : (
                computed.map((slice, idx) => {
                  const isHovered = hoveredIdx === idx;
                  const outerR = isHovered ? 88 : 83;
                  const innerR = isHovered ? 49 : 52;
                  const gap = slice.endAngle - slice.startAngle > 4 ? 1.4 : 0.4;
                  const d = describeDonutArc(
                    100,
                    100,
                    outerR,
                    innerR,
                    slice.startAngle + gap / 2,
                    slice.endAngle - gap / 2
                  );
                  return (
                    <path
                      key={slice.label}
                      d={d}
                      fill={slice.color}
                      opacity={hoveredIdx !== null && !isHovered ? 0.45 : 1}
                      className="cursor-pointer transition-all duration-200"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                  );
                })
              )}
            </svg>

            {/* Center Readout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              <span className="text-base font-bold leading-tight text-mythria-obsidian">
                {activeSlice ? activeSlice.displayValue || activeSlice.value : centerValue}
              </span>
              <span className="mt-0.5 max-w-[92px] truncate text-[10px] font-semibold uppercase tracking-wider text-mythria-muted">
                {activeSlice
                  ? `${activeSlice.label} (${activeSlice.pct.toFixed(0)}%)`
                  : centerLabel}
              </span>
            </div>
          </div>

          {/* Interactive Legend */}
          <div className="w-full flex-1 space-y-2 text-xs">
            {computed.map((slice, idx) => {
              const isHovered = hoveredIdx === idx;
              return (
                <div
                  key={slice.label}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={`flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 transition ${
                    isHovered ? "bg-mythria-sand/80" : "hover:bg-mythria-ivory"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: slice.color }}
                    />
                    <div className="truncate">
                      <span className="font-semibold text-mythria-obsidian">{slice.label}</span>
                      {slice.sublabel && (
                        <span className="ml-1.5 text-[10px] text-mythria-muted">
                          {slice.sublabel}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="ml-2 flex shrink-0 items-center gap-2">
                    <span className="font-bold text-mythria-obsidian">
                      {slice.displayValue || slice.value}
                    </span>
                    <span className="w-9 text-right text-[10px] font-semibold text-mythria-muted">
                      {slice.pct.toFixed(0)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface RevenuePoint {
  date: string;
  revenuePaise: number;
  orderCount: number;
}

export function RevenueTrendChart({ series }: { series: RevenuePoint[] }) {
  const [mode, setMode] = useState<"area" | "bar">("area");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxRev = Math.max(1, ...series.map((s) => s.revenuePaise));
  const width = 620;
  const height = 220;
  const padL = 56;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const points = series.map((pt, idx) => {
    const x =
      series.length === 1
        ? padL + plotW / 2
        : padL + (idx / (series.length - 1)) * plotW;
    const y = padT + plotH - (pt.revenuePaise / maxRev) * plotH;
    return { ...pt, x, y };
  });

  const linePath =
    points.length > 0
      ? points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ")
      : "";

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${padT + plotH} L ${points[0].x.toFixed(1)} ${padT + plotH} Z`
      : "";

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : null;
  const ticks = [1, 0.5, 0];

  return (
    <div className="rounded-xl border border-mythria-stone bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-editorial text-2xl font-medium">Daily Revenue Performance</h2>
          <p className="text-[11px] text-mythria-muted">
            {hovered
              ? `${hovered.date}: ${formatINR(hovered.revenuePaise)} across ${hovered.orderCount} order(s)`
              : "Hover over points or bars to inspect daily revenue & order count"}
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-mythria-stone bg-mythria-ivory p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setMode("area")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition ${
              mode === "area" ? "bg-mythria-obsidian text-white" : "text-mythria-muted"
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" /> Area
          </button>
          <button
            type="button"
            onClick={() => setMode("bar")}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition ${
              mode === "bar" ? "bg-mythria-obsidian text-white" : "text-mythria-muted"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" /> Bars
          </button>
        </div>
      </div>

      {series.length === 0 ? (
        <div className="flex h-52 items-center justify-center text-xs text-mythria-muted">
          No paid order data recorded in this date window yet.
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <svg viewBox={`0 0 ${width} ${height}`} className="h-56 w-full min-w-[420px]">
            <defs>
              <linearGradient id="mythriaRevGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B8860B" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#B8860B" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal Grid Lines + Y-axis labels */}
            {ticks.map((t) => {
              const y = padT + plotH * (1 - t);
              const val = Math.round(maxRev * t);
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    x2={width - padR}
                    y1={y}
                    y2={y}
                    stroke="#E5E0D8"
                    strokeDasharray={t === 0 ? undefined : "4 4"}
                  />
                  <text
                    x={padL - 8}
                    y={y + 3}
                    textAnchor="end"
                    fontSize="10"
                    fill="#78736A"
                  >
                    {val === 0 ? "₹0" : `₹${Math.round(val / 100)}`}
                  </text>
                </g>
              );
            })}

            {mode === "area" ? (
              <>
                {areaPath && <path d={areaPath} fill="url(#mythriaRevGrad)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#B8860B"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {points.map((pt, idx) => {
                  const active = hoveredIdx === idx;
                  return (
                    <g
                      key={pt.date}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    >
                      {active && (
                        <line
                          x1={pt.x}
                          x2={pt.x}
                          y1={padT}
                          y2={padT + plotH}
                          stroke="#141413"
                          strokeDasharray="3 3"
                          strokeOpacity="0.35"
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={active ? 6 : 4}
                        fill={active ? "#141413" : "#B8860B"}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <rect
                        x={pt.x - 14}
                        y={padT}
                        width={28}
                        height={plotH}
                        fill="transparent"
                      />
                    </g>
                  );
                })}
              </>
            ) : (
              points.map((pt, idx) => {
                const barW = Math.min(34, Math.max(12, plotW / Math.max(1, points.length) - 10));
                const barH = Math.max(4, padT + plotH - pt.y);
                const active = hoveredIdx === idx;
                return (
                  <rect
                    key={pt.date}
                    x={pt.x - barW / 2}
                    y={pt.y}
                    width={barW}
                    height={barH}
                    rx={4}
                    fill={active ? "#B8860B" : "#141413"}
                    className="cursor-pointer transition-colors duration-150"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                );
              })
            )}

            {/* X-axis dates */}
            {points.map((pt, idx) => {
              const step = points.length > 10 ? Math.ceil(points.length / 7) : 1;
              if (idx % step !== 0 && idx !== points.length - 1) return null;
              return (
                <text
                  key={pt.date}
                  x={pt.x}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#78736A"
                >
                  {pt.date.slice(5)}
                </text>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}

interface BestSellerRow {
  productId: string;
  productName: string;
  unitsSold: number;
  revenuePaise: number;
}

const BAR_COLORS = ["#141413", "#B8860B", "#4F6B5A", "#B4533C", "#3B4D6B", "#7C6A58"];

export function BestSellersBarChart({ items }: { items: BestSellerRow[] }) {
  const maxRev = Math.max(1, ...items.map((i) => i.revenuePaise));

  return (
    <div className="rounded-xl border border-mythria-stone bg-white p-6 shadow-sm">
      <h2 className="font-editorial text-2xl font-medium">Top Performing Styles</h2>
      <p className="text-[11px] text-mythria-muted">Ranked by revenue &amp; units sold</p>

      {items.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-xs text-mythria-muted">
          No product sales recorded in this period.
        </div>
      ) : (
        <div className="mt-5 space-y-3.5">
          {items.map((b, idx) => {
            const pct = Math.max(6, Math.round((b.revenuePaise / maxRev) * 100));
            return (
              <div key={b.productId} className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-mythria-obsidian">
                    {idx + 1}. {b.productName}
                  </span>
                  <span className="shrink-0 font-bold text-mythria-obsidian">
                    {formatINR(b.revenuePaise)}
                    <span className="ml-1.5 font-normal text-mythria-muted">
                      ({b.unitsSold} sold)
                    </span>
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-mythria-sand">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: BAR_COLORS[idx % BAR_COLORS.length],
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
