"use client";

import { useState } from "react";

import { StudyMarkdown } from "@/components/study-markdown";
import { cn } from "@/lib/utils";

type Part = "a" | "b" | "c" | "A" | "B" | "C";

const PARTS: Array<{ id: Part; label: string }> = [
  { id: "A", label: "A" },
  { id: "B", label: "B" },
  { id: "C", label: "C" },
  { id: "a", label: "a" },
  { id: "b", label: "b" },
  { id: "c", label: "c" },
];

export function TriangleLab({
  notes,
}: {
  notes: {
    angles: string | null;
    sine: string | null;
    cosine: string | null;
    area: string | null;
    circum: string | null;
  };
}) {
  const [part, setPart] = useState<Part | null>(null);

  const description = (() => {
    if (part === "A" || part === "B" || part === "C") {
      return notes.angles ?? notes.sine;
    }
    if (part === "a" || part === "b" || part === "c") {
      return notes.sine ?? notes.cosine ?? notes.area;
    }
    return notes.angles ?? notes.sine ?? notes.area;
  })();

  const hint =
    part === null
      ? "Klikni na vrchol nebo stranu."
      : part === "A" || part === "B" || part === "C"
        ? `Úhel při ${part}`
        : `Strana ${part} proti ${part.toUpperCase()}`;

  return (
    <div className="grid max-w-md gap-4">
      <p className="text-sm text-muted-foreground">Trojúhelník</p>
      <svg viewBox="0 0 220 160" className="-mt-2 w-full text-foreground">
        <path
          d="M30 132 L110 22 L190 132 Z"
          className="fill-foreground/5 stroke-foreground/70"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M30 132 L190 132"
          className={cn(
            "stroke-transparent hover:stroke-foreground",
            part === "c" && "stroke-foreground",
          )}
          strokeWidth="8"
          onClick={() => setPart("c")}
        />
        <path
          d="M30 132 L110 22"
          className={cn(
            "stroke-transparent hover:stroke-foreground",
            part === "b" && "stroke-foreground",
          )}
          strokeWidth="8"
          onClick={() => setPart("b")}
        />
        <path
          d="M190 132 L110 22"
          className={cn(
            "stroke-transparent hover:stroke-foreground",
            part === "a" && "stroke-foreground",
          )}
          strokeWidth="8"
          onClick={() => setPart("a")}
        />
        {(
          [
            ["A", 24, 142],
            ["B", 196, 142],
            ["C", 110, 16],
          ] as const
        ).map(([id, x, y]) => (
          <text
            key={id}
            x={x}
            y={y}
            textAnchor="middle"
            className={cn(
              "cursor-pointer fill-foreground/55 text-[13px]",
              part === id && "fill-foreground font-medium",
            )}
            onClick={() => setPart(id)}
          >
            {id}
          </text>
        ))}
        <text
          x="110"
          y="148"
          textAnchor="middle"
          className={cn(
            "cursor-pointer fill-foreground/45 text-[12px]",
            part === "c" && "fill-foreground",
          )}
          onClick={() => setPart("c")}
        >
          c
        </text>
        <text
          x="58"
          y="76"
          className={cn(
            "cursor-pointer fill-foreground/45 text-[12px]",
            part === "b" && "fill-foreground",
          )}
          onClick={() => setPart("b")}
        >
          b
        </text>
        <text
          x="154"
          y="76"
          className={cn(
            "cursor-pointer fill-foreground/45 text-[12px]",
            part === "a" && "fill-foreground",
          )}
          onClick={() => setPart("a")}
        >
          a
        </text>
      </svg>

      <div className="flex flex-wrap gap-2">
        {PARTS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={cn(
              "h-8 min-w-8 rounded-md border px-2 text-sm",
              part === item.id
                ? "border-foreground bg-foreground text-background"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
            onClick={() => setPart(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <p className="text-sm text-muted-foreground">{hint}</p>
      {description ? (
        <StudyMarkdown className="study-md-compact text-sm leading-6 text-muted-foreground">
          {description}
        </StudyMarkdown>
      ) : null}
    </div>
  );
}
