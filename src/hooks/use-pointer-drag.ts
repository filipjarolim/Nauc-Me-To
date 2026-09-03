"use client";

import { useRef, useState, type MouseEvent, type PointerEvent } from "react";

type DragHandlers = {
  onStart?: () => void;
  onMove?: (x: number, y: number) => void;
  onEnd?: (x: number, y: number) => void;
  onCancel?: () => void;
};

export function usePointerDrag(options?: {
  disabled?: boolean;
  threshold?: number;
  /** Capture immediately — use on a dedicated handle. */
  immediate?: boolean;
}) {
  const disabled = options?.disabled ?? false;
  const threshold = options?.threshold ?? 5;
  const immediate = options?.immediate ?? false;
  const drag = useRef<{
    pointerId: number;
    x: number;
    y: number;
    live: boolean;
  } | null>(null);
  const skipClick = useRef(false);
  const [live, setLive] = useState(false);
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);

  function finish() {
    drag.current = null;
    setLive(false);
    setPoint(null);
  }

  function bind<T extends HTMLElement>(handlers: DragHandlers = {}) {
    return {
      onPointerDown(event: PointerEvent<T>) {
        if (disabled || event.button !== 0) {
          return;
        }
        drag.current = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          live: false,
        };
        if (immediate) {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current.live = true;
          skipClick.current = true;
          setLive(true);
          setPoint({ x: event.clientX, y: event.clientY });
          handlers.onStart?.();
        }
      },
      onPointerMove(event: PointerEvent<T>) {
        const state = drag.current;
        if (!state || event.pointerId !== state.pointerId) {
          return;
        }
        if (!state.live) {
          const distance = Math.hypot(
            event.clientX - state.x,
            event.clientY - state.y,
          );
          if (distance < threshold) {
            return;
          }
          state.live = true;
          skipClick.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          setLive(true);
          handlers.onStart?.();
        }
        event.preventDefault();
        setPoint({ x: event.clientX, y: event.clientY });
        handlers.onMove?.(event.clientX, event.clientY);
      },
      onPointerUp(event: PointerEvent<T>) {
        const state = drag.current;
        if (!state || event.pointerId !== state.pointerId) {
          return;
        }
        const wasLive = state.live;
        const x = event.clientX;
        const y = event.clientY;
        finish();
        if (wasLive) {
          handlers.onEnd?.(x, y);
        }
      },
      onPointerCancel(event: PointerEvent<T>) {
        const state = drag.current;
        if (!state || event.pointerId !== state.pointerId) {
          return;
        }
        const wasLive = state.live;
        finish();
        if (wasLive) {
          handlers.onCancel?.();
        }
      },
      onClickCapture(event: MouseEvent<T>) {
        if (skipClick.current) {
          skipClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      },
    };
  }

  return { live, point, bind };
}
