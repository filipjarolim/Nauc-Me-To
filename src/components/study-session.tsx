"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { OverlaySnap } from "@/lib/study-layout";
import { useCompact } from "@/hooks/use-compact";
import { playSound } from "@/lib/sounds";
import type { SourcePage } from "@/lib/source-locate";
import {
  clampPair,
  insertPaneWeights,
  minPaneShare,
  movePane as movePaneOrder,
  normalizeWeights,
  readLayout,
  sanitizeLayout,
  writeLayout,
  type KitPane,
  type StudyPane,
} from "@/lib/study-layout";
import { relateQuestion, relatedHeading, relatedVisualId } from "@/lib/study-relate";
import { cheatSheetHeadings } from "@/lib/math-markdown";
import { cn } from "@/lib/utils";
import type { StudyVisual } from "@/lib/visuals";

export type StudyTab = KitPane;
export type { KitPane, StudyPane };

export const studyActionClass =
  "text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center";

type StudySession = {
  tab: StudyTab;
  setTab: (tab: StudyTab) => void;
  hasKit: boolean;
  hasNotes: boolean;
  hasVisuals: boolean;
  setHasVisuals: (value: boolean) => void;
  focusId: string | null;
  focusAt: number;
  available: boolean;
  sourceOpen: boolean;
  query: string | null;
  queryAt: number;
  pages: SourcePage[] | null;
  order: StudyPane[];
  openPanes: StudyPane[];
  weights: Partial<Record<StudyPane, number>>;
  stacked: boolean;
  compact: boolean;
  primary: StudyPane;
  overlay: StudyPane | null;
  overlaySnap: OverlaySnap;
  paneOpen: (pane: StudyPane) => boolean;
  togglePane: (pane: StudyPane) => void;
  showPane: (pane: StudyPane) => void;
  setPrimary: (pane: StudyPane) => void;
  openOverlay: (pane: StudyPane, snap?: OverlaySnap) => void;
  closeOverlay: () => void;
  setOverlaySnap: (snap: OverlaySnap) => void;
  peekSource: () => void;
  movePane: (from: StudyPane, to: StudyPane) => void;
  setStacked: (value: boolean) => void;
  resizePair: (left: StudyPane, right: StudyPane, delta: number) => void;
  commitWeights: (weights: Partial<Record<StudyPane, number>>) => void;
  equalize: () => void;
  openSource: (query: string) => void;
  syncSource: (query: string) => void;
  syncStudy: (
    query: string,
    headingId?: string | null,
    visualId?: string | null,
  ) => void;
  openSheet: (headingId: string, query?: string) => void;
  openFigures: (visualId: string, query?: string) => void;
  clearQuery: () => void;
  clearFocus: () => void;
};

const StudySessionContext = createContext<StudySession | null>(null);

