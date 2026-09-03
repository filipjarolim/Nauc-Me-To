"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type PointerEvent, type ReactNode } from "react";

import {
  disableKitShareAction,
  enableKitShareAction,
} from "@/app/kit/actions";
import { CheatSheet } from "@/components/cheat-sheet";
import { FigureBoard } from "@/components/figure-board";
import { Flashcards } from "@/components/flashcards";
import { NotesPane } from "@/components/notes-pane";
import { Quiz } from "@/components/quiz";
import { SourcePane } from "@/components/source-pane";
import { StudyDock } from "@/components/study-dock";
import { StudyMosaic } from "@/components/study-mosaic";
import { StudySheet } from "@/components/study-sheet";
import {
  studyActionClass,
  StudySessionProvider,
  useOptionalStudySession,
  useStudySession,
  type StudyPane,
} from "@/components/study-session";
import type { StudyFileKind } from "@/lib/documents/file-types";
import { APP_NAME } from "@/lib/app";
import { playSound } from "@/lib/sounds";
import { KIT_PANES, PANE_LABEL } from "@/lib/study-layout";
import { cn } from "@/lib/utils";
import { extractStudyVisuals } from "@/lib/visuals";
import type { Flashcard, QuizQuestion } from "@/types/database";

export function KitWorkspace({
  documentId,
  title,
  fileName,
  kind,
  questions = null,
  cheatSheet = null,
  flashcards = null,
  notes = "",
  shareToken = null,
  hasVisuals = false,
  readOnly = false,
  showSource = true,
  showNotes = true,
  children,
}: {
  documentId: string;
  title: string;
  fileName: string;
  kind: StudyFileKind | null;
  questions?: QuizQuestion[] | null;
  cheatSheet?: string | null;
  flashcards?: Flashcard[] | null;
  notes?: string;
  shareToken?: string | null;
  hasVisuals?: boolean;
  readOnly?: boolean;
  showSource?: boolean;
  showNotes?: boolean;
  children?: ReactNode;
}) {
  const hasKit = Boolean(questions && cheatSheet);
  const visuals = cheatSheet ? extractStudyVisuals(cheatSheet) : [];
  const sourceKind = showSource ? kind : null;
  const notesEnabled = showNotes && !readOnly;

  useEffect(() => {
    document.documentElement.classList.add("study-mode");
    return () => {
      document.documentElement.classList.remove("study-mode");
      document.documentElement.classList.remove("study-compact");
    };
  }, []);

  return (
    <StudySessionProvider
      key={documentId}
      available={sourceKind !== null}
      documentId={documentId}
      hasKit={hasKit}
      hasNotes={notesEnabled || (showNotes && readOnly && Boolean(notes.trim()))}
      hasVisuals={hasVisuals}
    >
      <main className="flex h-[calc(100dvh-var(--study-header))] flex-1 flex-col overflow-hidden print:h-auto print:overflow-visible">
        <WorkspaceHeader
          title={title}
          kind={sourceKind}
          documentId={documentId}
          hasKit={hasKit}
          shareToken={shareToken}
          readOnly={readOnly}
          showNotes={notesEnabled || showNotes}
        />
        {!hasKit && children ? (
          <div className="shrink-0 border-b border-border/70 px-4 py-4 print:hidden sm:px-5">
            {children}
          </div>
        ) : null}
        <WorkspaceBoard
          mosaic={studyPanes({
            documentId,
            fileName,
            kind: sourceKind,
            questions,
            cheatSheet,
            flashcards,
            notes,
            visuals,
            readOnly,
            showNotes: notesEnabled || (showNotes && Boolean(notes.trim())),
          })}
          overlay={studyPanes({
            documentId,
            fileName,
            kind: sourceKind,
            questions,
            cheatSheet,
            flashcards,
            notes,
            visuals,
            readOnly,
            showNotes: notesEnabled || (showNotes && Boolean(notes.trim())),
          })}
        />
      </main>
    </StudySessionProvider>
  );
}

function studyPanes({
  documentId,
  fileName,
  kind,
  questions,
  cheatSheet,
  flashcards,
  notes,
  visuals,
  readOnly,
  showNotes,
}: {
  documentId: string;
  fileName: string;
  kind: StudyFileKind | null;
  questions: QuizQuestion[] | null;
  cheatSheet: string | null;
  flashcards: Flashcard[] | null;
  notes: string;
  visuals: ReturnType<typeof extractStudyVisuals>;
  readOnly: boolean;
  showNotes: boolean;
}): Partial<Record<StudyPane, ReactNode>> {
  return {
    quiz:
      questions && cheatSheet ? (
        <Quiz questions={questions} cheatSheet={cheatSheet} visuals={visuals} />
      ) : null,
    sheet: cheatSheet ? (
      <CheatSheet
        markdown={cheatSheet}
        documentId={documentId}
        readOnly={readOnly}
      />
    ) : null,
    cards:
      questions && cheatSheet ? (
        <Flashcards
          documentId={documentId}
          cards={flashcards ?? []}
          readOnly={readOnly}
          canGenerate={!readOnly}
        />
      ) : null,
    figures:
      cheatSheet && visuals.length > 0 ? (
        <FigureBoard visuals={visuals} markdown={cheatSheet} />
      ) : null,
    source: kind ? (
      <SourcePane
        documentId={documentId}
        kind={kind}
        fileName={fileName}
        readOnly={readOnly}
      />
    ) : null,
    notes: showNotes ? (
      <NotesPane
        documentId={documentId}
        initialNotes={notes}
        readOnly={readOnly}
      />
    ) : null,
  };
}

