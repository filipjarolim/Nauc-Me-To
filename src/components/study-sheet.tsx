"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";

import { playSound } from "@/lib/sounds";
import type { OverlaySnap } from "@/lib/study-layout";
import { cn } from "@/lib/utils";

export type { OverlaySnap };

const SNAP_RATIO: Record<OverlaySnap, number> = {
  peek: 0.4,
  half: 0.64,
  full: 0.9,
};

function areaHeight(sheet: HTMLElement | null) {
  return Math.max(220, sheet?.parentElement?.clientHeight || window.innerHeight * 0.7);
}

function heightFor(snap: OverlaySnap, sheet: HTMLElement | null) {
  return Math.round(areaHeight(sheet) * SNAP_RATIO[snap]);
}

function nearestSnap(
  height: number,
  from: OverlaySnap,
  sheet: HTMLElement | null,
): OverlaySnap | "close" {
  const area = areaHeight(sheet);
  const peek = area * SNAP_RATIO.peek;
  const half = area * SNAP_RATIO.half;
  const full = area * SNAP_RATIO.full;
  if (from === "peek" && height < peek * 0.82) {
    return "close";
  }
  if (height < peek * 0.62) {
    return "close";
  }
  const points: Array<[OverlaySnap, number]> = [
    ["peek", peek],
    ["half", half],
    ["full", full],
  ];
  return points.reduce((best, point) =>
    Math.abs(height - point[1]) < Math.abs(height - best[1]) ? point : best,
  )[0];
}

export function StudySheet({
  open,
  snap,
  title,
  children,
  onSnap,
  onClose,
}: {
  open: boolean;
  snap: OverlaySnap;
  title: string;
  children: ReactNode;
  onSnap: (snap: OverlaySnap) => void;
  onClose: () => void;
}) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ y: number; height: number; live: boolean } | null>(null);

  useEffect(() => {
    const node = sheetRef.current;
    if (!node || drag.current) {
      return;
    }
    node.style.height = open ? `${heightFor(snap, node)}px` : "0px";
  }, [open, snap]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  function onHandleDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) {
      return;
    }
    const node = sheetRef.current;
    if (!node) {
      return;
    }
    drag.current = {
      y: event.clientY,
      height: node.getBoundingClientRect().height,
      live: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onHandleMove(event: PointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    const node = sheetRef.current;
    if (!state || !node) {
      return;
    }
    if (!state.live && Math.abs(event.clientY - state.y) < 8) {
      return;
    }
    state.live = true;
    node.dataset.dragging = "true";
    const next = Math.min(
      areaHeight(node) * 0.96,
      Math.max(0, state.height + (state.y - event.clientY)),
    );
    node.style.height = `${next}px`;
  }

  function onHandleUp() {
    const node = sheetRef.current;
    const state = drag.current;
    drag.current = null;
    if (!node) {
      return;
    }
    node.dataset.dragging = "false";
    if (!state?.live) {
      playSound("tick");
      onSnap(snap === "peek" ? "half" : snap === "half" ? "full" : "peek");
      return;
    }
    const height = node.getBoundingClientRect().height;
    const next = nearestSnap(height, snap, node);
    if (next === "close") {
      playSound("tick");
      onClose();
      return;
    }
    if (next !== snap) {
      playSound("tick");
    }
    onSnap(next);
    node.style.height = `${heightFor(next, node)}px`;
  }

  return (
    <div
      className={cn(
        "study-sheet-layer pointer-events-none absolute inset-0 z-30 md:hidden",
        open && "pointer-events-auto",
      )}
      data-open={open ? "true" : "false"}
    >
      <button
        type="button"
        tabIndex={open && snap !== "peek" ? 0 : -1}
        aria-label="Zavřít list"
        className={cn(
          "absolute inset-0 bg-foreground/15 transition-opacity duration-300",
          open && snap !== "peek" ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={() => {
          playSound("tick");
          onClose();
        }}
      />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal={snap !== "peek"}
        aria-label={title}
        data-dragging="false"
        className="study-bottom-sheet pointer-events-auto absolute inset-x-0 bottom-0 flex min-h-0 min-w-0 flex-col overflow-hidden bg-background shadow-[0_-12px_40px_rgb(0_0_0/0.12)] ring-1 ring-border"
      >
        <div className="shrink-0">
          <button
            type="button"
            aria-label="Výška listu"
            className="flex h-7 w-full touch-none items-center justify-center"
            onPointerDown={onHandleDown}
            onPointerMove={onHandleMove}
            onPointerUp={onHandleUp}
            onPointerCancel={onHandleUp}
          >
            <span className="block h-1 w-10 rounded-full bg-border" />
          </button>
          <div className="flex items-baseline justify-between gap-3 px-4 pb-2">
            <p className="truncate text-sm text-muted-foreground">{title}</p>
            <button
              type="button"
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              onClick={onClose}
            >
              Zavřít
            </button>
          </div>
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden">{children}</div>
      </div>
    </div>
  );
}