export function StudySessionProvider({
  available,
  documentId,
  hasKit,
  hasNotes = false,
  hasVisuals: initialHasVisuals = false,
  children,
}: {
  available: boolean;
  documentId: string;
  hasKit: boolean;
  hasNotes?: boolean;
  hasVisuals?: boolean;
  children: ReactNode;
}) {
  const compact = useCompact();
  const compactSeen = useRef(false);
  const [primary, setPrimaryState] = useState<StudyPane>(
    hasKit ? "quiz" : available ? "source" : hasNotes ? "notes" : "quiz",
  );
  const [overlay, setOverlay] = useState<StudyPane | null>(null);
  const [overlaySnap, setOverlaySnapState] = useState<OverlaySnap>("peek");
  const [hasVisuals, setHasVisuals] = useState(initialHasVisuals);
  const [tab, setTabState] = useState<StudyTab>("quiz");
  const [order, setOrder] = useState<StudyPane[]>(() =>
    hasKit
      ? [
          "quiz",
          "sheet",
          "cards",
          "figures",
          ...(available ? (["source"] as const) : []),
          ...(hasNotes ? (["notes"] as const) : []),
        ]
      : [
          ...(available ? (["source"] as const) : []),
          ...(hasNotes ? (["notes"] as const) : []),
        ],
  );
  const [openPanes, setOpenPanes] = useState<StudyPane[]>(() =>
    hasKit ? ["quiz"] : available ? ["source"] : hasNotes ? ["notes"] : [],
  );
  const [weights, setWeights] = useState<Partial<Record<StudyPane, number>>>(
    () =>
      hasKit
        ? { quiz: 1 }
        : available
          ? { source: 1 }
          : hasNotes
            ? { notes: 1 }
            : {},
  );
  const [stacked, setStackedState] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const skipPersist = useRef(true);

  const [focusId, setFocusId] = useState<string | null>(null);
  const [focusAt, setFocusAt] = useState(0);
  const [query, setQuery] = useState<string | null>(null);
  const [queryAt, setQueryAt] = useState(0);
  const [pages, setPages] = useState<SourcePage[] | null>(null);

  useEffect(() => {
    setHasVisuals(initialHasVisuals);
  }, [initialHasVisuals]);

  useEffect(() => {
    const memory = readLayout(
      hasKit,
      available,
      hasVisuals,
      hasNotes,
      documentId,
    );
    setOrder(memory.order);
    setOpenPanes(memory.open);
    setWeights(memory.weights);
    setStackedState(memory.stacked);
    setPrimaryState(
      memory.open[0] ??
        (hasKit ? "quiz" : available ? "source" : hasNotes ? "notes" : "quiz"),
    );
    setOverlay(null);
    compactSeen.current = false;
    skipPersist.current = true;
    const firstKit = memory.open.find(
      (pane): pane is StudyTab =>
        pane === "quiz" ||
        pane === "sheet" ||
        pane === "figures" ||
        pane === "cards",
    );
    if (firstKit) {
      setTabState(firstKit);
    } else {
      setTabState("quiz");
    }
    setHydrated(true);
  }, [available, documentId, hasKit, hasNotes, hasVisuals]);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    if (compact) {
      if (!compactSeen.current) {
        const first =
          openPanes[0] ??
          (hasKit ? "quiz" : available ? "source" : hasNotes ? "notes" : "quiz");
        setPrimaryState(first);
        setOverlay(null);
      }
      compactSeen.current = true;
      return;
    }
    compactSeen.current = false;
    setOverlay(null);
  }, [available, compact, hasKit, hasNotes, hydrated, openPanes]);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    if (skipPersist.current) {
      skipPersist.current = false;
      return;
    }
    const timeout = window.setTimeout(() => {
      writeLayout({ order, open: openPanes, weights, stacked }, documentId);
    }, 280);
    return () => window.clearTimeout(timeout);
  }, [documentId, hydrated, openPanes, order, stacked, weights]);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    const next = sanitizeLayout(
      { order, open: openPanes, weights, stacked },
      hasKit,
      available,
      hasVisuals,
      hasNotes,
    );
    setOrder(next.order);
    setOpenPanes(next.open);
    setWeights(next.weights);
    if (next.open.includes("figures") === false && tab === "figures") {
      setTabState("quiz");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available, hasKit, hasNotes, hasVisuals, hydrated]);

  useEffect(() => {
    if (!available) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const response = await fetch(`/api/files/${documentId}?pages=1`);
        if (!response.ok) {
          throw new Error("pages");
        }
        const payload = (await response.json()) as { pages?: SourcePage[] };
        if (!cancelled) {
          setPages(payload.pages ?? []);
        }
      } catch {
        if (!cancelled) {
          setPages([]);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [available, documentId]);

  const paneOpen = useCallback(
    (pane: StudyPane) =>
      compact ? primary === pane || overlay === pane : openPanes.includes(pane),
    [compact, openPanes, overlay, primary],
  );

  const openOverlay = useCallback((pane: StudyPane, snap: OverlaySnap = "half") => {
    if (pane === "main") {
      return;
    }
    setOverlay(pane);
    setOverlaySnapState(snap);
  }, []);

  const closeOverlay = useCallback(() => {
    setOverlay(null);
  }, []);

  const setOverlaySnap = useCallback((snap: OverlaySnap) => {
    setOverlaySnapState(snap);
  }, []);

  const setPrimary = useCallback(
    (pane: StudyPane) => {
      if (pane === "main") {
        return;
      }
      if (pane === "figures" && !hasVisuals) {
        return;
      }
      playSound("tick");
      setPrimaryState(pane);
      setOverlay(null);
      if (pane === "quiz" || pane === "sheet" || pane === "figures" || pane === "cards") {
        setTabState(pane);
      }
    },
    [hasVisuals],
  );

  const peekSource = useCallback(() => {
    if (!compact || !available || primary === "source") {
      return;
    }
    if (overlay === "source") {
      return;
    }
    setOverlay("source");
    setOverlaySnapState("peek");
  }, [available, compact, overlay, primary]);

  const revealPanes = useCallback((panes: StudyPane[]) => {
    setOpenPanes((current) => {
      const next = [...current];
      for (const pane of panes) {
        if (!next.includes(pane)) {
          next.push(pane);
        }
      }
      if (next.length === current.length) {
        return current;
      }
      setWeights((weightsNow) => {
        let merged = weightsNow;
        for (const pane of panes) {
          if (!current.includes(pane)) {
            merged = insertPaneWeights(next, merged, pane);
          }
        }
        return merged;
      });
      return next;
    });
    setOrder((current) => {
      const next = [...current];
      for (const pane of panes) {
        if (!next.includes(pane)) {
          next.push(pane);
        }
      }
      return next;
    });
    const kit = panes.find(
      (pane): pane is StudyTab =>
        pane === "quiz" ||
        pane === "sheet" ||
        pane === "figures" ||
        pane === "cards",
    );
    if (kit) {
      setTabState(kit);
    }
  }, []);

  const showPane = useCallback(
    (pane: StudyPane) => {
      if (compact) {
        if (pane === primary) {
          return;
        }
        openOverlay(pane, "half");
        return;
      }
      revealPanes([pane]);
    },
    [compact, openOverlay, primary, revealPanes],
  );

  const togglePane = useCallback((pane: StudyPane) => {
    if (pane === "main") {
      return;
    }
    if (openPanes.includes(pane) && openPanes.length <= 1) {
      return;
    }

    playSound("tick");
    setOpenPanes((current) => {
      const isOpen = current.includes(pane);
      if (isOpen) {
        const next = current.filter((item) => item !== pane);
        setWeights((weightsNow) => normalizeWeights(next, weightsNow));
        return next;
      }
      const next = [...current, pane];
      setWeights((weightsNow) => insertPaneWeights(next, weightsNow, pane));
      return next;
    });
    setOrder((current) =>
      current.includes(pane) ? current : [...current, pane],
    );
    if (pane === "quiz" || pane === "sheet" || pane === "figures" || pane === "cards") {
      setTabState(pane);
    }
  }, [openPanes]);

  const movePane = useCallback((from: StudyPane, to: StudyPane) => {
    if (from === to) {
      return;
    }
    playSound("tick");
    setOrder((current) => movePaneOrder(current, from, to));
  }, []);

  const setStacked = useCallback((value: boolean) => {
    playSound("tick");
    setStackedState(value);
  }, []);

  const resizePair = useCallback(
    (left: StudyPane, right: StudyPane, delta: number) => {
      setWeights((current) => {
        const open = openPanes;
        const min = minPaneShare(open.length);
        const leftWeight = current[left] ?? 1 / open.length;
        const rightWeight = current[right] ?? 1 / open.length;
        const [nextLeft, nextRight] = clampPair(
          leftWeight,
          rightWeight,
          delta,
          min,
        );
        return { ...current, [left]: nextLeft, [right]: nextRight };
      });
    },
    [openPanes],
  );

  const equalize = useCallback(() => {
    playSound("tap");
    setWeights((current) => {
      const next = { ...current };
      const share = 1 / Math.max(openPanes.length, 1);
      openPanes.forEach((pane) => {
        next[pane] = share;
      });
      return next;
    });
  }, [openPanes]);

  const commitWeights = useCallback(
    (next: Partial<Record<StudyPane, number>>) => {
      setWeights(normalizeWeights(openPanes, next));
    },
    [openPanes],
  );

  const setTab = useCallback(
    (next: StudyTab) => {
      if (next === "figures" && !hasVisuals) {
        return;
      }
      if (compact) {
        setPrimary(next);
        return;
      }
      if (!openPanes.includes(next)) {
        playSound("tick");
      }
      showPane(next);
    },
    [compact, hasVisuals, openPanes, setPrimary, showPane],
  );

  const openSource = useCallback(
    (next: string) => {
      const value = next.trim();
      if (!available || !value) {
        return;
      }
      playSound("tick");
      setQuery(value);
      setQueryAt(Date.now());
      if (compact) {
        if (primary !== "source") {
          openOverlay("source", "half");
        }
        return;
      }
      showPane("source");
    },
    [available, compact, openOverlay, primary, showPane],
  );

  const syncStudy = useCallback(
    (next: string, headingId?: string | null, visualId?: string | null) => {
      const value = next.trim();
      if (!value) {
        return;
      }
      if (available) {
        setQuery(value);
        setQueryAt(Date.now());
      }
      const focus = headingId ?? visualId ?? null;
      if (focus) {
        setFocusId(focus);
        setFocusAt(Date.now());
      }
    },
    [available],
  );

  const syncSource = useCallback(
    (next: string) => {
      const value = next.trim();
      if (!available || !value) {
        return;
      }
      setQuery(value);
      setQueryAt(Date.now());
    },
    [available],
  );

  const openSheet = useCallback(
    (headingId: string, sourceQuery?: string) => {
      setFocusId(headingId);
      setFocusAt(Date.now());
      playSound("tick");
      if (sourceQuery?.trim() && available) {
        setQuery(sourceQuery.trim());
        setQueryAt(Date.now());
      }
      if (compact) {
        if (primary !== "sheet") {
          openOverlay("sheet", "half");
        }
        return;
      }
      if (sourceQuery?.trim() && available) {
        revealPanes(["sheet", "source"]);
        return;
      }
      revealPanes(["sheet"]);
    },
    [available, compact, openOverlay, primary, revealPanes],
  );

  const openFigures = useCallback(
    (visualId: string, sourceQuery?: string) => {
      if (!hasVisuals) {
        return;
      }
      setFocusId(visualId);
      setFocusAt(Date.now());
      playSound("tick");
      if (sourceQuery?.trim() && available) {
        setQuery(sourceQuery.trim());
        setQueryAt(Date.now());
      }
      if (compact) {
        if (primary !== "figures") {
          openOverlay("figures", "half");
        }
        return;
      }
      if (sourceQuery?.trim() && available) {
        revealPanes(["figures", "source"]);
        return;
      }
      revealPanes(["figures"]);
    },
    [available, compact, hasVisuals, openOverlay, primary, revealPanes],
  );

  const clearQuery = useCallback(() => {
    setQuery(null);
  }, []);

  const clearFocus = useCallback(() => {
    setFocusId(null);
  }, []);

  const sourceOpen = compact
    ? primary === "source" || overlay === "source"
    : openPanes.includes("source");

  const value = useMemo(
    () => ({
      tab,
      setTab,
      hasKit,
      hasNotes,
      hasVisuals,
      setHasVisuals,
      focusId,
      focusAt,
      available,
      sourceOpen,
      query,
      queryAt,
      pages,
      order,
      openPanes,
      weights,
      stacked,
      compact,
      primary,
      overlay,
      overlaySnap,
      paneOpen,
      togglePane,
      showPane,
      setPrimary,
      openOverlay,
      closeOverlay,
      setOverlaySnap,
      peekSource,
      movePane,
      setStacked,
      resizePair,
      commitWeights,
      equalize,
      openSource,
      syncSource,
      syncStudy,
      openSheet,
      openFigures,
      clearQuery,
      clearFocus,
    }),
    [
      tab,
      setTab,
      hasKit,
      hasNotes,
      hasVisuals,
      focusId,
      focusAt,
      available,
      sourceOpen,
      query,
      queryAt,
      pages,
      order,
      openPanes,
      weights,
      stacked,
      compact,
      primary,
      overlay,
      overlaySnap,
      paneOpen,
      togglePane,
      showPane,
      setPrimary,
      openOverlay,
      closeOverlay,
      setOverlaySnap,
      peekSource,
      movePane,
      setStacked,
      resizePair,
      commitWeights,
      equalize,
      openSource,
      syncSource,
      syncStudy,
      openSheet,
      openFigures,
      clearQuery,
      clearFocus,
    ],
  );

  return (
    <StudySessionContext.Provider value={value}>
      {children}
    </StudySessionContext.Provider>
  );
}

export function useStudySession() {
  const session = useContext(StudySessionContext);
  if (!session) {
    throw new Error("StudySessionProvider chybí.");
  }
  return session;
}

export function useOptionalStudySession() {
  return useContext(StudySessionContext);
}

export function useFocusTarget() {
  const session = useOptionalStudySession();
  const focusId = session?.focusId ?? null;
  const focusAt = session?.focusAt ?? 0;
  const clearFocus = session?.clearFocus;

  useEffect(() => {
    if (!focusId || !clearFocus) {
      return;
    }

    const scroll = window.setTimeout(() => {
      const node = document.getElementById(focusId);
      node?.scrollIntoView({ block: "start", behavior: "smooth" });
      node?.classList.add("study-focus");
    }, 80);

    const timeout = window.setTimeout(() => {
      document.getElementById(focusId)?.classList.remove("study-focus");
      clearFocus();
    }, 1900);

    return () => {
      window.clearTimeout(scroll);
      window.clearTimeout(timeout);
    };
  }, [clearFocus, focusAt, focusId]);
}

export function StudyLink({
  query,
  children = "V materiálu",
}: {
  query: string;
  children?: ReactNode;
}) {
  const session = useOptionalStudySession();

  if (!session?.available || query.trim().length < 3) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => session.openSource(query)}
      className={studyActionClass}
    >
      {children}
    </button>
  );
}