function WorkspaceBoard({
  mosaic,
  overlay,
}: {
  mosaic: Partial<Record<StudyPane, ReactNode>>;
  overlay: Partial<Record<StudyPane, ReactNode>>;
}) {
  const session = useStudySession();

  useEffect(() => {
    document.documentElement.classList.toggle("study-compact", session.compact);
  }, [session.compact]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative flex min-h-0 flex-1 flex-col">
        <StudyMosaic render={mosaic} />
        <WorkspaceSheet render={overlay} />
      </div>
      <StudyDock />
    </div>
  );
}

function WorkspaceSheet({
  render,
}: {
  render: Partial<Record<StudyPane, ReactNode>>;
}) {
  const session = useStudySession();
  const [kept, setKept] = useState<StudyPane[]>(() =>
    session.overlay ? [session.overlay] : [],
  );

  useEffect(() => {
    if (!session.overlay) {
      return;
    }
    setKept((current) =>
      current.includes(session.overlay!)
        ? current
        : [...current, session.overlay!],
    );
  }, [session.overlay]);

  if (!session.compact) {
    return null;
  }

  const pane = session.overlay;
  const shown = pane ?? kept[kept.length - 1] ?? null;
  if (!shown || !render[shown]) {
    return null;
  }

  return (
    <StudySheet
      open={pane != null}
      snap={session.overlaySnap}
      title={PANE_LABEL[shown]}
      onSnap={session.setOverlaySnap}
      onClose={session.closeOverlay}
    >
      {kept.map((item) => {
        const active = item === shown && pane != null;
        if (session.primary === item) {
          return null;
        }
        if (item !== "source" && !active) {
          return null;
        }
        return (
          <div
            key={item}
            data-study-pane={item}
            data-study-overlay=""
            aria-hidden={!active}
            inert={!active}
            className={cn(
              "absolute inset-0 min-h-0 min-w-0 overflow-hidden",
              !active && "invisible",
            )}
          >
            {item === "source" || item === "notes" ? (
              render[item]
            ) : (
              <div className="h-full min-w-0 overflow-auto px-4 py-4">{render[item]}</div>
            )}
          </div>
        );
      })}
    </StudySheet>
  );
}

