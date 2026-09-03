export type KitPane = "quiz" | "sheet" | "figures" | "cards";
export type StudyPane = KitPane | "source" | "notes" | "main";
export type OverlaySnap = "peek" | "half" | "full";

export const KIT_PANES: KitPane[] = ["quiz", "sheet", "figures", "cards"];
export const PANE_LABEL: Record<StudyPane, string> = {
  quiz: "Kvíz",
  sheet: "Tahák",
  figures: "Schémata",
  cards: "Karty",
  source: "Zdroj",
  notes: "Poznámky",
  main: "Sada",
};

const STORAGE_KEY = "examkit-layout";
const LEGACY_KEY = "examkit-split";

export type LayoutMemory = {
  order: StudyPane[];
  open: StudyPane[];
  weights: Partial<Record<StudyPane, number>>;
  stacked: boolean;
};

function storageKey(documentId?: string | null) {
  return documentId ? `${STORAGE_KEY}:${documentId}` : STORAGE_KEY;
}

export function minPaneShare(count: number) {
  if (count >= 4) {
    return 0.16;
  }
  if (count === 3) {
    return 0.2;
  }
  return 0.28;
}

export function normalizeWeights(
  panes: StudyPane[],
  weights: Partial<Record<StudyPane, number>>,
) {
  const raw = panes.map((pane) => {
    const value = weights[pane];
    return typeof value === "number" && value > 0 ? value : 1;
  });
  const sum = raw.reduce((total, value) => total + value, 0) || 1;
  const next: Partial<Record<StudyPane, number>> = { ...weights };
  panes.forEach((pane, index) => {
    next[pane] = raw[index] / sum;
  });
  return next;
}

export function clampPair(
  left: number,
  right: number,
  delta: number,
  min: number,
) {
  let nextLeft = left + delta;
  let nextRight = right - delta;
  if (nextLeft < min) {
    nextRight -= min - nextLeft;
    nextLeft = min;
  }
  if (nextRight < min) {
    nextLeft -= min - nextRight;
    nextRight = min;
  }
  return [nextLeft, nextRight] as const;
}

export function movePane(order: StudyPane[], from: StudyPane, to: StudyPane) {
  if (from === to) {
    return order;
  }
  const next = order.filter((pane) => pane !== from);
  const index = next.indexOf(to);
  if (index === -1) {
    next.push(from);
    return next;
  }
  next.splice(index, 0, from);
  return next;
}

export function defaultLayout(
  hasKit: boolean,
  hasSource: boolean,
  hasNotes: boolean,
): LayoutMemory {
  return {
    order: hasKit
      ? [
          "quiz",
          "sheet",
          "cards",
          "figures",
          ...(hasSource ? (["source"] as const) : []),
          ...(hasNotes ? (["notes"] as const) : []),
        ]
      : [
          ...(hasSource ? (["source"] as const) : []),
          ...(hasNotes ? (["notes"] as const) : []),
        ],
    open: hasKit
      ? ["quiz"]
      : hasSource
        ? ["source"]
        : hasNotes
          ? ["notes"]
          : [],
    weights: hasKit
      ? { quiz: 1 }
      : hasSource
        ? { source: 1 }
        : hasNotes
          ? { notes: 1 }
          : {},
    stacked: false,
  };
}

