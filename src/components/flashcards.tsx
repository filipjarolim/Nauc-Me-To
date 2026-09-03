"use client";

import { useMemo, useRef, useState, useTransition, type PointerEvent } from "react";
import { useRouter } from "next/navigation";

import {
  studyActionClass,
  useOptionalStudySession,
} from "@/components/study-session";
import { StudyInline } from "@/components/study-markdown";
import { playSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";
import type { Flashcard } from "@/types/database";

type CardMark = "known" | "unknown" | null;

function progressKey(documentId: string) {
  return `examkit-flashcards:${documentId}`;
}

function readProgress(documentId: string): Record<string, CardMark> {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(progressKey(documentId));
    if (!raw) {
      return {};
    }
    return JSON.parse(raw) as Record<string, CardMark>;
  } catch {
    return {};
  }
}

function writeProgress(documentId: string, value: Record<string, CardMark>) {
  window.localStorage.setItem(progressKey(documentId), JSON.stringify(value));
}

export function Flashcards({
  documentId,
  cards,
  readOnly = false,
  canGenerate = false,
}: {
  documentId: string;
  cards: Flashcard[];
  readOnly?: boolean;
  canGenerate?: boolean;
}) {
  const session = useOptionalStudySession();
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [marks, setMarks] = useState<Record<string, CardMark>>(() =>
    readProgress(documentId),
  );
  const [generating, startGenerate] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dx, setDx] = useState(0);
  const dxRef = useRef(0);
  const swipe = useRef<{
    x: number;
    y: number;
    axis: "h" | "v" | null;
  } | null>(null);
  const skipFlip = useRef(false);

  const safeIndex = Math.min(index, Math.max(cards.length - 1, 0));
  const card = cards[safeIndex] ?? null;
  const knownCount = useMemo(
    () => cards.filter((item) => marks[String(item.id)] === "known").length,
    [cards, marks],
  );

  function go(next: number) {
    if (next < 0 || next >= cards.length) {
      return;
    }
    playSound("tick");
    setIndex(next);
    setFlipped(false);
  }

  function mark(value: CardMark, advance = false) {
    if (!card || readOnly) {
      return;
    }
    playSound(value === "known" ? "copy" : "tap");
    const next = { ...marks, [String(card.id)]: value };
    setMarks(next);
    writeProgress(documentId, next);
    if (advance && safeIndex < cards.length - 1) {
      setIndex(safeIndex + 1);
      setFlipped(false);
    }
  }

  function onCardPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (readOnly || event.button !== 0) {
      return;
    }
    swipe.current = { x: event.clientX, y: event.clientY, axis: null };
  }

  function onCardPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const state = swipe.current;
    if (!state) {
      return;
    }
    const moveX = event.clientX - state.x;
    const moveY = event.clientY - state.y;
    if (!state.axis) {
      if (Math.abs(moveX) < 10 && Math.abs(moveY) < 10) {
        return;
      }
      state.axis = Math.abs(moveX) > Math.abs(moveY) ? "h" : "v";
      if (state.axis === "h") {
        event.currentTarget.setPointerCapture(event.pointerId);
      }
    }
    if (state.axis === "h") {
      dxRef.current = moveX;
      setDx(moveX);
    }
  }

  function onCardPointerUp() {
    const state = swipe.current;
    const offset = dxRef.current;
    swipe.current = null;
    dxRef.current = 0;
    if (state?.axis === "h") {
      skipFlip.current = true;
      if (offset > 72) {
        mark("known", true);
      } else if (offset < -72) {
        mark("unknown", true);
      }
    }
    setDx(0);
  }

  function generateCards() {
    startGenerate(async () => {
      setError(null);
      try {
        const response = await fetch("/api/flashcards", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ documentId }),
        });
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        if (!response.ok) {
          throw new Error(payload?.error ?? "Generování kartiček selhalo.");
        }
        playSound("copy");
        setIndex(0);
        setFlipped(false);
        router.refresh();
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : "Generování kartiček selhalo.",
        );
      }
    });
  }

  if (cards.length === 0) {
    return (
      <div className="grid gap-4 px-1 py-2">
        <p className="text-sm text-muted-foreground">
          Kartičky zatím nejsou.{" "}
          {canGenerate && !readOnly
            ? "Nech je doplnit z materiálu."
            : "Po vygenerování sady se objeví tady."}
        </p>
        {canGenerate && !readOnly ? (
          <button
            type="button"
            className={studyActionClass}
            disabled={generating}
            onClick={() => generateCards()}
          >
            {generating ? "Generuji…" : "Vygenerovat kartičky"}
          </button>
        ) : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 px-1 py-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-sm text-muted-foreground">
          {safeIndex + 1}/{cards.length}
          {!readOnly ? ` · znám ${knownCount}` : null}
        </p>
        <button
          type="button"
          className={cn(
            studyActionClass,
            safeIndex <= 0 && "pointer-events-none opacity-40",
          )}
          onClick={() => go(safeIndex - 1)}
        >
          Předchozí
        </button>
        <button
          type="button"
          className={cn(
            studyActionClass,
            safeIndex >= cards.length - 1 && "pointer-events-none opacity-40",
          )}
          onClick={() => go(safeIndex + 1)}
        >
          Další
        </button>
        {canGenerate && !readOnly ? (
          <button
            type="button"
            className={studyActionClass}
            disabled={generating}
            onClick={() => generateCards()}
          >
            {generating ? "Generuji…" : "Přegenerovat"}
          </button>
        ) : null}
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {card ? (
        <div className="overflow-hidden">
          <button
            type="button"
            onPointerDown={onCardPointerDown}
            onPointerMove={onCardPointerMove}
            onPointerUp={onCardPointerUp}
            onPointerCancel={() => {
              swipe.current = null;
              dxRef.current = 0;
              setDx(0);
            }}
            onClick={() => {
              if (skipFlip.current) {
                skipFlip.current = false;
                return;
              }
              playSound("tick");
              setFlipped((value) => !value);
            }}
            style={{
              transform: dx ? `translate3d(${dx}px, 0, 0)` : undefined,
            }}
            className={cn(
              "min-h-48 w-full touch-pan-y rounded-lg border border-border/80 bg-background px-5 py-8 text-left transition-[transform,border-color,opacity] duration-200 hover:border-foreground/30",
              dx !== 0 && "duration-0",
              dx > 48 && "border-foreground/40",
              dx < -48 && "border-destructive/40",
            )}
          >
            <p className="mb-3 text-xs uppercase tracking-wide text-muted-foreground">
              {flipped ? "Rub" : "Líc"}
              {!readOnly && Math.abs(dx) > 48
                ? dx > 0
                  ? " · znám"
                  : " · neznám"
                : null}
            </p>
            <div className="prose prose-neutral max-w-none dark:prose-invert">
              <StudyInline>{flipped ? card.back : card.front}</StudyInline>
            </div>
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {!readOnly ? (
          <>
            <button
              type="button"
              className={cn(
                studyActionClass,
                card && marks[String(card.id)] === "known" && "text-foreground",
              )}
              onClick={() => mark("known")}
            >
              Znám
            </button>
            <button
              type="button"
              className={cn(
                studyActionClass,
                card &&
                  marks[String(card.id)] === "unknown" &&
                  "text-foreground",
              )}
              onClick={() => mark("unknown")}
            >
              Neznám
            </button>
          </>
        ) : null}
        {card?.sourceQuote && session?.available ? (
          <button
            type="button"
            className={studyActionClass}
            onClick={() => session.openSource(card.sourceQuote!)}
          >
            V materiálu
          </button>
        ) : null}
      </div>
    </div>
  );
}
