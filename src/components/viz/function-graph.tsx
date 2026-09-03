"use client";

import { useMemo, useState } from "react";

import { StudyMarkdown } from "@/components/study-markdown";

function formatPoly(parts: Array<[number, string]>) {
  const chunks: string[] = [];

  for (const [coef, symbol] of parts) {
    if (coef === 0) {
      continue;
    }

    const abs = Math.abs(coef).toFixed(1);
    const body = `${abs}${symbol}`;

    if (chunks.length === 0) {
      chunks.push(coef < 0 ? `−${body}` : body);
      continue;
    }

    chunks.push(coef < 0 ? `− ${body}` : `+ ${body}`);
  }

  return chunks.length > 0 ? chunks.join(" ") : "0";
}

function mapX(x: number, min: number, max: number, width: number, pad: number) {
  return pad + ((x - min) / (max - min)) * (width - pad * 2);
}

function mapY(y: number, min: number, max: number, height: number, pad: number) {
  return height - pad - ((y - min) / (max - min)) * (height - pad * 2);
}

function samples(
  fn: (x: number) => number,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
) {
  const points: Array<[number, number]> = [];
  const steps = 120;
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / steps;
    const y = fn(x);
    if (!Number.isFinite(y) || y < yMin - 2 || y > yMax + 2) {
      points.push([x, Number.NaN]);
      continue;
    }
    points.push([x, y]);
  }
  return points;
}

function toPath(
  points: Array<[number, number]>,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  width: number,
  height: number,
  pad: number,
) {
  const chunks: string[] = [];
  let drawing = false;

  for (const [x, y] of points) {
    if (!Number.isFinite(y)) {
      drawing = false;
      continue;
    }
    const px = mapX(x, xMin, xMax, width, pad);
    const py = mapY(y, yMin, yMax, height, pad);
    chunks.push(`${drawing ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`);
    drawing = true;
  }

  return chunks.join(" ");
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid grid-cols-[1.5rem_1fr_2.5rem] items-center gap-3 text-sm">
      <span className="font-medium">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="viz-slider"
      />
      <span className="text-right text-muted-foreground tabular-nums">
        {value.toFixed(1)}
      </span>
    </label>
  );
}

const WIDTH = 320;
const HEIGHT = 220;
const PAD = 28;
const X_MIN = -6;
const X_MAX = 6;
const Y_MIN = -6;
const Y_MAX = 6;

const HEADING = {
  linear: "Lineární",
  quadratic: "Kvadratická",
  inverse: "Nepřímá úměrnost",
  rational: "Lineární lomená",
} as const;

const PRESETS = {
  linear: [
    { label: "rostoucí", a: 1, b: 1, c: 0, d: 0 },
    { label: "klesající", a: -1, b: 2, c: 0, d: 0 },
    { label: "konst.", a: 0, b: 2, c: 0, d: 0 },
  ],
  quadratic: [
    { label: "minimum", a: 1, b: -1, c: 0, d: 0 },
    { label: "maximum", a: -1, b: 2, c: 1, d: 0 },
  ],
  inverse: [
    { label: "k > 0", a: 2, b: 0, c: 0, d: 0 },
    { label: "k < 0", a: -2, b: 0, c: 0, d: 0 },
  ],
  rational: [
    { label: "k / x", a: 0, b: 2, c: 1, d: 0 },
    { label: "posun", a: 1, b: 2, c: 1, d: -1 },
  ],
} as const;

function ticks(min: number, max: number) {
  const values: number[] = [];
  for (let value = min + 2; value < max; value += 2) {
    if (value !== 0) {
      values.push(value);
    }
  }
  return values;
}

function inView(value: number, min: number, max: number) {
  return value >= min && value <= max;
}