export function readLayout(
  hasKit: boolean,
  hasSource: boolean,
  hasVisuals: boolean,
  hasNotes: boolean,
  documentId?: string | null,
): LayoutMemory {
  const fallback = defaultLayout(hasKit, hasSource, hasNotes);
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const raw =
      window.localStorage.getItem(storageKey(documentId)) ??
      (documentId ? null : window.localStorage.getItem(STORAGE_KEY));
    if (raw) {
      return sanitizeLayout(
        JSON.parse(raw) as LayoutMemory,
        hasKit,
        hasSource,
        hasVisuals,
        hasNotes,
      );
    }

    const legacy = window.localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as {
        open?: boolean;
        kitShare?: number;
      };
      const open: StudyPane[] = hasKit
        ? ["quiz"]
        : hasSource
          ? ["source"]
          : hasNotes
            ? ["notes"]
            : [];
      const weights: Partial<Record<StudyPane, number>> = {};
      if (parsed.open && hasSource) {
        if (!open.includes("source")) {
          open.push("source");
        }
        const kitShare =
          typeof parsed.kitShare === "number" ? parsed.kitShare : 0.52;
        if (hasKit) {
          weights.quiz = kitShare;
        }
        weights.source = hasKit ? 1 - kitShare : 1;
      }
      return sanitizeLayout(
        { ...fallback, open, weights },
        hasKit,
        hasSource,
        hasVisuals,
        hasNotes,
      );
    }
  } catch {
    return fallback;
  }

  return fallback;
}

export function writeLayout(
  memory: LayoutMemory,
  documentId?: string | null,
) {
  window.localStorage.setItem(storageKey(documentId), JSON.stringify(memory));
}

function allowedPanes(
  hasKit: boolean,
  hasSource: boolean,
  hasVisuals: boolean,
  hasNotes: boolean,
) {
  const panes: StudyPane[] = [];
  if (hasKit) {
    panes.push("quiz", "sheet", "cards");
    if (hasVisuals) {
      panes.push("figures");
    }
  }
  if (hasSource) {
    panes.push("source");
  }
  if (hasNotes) {
    panes.push("notes");
  }
  return panes;
}

export function sanitizeLayout(
  memory: Partial<LayoutMemory>,
  hasKit: boolean,
  hasSource: boolean,
  hasVisuals: boolean,
  hasNotes: boolean,
): LayoutMemory {
  const allowed = allowedPanes(hasKit, hasSource, hasVisuals, hasNotes);
  const fallback = defaultLayout(hasKit, hasSource, hasNotes);
  const known = new Set(allowed);
  const order = [
    ...(memory.order ?? fallback.order).filter((pane) => known.has(pane)),
    ...allowed.filter((pane) => !(memory.order ?? []).includes(pane)),
  ];
  let open = (memory.open ?? fallback.open).filter((pane) => known.has(pane));
  if (open.length === 0) {
    open = hasKit
      ? ["quiz"]
      : hasSource
        ? ["source"]
        : hasNotes
          ? ["notes"]
          : [];
  }
  // Fresh uploads / pre-kit: always keep the source visible.
  if (!hasKit && hasSource && !open.includes("source")) {
    open = ["source", ...open];
  }
  return {
    order,
    open,
    weights: normalizeWeights(open, memory.weights ?? {}),
    stacked: Boolean(memory.stacked),
  };
}

export function insertPaneWeights(
  open: StudyPane[],
  weights: Partial<Record<StudyPane, number>>,
  pane: StudyPane,
) {
  const share = 1 / Math.max(open.length, 1);
  const next: Partial<Record<StudyPane, number>> = { ...weights };
  const others = open.filter((item) => item !== pane);
  const othersSum =
    others.reduce((sum, item) => sum + (weights[item] ?? 1), 0) || 1;
  others.forEach((item) => {
    next[item] = ((weights[item] ?? 1) / othersSum) * (1 - share);
  });
  next[pane] = share;
  return next;
}

export function mosaicTemplate(
  panes: StudyPane[],
  open: StudyPane[],
  weights: Partial<Record<StudyPane, number>>,
) {
  const isOpen = (pane: StudyPane) => open.includes(pane);
  const parts: string[] = [];

  panes.forEach((pane, index) => {
    const weight = isOpen(pane) ? Math.max(weights[pane] ?? 1, 0.0001) : 0;
    parts.push(`minmax(0, ${weight}fr)`);
    if (index < panes.length - 1) {
      const laterOpen = panes.slice(index + 1).some(isOpen);
      parts.push(isOpen(pane) && laterOpen ? "1px" : "0px");
    }
  });

  return parts.join(" ");
}