function WorkspaceHeader({
  title,
  kind,
  documentId,
  hasKit,
  shareToken,
  readOnly,
  showNotes,
}: {
  title: string;
  kind: StudyFileKind | null;
  documentId: string;
  hasKit: boolean;
  shareToken: string | null;
  readOnly: boolean;
  showNotes: boolean;
}) {
  const session = useOptionalStudySession();
  const split = (session?.openPanes.length ?? 0) > 1;

  return (
    <header className="shrink-0 border-b border-border/70 print:hidden">
      <div className="flex w-full flex-col gap-2 px-4 py-2.5 sm:gap-3 sm:px-5 sm:py-3 md:flex-row md:items-end md:justify-between md:gap-4">
        <div className="min-w-0">
          {readOnly ? (
            <Link
              href="/"
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {APP_NAME}
            </Link>
          ) : (
            <Link
              href="/dashboard"
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Materiály
            </Link>
          )}
          <h1 className="mt-0.5 truncate font-heading text-lg tracking-tight md:mt-1 md:text-2xl">
            {title}
          </h1>
        </div>
        {session ? (
          <div className="hidden flex-wrap items-center gap-x-4 gap-y-2 md:flex">
            {session.hasKit
              ? KIT_PANES.filter(
                  (pane) => pane !== "figures" || session.hasVisuals,
                ).map((pane) => (
                  <PaneToggle key={pane} pane={pane} label={PANE_LABEL[pane]} />
                ))
              : null}
            {kind ? (
              <>
                {session.hasKit ? (
                  <span className="hidden h-3 w-px bg-border sm:block" aria-hidden />
                ) : null}
                <PaneToggle pane="source" label="Zdroj" />
              </>
            ) : null}
            {showNotes ? (
              <>
                {(session.hasKit || kind) ? (
                  <span className="hidden h-3 w-px bg-border sm:block" aria-hidden />
                ) : null}
                <PaneToggle pane="notes" label="Poznámky" />
              </>
            ) : null}
            {split ? (
              <>
                <span className="hidden h-3 w-px bg-border sm:block" aria-hidden />
                <button
                  type="button"
                  onClick={() => session.setStacked(!session.stacked)}
                  className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  {session.stacked ? "Vedle sebe" : "Pod sebou"}
                </button>
              </>
            ) : null}
            {hasKit && !readOnly ? (
              <>
                <span className="hidden h-3 w-px bg-border sm:block" aria-hidden />
                <ShareControls documentId={documentId} shareToken={shareToken} />
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
}

function ShareControls({
  documentId,
  shareToken,
}: {
  documentId: string;
  shareToken: string | null;
}) {
  const [localToken, setLocalToken] = useState<string | null | undefined>(
    undefined,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const token = localToken === undefined ? shareToken : localToken;

  function shareUrl(value: string) {
    if (typeof window === "undefined") {
      return `/s/${value}`;
    }
    return `${window.location.origin}/s/${value}`;
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {token ? (
        <>
          <button
            type="button"
            className={studyActionClass}
            disabled={pending}
            onClick={async () => {
              await navigator.clipboard.writeText(shareUrl(token));
              playSound("copy");
              setMessage("Odkaz zkopírován");
              window.setTimeout(() => setMessage(null), 1600);
            }}
          >
            {message ?? "Kopírovat odkaz"}
          </button>
          <button
            type="button"
            className={studyActionClass}
            disabled={pending}
            onClick={() => {
              startTransition(async () => {
                const result = await disableKitShareAction(documentId);
                if (!result.ok) {
                  setMessage(result.message);
                  return;
                }
                setLocalToken(null);
                playSound("tap");
              });
            }}
          >
            Zrušit sdílení
          </button>
        </>
      ) : (
        <button
          type="button"
          className={studyActionClass}
          disabled={pending}
          onClick={() => {
            startTransition(async () => {
              const result = await enableKitShareAction(documentId);
              if (!result.ok || !result.token) {
                setMessage(result.ok ? "Sdílení selhalo." : result.message);
                return;
              }
              setLocalToken(result.token);
              await navigator.clipboard.writeText(shareUrl(result.token));
              playSound("copy");
              setMessage("Odkaz zkopírován");
              window.setTimeout(() => setMessage(null), 1600);
            });
          }}
        >
          {pending ? "Sdílím…" : message ?? "Sdílet"}
        </button>
      )}
    </div>
  );
}

function PaneToggle({ pane, label }: { pane: StudyPane; label: string }) {
  const session = useOptionalStudySession();
  const drag = useRef<{ x: number; y: number; live: boolean } | null>(null);
  const skipClick = useRef(false);
  const [dragging, setDragging] = useState(false);

  if (!session) {
    return null;
  }

  const open = session.paneOpen(pane);
  const last = session.openPanes.length <= 1 && open;
  const canDrag = open && session.openPanes.length > 1;

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (!canDrag || event.button !== 0) {
      return;
    }
    event.preventDefault();
    drag.current = { x: event.clientX, y: event.clientY, live: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    if (!state || !session) {
      return;
    }
    const distance = Math.hypot(event.clientX - state.x, event.clientY - state.y);
    if (!state.live && distance < 8) {
      return;
    }
    state.live = true;
    setDragging(true);
    document.querySelectorAll("[data-pane-drop]").forEach((node) => {
      node.removeAttribute("data-pane-drop");
    });
    const target = document
      .elementsFromPoint(event.clientX, event.clientY)
      .map((node) =>
        node.closest("[data-pane-toggle], [data-study-pane]"),
      )
      .find((node) => {
        const id =
          node?.getAttribute("data-pane-toggle") ??
          node?.getAttribute("data-study-pane");
        return id && id !== pane && session.paneOpen(id as StudyPane);
      });
    target?.setAttribute("data-pane-drop", "");
  }

  function onPointerUp() {
    const state = drag.current;
    drag.current = null;
    const dropNode = document.querySelector("[data-pane-drop]");
    const to = (dropNode?.getAttribute("data-pane-toggle") ??
      dropNode?.getAttribute("data-study-pane")) as StudyPane | null;
    document.querySelectorAll("[data-pane-drop]").forEach((node) => {
      node.removeAttribute("data-pane-drop");
    });
    setDragging(false);
    if (state?.live) {
      skipClick.current = true;
      if (to) {
        session?.movePane(pane, to);
      }
    }
  }

  return (
    <button
      type="button"
      data-pane-toggle={pane}
      aria-pressed={open}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={() => {
        if (skipClick.current) {
          skipClick.current = false;
          return;
        }
        if (!last) {
          session.togglePane(pane);
        }
      }}
      className={cn(
        "text-sm underline-offset-4 transition-colors duration-200",
        open
          ? "text-foreground"
          : "text-muted-foreground hover:text-foreground hover:underline",
        last && "cursor-default",
        canDrag && "min-h-11 cursor-grab touch-none px-1.5 py-1 active:cursor-grabbing",
        dragging && "opacity-40",
      )}
    >
      {label}
    </button>
  );
}