export function FunctionGraph({
  kind,
  note,
}: {
  kind: "linear" | "quadratic" | "inverse" | "rational";
  note: string;
}) {
  const [a, setA] = useState(kind === "inverse" ? 2 : 1);
  const [b, setB] = useState(kind === "quadratic" ? -1 : kind === "rational" ? 2 : 1);
  const [c, setC] = useState(kind === "rational" ? 1 : 0);
  const [d, setD] = useState(-1);

  const fn = useMemo(() => {
    if (kind === "linear") {
      return (x: number) => a * x + b;
    }
    if (kind === "quadratic") {
      return (x: number) => a * x * x + b * x + c;
    }
    if (kind === "rational") {
      return (x: number) => {
        const den = c * x + d;
        if (Math.abs(den) < 0.08) {
          return Number.NaN;
        }
        return (a * x + b) / den;
      };
    }
    return (x: number) => (x === 0 ? Number.NaN : a / x);
  }, [a, b, c, d, kind]);

  const path = useMemo(
    () =>
      toPath(
        samples(fn, X_MIN, X_MAX, Y_MIN, Y_MAX),
        X_MIN,
        X_MAX,
        Y_MIN,
        Y_MAX,
        WIDTH,
        HEIGHT,
        PAD,
      ),
    [fn],
  );

  const originX = mapX(0, X_MIN, X_MAX, WIDTH, PAD);
  const originY = mapY(0, Y_MIN, Y_MAX, HEIGHT, PAD);

  const asymptoteX = kind === "rational" && c !== 0 ? -d / c : null;
  const asymptoteY = kind === "rational" && c !== 0 ? a / c : null;

  let title = `y = ${formatPoly([
    [a, "x"],
    [b, ""],
  ])}`;
  let hint = a > 0 ? "rostoucí" : a < 0 ? "klesající" : "konstantní";

  if (kind === "quadratic") {
    const vx = a === 0 ? 0 : -b / (2 * a);
    const vy = fn(vx);
    title = `y = ${formatPoly([
      [a, "x²"],
      [b, "x"],
      [c, ""],
    ])}`;
    hint = Number.isFinite(vy)
      ? `vrchol (${vx.toFixed(1)}, ${vy.toFixed(1)}) · ${a > 0 ? "minimum" : "maximum"}`
      : "";
  }

  if (kind === "inverse") {
    title = `y = ${a.toFixed(1)} / x`;
    hint = a > 0 ? "hyperbola, 1. a 3. kvadrant" : "hyperbola, 2. a 4. kvadrant";
  }

  if (kind === "rational") {
    title = `y = (${formatPoly([
      [a, "x"],
      [b, ""],
    ])}) / (${formatPoly([
      [c, "x"],
      [d, ""],
    ])})`;
    hint =
      asymptoteX !== null && asymptoteY !== null
        ? `střed (${asymptoteX.toFixed(1)}, ${asymptoteY.toFixed(1)})`
        : "";
  }

  return (
    <div className="grid max-w-md gap-4">
      <p className="text-sm text-muted-foreground">{HEADING[kind]}</p>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="-mt-2 w-full text-foreground"
        aria-label={title}
      >
        {ticks(X_MIN, X_MAX).map((value) => {
          const x = mapX(value, X_MIN, X_MAX, WIDTH, PAD);
          return (
            <g key={`x-${value}`}>
              <line
                x1={x}
                y1={PAD}
                x2={x}
                y2={HEIGHT - PAD}
                className="stroke-foreground/10"
                strokeWidth="1"
              />
              <text
                x={x}
                y={originY + 14}
                textAnchor="middle"
                className="fill-foreground/40 text-[10px]"
              >
                {value}
              </text>
            </g>
          );
        })}
        {ticks(Y_MIN, Y_MAX).map((value) => {
          const y = mapY(value, Y_MIN, Y_MAX, HEIGHT, PAD);
          return (
            <g key={`y-${value}`}>
              <line
                x1={PAD}
                y1={y}
                x2={WIDTH - PAD}
                y2={y}
                className="stroke-foreground/10"
                strokeWidth="1"
              />
              <text
                x={originX - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-foreground/40 text-[10px]"
              >
                {value}
              </text>
            </g>
          );
        })}
        <line
          x1={PAD}
          y1={originY}
          x2={WIDTH - PAD}
          y2={originY}
          className="stroke-foreground/30"
          strokeWidth="1.2"
        />
        <line
          x1={originX}
          y1={PAD}
          x2={originX}
          y2={HEIGHT - PAD}
          className="stroke-foreground/30"
          strokeWidth="1.2"
        />
        <text
          x={WIDTH - PAD + 2}
          y={originY - 6}
          className="fill-foreground/45 text-[11px]"
        >
          x
        </text>
        <text
          x={originX + 6}
          y={PAD + 4}
          className="fill-foreground/45 text-[11px]"
        >
          y
        </text>
        {asymptoteX !== null && inView(asymptoteX, X_MIN, X_MAX) ? (
          <line
            x1={mapX(asymptoteX, X_MIN, X_MAX, WIDTH, PAD)}
            y1={PAD}
            x2={mapX(asymptoteX, X_MIN, X_MAX, WIDTH, PAD)}
            y2={HEIGHT - PAD}
            className="stroke-foreground/35"
            strokeWidth="1"
            strokeDasharray="4 5"
          />
        ) : null}
        {asymptoteY !== null && inView(asymptoteY, Y_MIN, Y_MAX) ? (
          <line
            x1={PAD}
            y1={mapY(asymptoteY, Y_MIN, Y_MAX, HEIGHT, PAD)}
            x2={WIDTH - PAD}
            y2={mapY(asymptoteY, Y_MIN, Y_MAX, HEIGHT, PAD)}
            className="stroke-foreground/35"
            strokeWidth="1"
            strokeDasharray="4 5"
          />
        ) : null}
        <path
          d={path}
          className="stroke-foreground fill-none"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <StudyMarkdown className="study-md-compact study-md-heading font-heading text-lg tracking-tight">
        {`$${title.replaceAll("²", "^2").replaceAll("−", "-")}$`}
      </StudyMarkdown>
      {hint ? (
        <p className="-mt-2 text-sm text-muted-foreground">{hint}</p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {PRESETS[kind].map((preset) => (
          <button
            key={preset.label}
            type="button"
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            onClick={() => {
              setA(preset.a);
              setB(preset.b);
              setC(preset.c);
              setD(preset.d);
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="grid gap-2">
        <Slider
          label={kind === "inverse" ? "k" : "a"}
          value={a}
          min={kind === "quadratic" ? -2 : -4}
          max={kind === "quadratic" ? 2 : 4}
          step={0.1}
          onChange={setA}
        />
        {kind !== "inverse" ? (
          <Slider label="b" value={b} min={-4} max={4} step={0.1} onChange={setB} />
        ) : null}
        {kind === "quadratic" || kind === "rational" ? (
          <Slider label="c" value={c} min={-4} max={4} step={0.1} onChange={setC} />
        ) : null}
        {kind === "rational" ? (
          <Slider label="d" value={d} min={-4} max={4} step={0.1} onChange={setD} />
        ) : null}
      </div>

      <StudyMarkdown className="study-md-compact text-sm leading-6 text-muted-foreground">
        {note}
      </StudyMarkdown>
    </div>
  );
}
