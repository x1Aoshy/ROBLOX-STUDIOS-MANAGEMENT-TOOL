"use client"

import React from 'react';

/**
 * Dependency-free SVG mini charts for the overview dashboards.
 * Sober helpdesk style: palette tokens only, no gradients, tabular numbers.
 */

export function Sparkline({
  data,
  width = 120,
  height = 36,
  strokeClassName = "stroke-foreground/70",
  fillClassName = "fill-foreground/5",
}: {
  data: number[];
  width?: number;
  height?: number;
  strokeClassName?: string;
  fillClassName?: string;
}) {
  if (!data || data.length < 2) {
    return <div style={{ width, height }} className="rounded bg-muted/30" aria-hidden="true" />;
  }
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const stepX = width / (data.length - 1);
  const pad = 3;
  const points = data.map((v, i) => {
    const x = i * stepX;
    const y = pad + (height - pad * 2) * (1 - (v - min) / range);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const area = `0,${height} ${points.join(' ')} ${width},${height}`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible" role="img" aria-label="Trend">
      <polygon points={area} className={fillClassName} />
      <polyline
        points={points.join(' ')}
        fill="none"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={strokeClassName}
      />
    </svg>
  );
}

export function MiniBarChart({
  items,
  maxValue,
}: {
  items: { label: string; value: number; barClassName?: string }[];
  maxValue?: number;
}) {
  const max = maxValue ?? Math.max(...items.map(i => i.value), 1);
  return (
    <div className="space-y-2">
      {items.map(item => (
        <div key={item.label} className="space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[10px] uppercase tracking-wide text-muted-foreground">{item.label}</span>
            <span className="shrink-0 text-[11px] font-semibold tabular-nums text-foreground">{item.value}</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/60">
            <div
              className={`h-full rounded-full transition-all duration-500 ${item.barClassName || 'bg-foreground/60'}`}
              style={{ width: `${max > 0 ? Math.round((item.value / max) * 100) : 0}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DonutChart({
  segments,
  size = 96,
  thickness = 10,
  centerLabel,
  centerSub,
}: {
  segments: { value: number; className: string }[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerSub?: string;
}) {
  const total = segments.reduce((s, seg) => s + seg.value, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label="Distribution">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={thickness}
          className="stroke-muted/60"
        />
        {total > 0 && segments.map((seg, i) => {
          const frac = seg.value / total;
          const dash = frac * circumference;
          const el = (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              strokeWidth={thickness}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
              className={seg.className}
            />
          );
          offset += dash;
          return el;
        })}
      </svg>
      {(centerLabel !== undefined || centerSub !== undefined) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          {centerLabel !== undefined && <span className="text-base font-semibold tabular-nums text-foreground leading-none">{centerLabel}</span>}
          {centerSub !== undefined && <span className="mt-0.5 text-[9px] uppercase tracking-wide text-muted-foreground">{centerSub}</span>}
        </div>
      )}
    </div>
  );
}
