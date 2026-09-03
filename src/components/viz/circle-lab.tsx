"use client";

import { useState } from "react";

import { StudyMarkdown } from "@/components/study-markdown";

const SIZE = 220;
const CENTER = SIZE / 2;
const MAX_R = 78;

export function CircleLab({ note }: { note: string }) {
  const [r, setR] = useState(2.5);
  const radius = (r / 4) * MAX_R;
  const o = 2 * Math.PI * r;
  const area = Math.PI * r * r;

  return (
    <div className="grid max-w-md gap-4">
      <p className="text-sm text-muted-foreground">Kružnice</p>
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="-mt-2 w-full text-foreground"
        aria-label={`kružnice r = ${r.toFixed(1)}`}
      >
        <line
          x1="18"
          y1={CENTER}
          x2={SIZE - 18}
          y2={CENTER}
          className="stroke-foreground/20"
          strokeWidth="1.2"
        />
        <line
          x1={CENTER}
          y1="18"
          x2={CENTER}
          y2={SIZE - 18}
          className="stroke-foreground/20"
          strokeWidth="1.2"
        />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={radius}
          className="fill-foreground/5 stroke-foreground"
          strokeWidth="1.8"
        />
        <line
          x1={CENTER}
          y1={CENTER}
          x2={CENTER + radius}
          y2={CENTER}
          className="stroke-foreground/70"
          strokeWidth="1.4"
        />
        <text
          x={CENTER + radius / 2}
          y={CENTER - 8}
          textAnchor="middle"
          className="fill-foreground text-[12px]"
        >
          r
        </text>
      </svg>

      <StudyMarkdown className="study-md-compact study-md-heading font-heading text-lg tracking-tight">
        {`$o = ${o.toFixed(1)},\\quad S = ${area.toFixed(1)}$`}
      </StudyMarkdown>
      <p className="-mt-2 text-sm text-muted-foreground">r = {r.toFixed(1)}</p>

      <label className="grid grid-cols-[1.5rem_1fr_2.5rem] items-center gap-3 text-sm">
        <span className="font-medium">r</span>
        <input
          type="range"
          min={0.5}
          max={4}
          step={0.1}
          value={r}
          onChange={(event) => setR(Number(event.target.value))}
          className="viz-slider"
        />
        <span className="text-right text-muted-foreground tabular-nums">
          {r.toFixed(1)}
        </span>
      </label>

      <StudyMarkdown className="study-md-compact text-sm leading-6 text-muted-foreground">
        {note}
      </StudyMarkdown>
    </div>
  );
}
