import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SketchProps = {
  className?: string;
};

function frame(
  className: string | undefined,
  viewBox: string,
  children: ReactNode,
) {
  return (
    <svg
      viewBox={viewBox}
      fill="none"
      className={cn("shrink-0", className)}
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function SketchNotebook({ className }: SketchProps) {
  return frame(
    className,
    "0 0 140 90",
    <>
      <rect
        x="18"
        y="12"
        width="72"
        height="66"
        rx="4"
        className="fill-foreground/5 stroke-foreground/70"
        strokeWidth="1.6"
      />
      <path
        d="M32 18v54"
        className="stroke-foreground/25"
        strokeWidth="1.3"
      />
      <path
        d="M40 32h38M40 42h32M40 52h28"
        className="stroke-foreground/40"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="25" cy="28" r="1.6" className="fill-foreground/45" />
      <circle cx="25" cy="45" r="1.6" className="fill-foreground/45" />
      <circle cx="25" cy="62" r="1.6" className="fill-foreground/45" />
      <path
        d="M102 16l18 48-8 3-18-48 8-3z"
        className="fill-foreground/8 stroke-foreground/70"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M120 64l6 16"
        className="stroke-foreground/70"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </>,
  );
}

export function SketchPages({ className }: SketchProps) {
  return frame(
    className,
    "0 0 140 90",
    <>
      <rect
        x="38"
        y="16"
        width="52"
        height="62"
        rx="3"
        className="stroke-foreground/30"
        strokeWidth="1.3"
      />
      <rect
        x="46"
        y="22"
        width="52"
        height="62"
        rx="3"
        className="fill-foreground/5 stroke-foreground/65"
        strokeWidth="1.5"
      />
      <path
        d="M56 40h28M56 50h22"
        className="stroke-foreground/40"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </>,
  );
}

export function SketchTriangle({ className }: SketchProps) {
  return frame(
    className,
    "0 0 200 140",
    <>
      <path
        d="M28 118 L100 22 L172 118 Z"
        className="fill-foreground/5 stroke-foreground/75"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <text x="94" y="18" className="fill-foreground/70 text-[11px]">
        C
      </text>
      <text x="18" y="128" className="fill-foreground/70 text-[11px]">
        A
      </text>
      <text x="172" y="128" className="fill-foreground/70 text-[11px]">
        B
      </text>
      <text x="92" y="132" className="fill-foreground/55 text-[11px]">
        c
      </text>
      <text x="48" y="68" className="fill-foreground/55 text-[11px]">
        b
      </text>
      <text x="138" y="68" className="fill-foreground/55 text-[11px]">
        a
      </text>
    </>,
  );
}

export function SketchAxes({ className }: SketchProps) {
  return frame(
    className,
    "0 0 200 140",
    <>
      <path
        d="M28 112 H178 M40 22 V124"
        className="stroke-foreground/45"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M48 96 L168 36"
        className="stroke-foreground/75"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <text x="170" y="32" className="fill-foreground/55 text-[11px]">
        y = ax + b
      </text>
    </>,
  );
}
export function SketchVpn({ className }: SketchProps) {
  return frame(
    className,
    "0 0 140 90",
    <>
      <path
        d="M42 48c18-20 40-20 58 0"
        className="stroke-foreground/50"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M54 58c11-11 23-11 34 0"
        className="stroke-foreground/45"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="71" cy="70" r="3.5" className="fill-foreground/70" />
      <path
        d="M36 24l70 50"
        className="stroke-foreground/75"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </>,
  );
}