export function StudyJumps({
  query,
  relateFrom,
  markdown,
  visuals,
  headingId,
  visualId: visualFocus,
}: {
  query: string;
  relateFrom?: string;
  markdown?: string;
  visuals?: StudyVisual[];
  headingId?: string | null;
  visualId?: string | null;
}) {
  const session = useOptionalStudySession();
  const haystack = relateFrom ?? query;
  const headings = markdown ? cheatSheetHeadings(markdown) : [];
  const heading =
    headingId && headings.length > 0
      ? headings.find((item) => item.id === headingId) ?? null
      : markdown
        ? relatedHeading(haystack, markdown)
        : null;
  const visualId =
    visualFocus ??
    (visuals && visuals.length > 0 ? relatedVisualId(haystack, visuals) : null);
  const source = Boolean(session?.available && query.trim().length >= 3);

  if (!source && !heading && !visualId) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {source ? <StudyLink query={query} /> : null}
      {heading && session ? (
        <button
          type="button"
          onClick={() => session.openSheet(heading.id, query)}
          className={studyActionClass}
        >
          Tahák
        </button>
      ) : null}
      {visualId && session?.hasVisuals ? (
        <button
          type="button"
          onClick={() => session.openFigures(visualId, query)}
          className={studyActionClass}
        >
          Schéma
        </button>
      ) : null}
    </div>
  );
}

export function studyPanelClass(active: boolean) {
  return cn(active ? "block" : "hidden");
}
