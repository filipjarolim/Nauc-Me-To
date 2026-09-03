"use client";

import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";

import {
  useFocusTarget,
  useStudySession,
  type StudyPane,
} from "@/components/study-session";
import {
  clampPair,
  minPaneShare,
  mosaicTemplate,
} from "@/lib/study-layout";
import { cn } from "@/lib/utils";

export function StudyMosaic({
  render,
}: {
  render: Partial<Record<StudyPane, ReactNode>>;
}) {
  useFocusTarget();
  const session = useStudySession();
  const mosaicRef = useRef<HTMLDivElement | null>(null);
  const [narrow, setNarrow] = useState(false);
  const [kept, setKept] = useState<StudyPane[]>(session.openPanes);
  const liveWeights = useRef(session.weights);

  liveWeights.current = session.weights;

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const sync = () => setNarrow(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setKept((current) => {
      const next = [...current];
      for (const pane of session.openPanes) {
        if (!next.includes(pane)) {
          next.push(pane);
        }
      }
      return next;
    });
  }, [session.openPanes]);

  const panes = session.order.filter((pane) => render[pane] != null);
  const visible = session.compact ? [session.primary] : session.openPanes;
  const stacked = session.compact ? false : session.stacked || narrow;
  const template = mosaicTemplate(panes, visible, session.weights);
  const split = visible.filter((pane) => render[pane] != null).length > 1;
  const solo = visible.filter((pane) => render[pane] != null);
  const soloPane = solo.length === 1 ? solo[0] : null;

  if (session.compact) {
    const pane = session.primary;
    const body = render[pane];
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <section
          data-study-pane={pane}
          data-open="true"
          className="study-pane min-h-0 min-w-0 flex-1 overflow-hidden"
        >
          <div
            className={cn(
              "relative h-full min-h-0",
              pane === "source" || pane === "notes"
                ? "bg-background"
                : "overflow-auto px-4 py-4",
              session.overlay &&
                pane !== "source" &&
                pane !== "notes" &&
                "pb-[min(46dvh,24rem)]",
            )}
          >
            {pane === "source" || pane === "notes" ? (
              body
            ) : (
              <div className="mx-auto w-full min-w-0 max-w-3xl pb-4">{body}</div>
            )}
          </div>
        </section>
      </div>
    );
  }

  function applyTemplate(weights: typeof session.weights) {
    const node = mosaicRef.current;
    if (!node) {
      return;
    }
    const next = mosaicTemplate(panes, visible, weights);
    if (stacked) {
      node.style.gridTemplateRows = next;
      node.style.gridTemplateColumns = "minmax(0, 1fr)";
    } else {
      node.style.gridTemplateColumns = next;
      node.style.gridTemplateRows = "minmax(0, 1fr)";
    }
  }

  function onHandleDown(
    event: PointerEvent<HTMLButtonElement>,
    left: StudyPane,
    right: StudyPane,
  ) {
    event.preventDefault();
    const board = mosaicRef.current;
    if (!board) {
      return;
    }
    const view: HTMLDivElement = board;

    const size = stacked ? view.clientHeight : view.clientWidth;
    if (size <= 0) {
      return;
    }

    let last = stacked ? event.clientY : event.clientX;
    const min = minPaneShare(session.openPanes.length);
    view.dataset.resizing = "true";

    function move(nextEvent: Event) {
      if (!(nextEvent instanceof PointerEvent)) {
        return;
      }
      const point = stacked ? nextEvent.clientY : nextEvent.clientX;
      const current = liveWeights.current;
      const leftWeight = current[left] ?? 1 / session.openPanes.length;
      const rightWeight = current[right] ?? 1 / session.openPanes.length;
      const [nextLeft, nextRight] = clampPair(
        leftWeight,
        rightWeight,
        (point - last) / size,
        min,
      );
      last = point;
      liveWeights.current = { ...current, [left]: nextLeft, [right]: nextRight };
      applyTemplate(liveWeights.current);
    }

    function up() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      view.dataset.resizing = "false";
      session.commitWeights(liveWeights.current);
    }

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  return (
    <div
      ref={mosaicRef}
      className={cn("study-mosaic", stacked ? "study-mosaic-col" : "study-mosaic-row")}
      data-resizing="false"
      style={
        stacked
          ? { gridTemplateRows: template, gridTemplateColumns: "minmax(0, 1fr)" }
          : { gridTemplateColumns: template, gridTemplateRows: "minmax(0, 1fr)" }
      }
    >
      {panes.map((pane, index) => {
        const open = visible.includes(pane);
        const nextOpen = panes.slice(index + 1).find((item) => visible.includes(item));
        const mounted = session.compact
          ? open
          : pane === "source" || pane === "notes"
            ? open
            : open || kept.includes(pane);
        const centered = Boolean(
          soloPane && pane !== "source" && pane !== "notes",
        );

        return (
          <Fragment key={pane}>
            <section
              data-study-pane={pane}
              data-open={open ? "true" : "false"}
              aria-hidden={!open}
              inert={!open}
              className="study-pane min-h-0 min-w-0 overflow-hidden"
            >
              {mounted ? (
                <div
                  className={cn(
                    "relative h-full min-h-0",
                    pane === "source" || pane === "notes"
                      ? "bg-background"
                      : "overflow-auto",
                    pane !== "source" &&
                      pane !== "notes" &&
                      split &&
                      "px-5 py-5",
                  )}
                >
                  {centered ? (
                    <div
                      className={cn(
                        "mx-auto w-full max-w-3xl",
                        session.compact ? "px-0 py-2" : "px-5 py-8",
                      )}
                    >
                      {render[pane]}
                    </div>
                  ) : (
                    render[pane]
                  )}
                </div>
              ) : null}
            </section>

            {index < panes.length - 1 ? (
              <button
                type="button"
                tabIndex={open && nextOpen ? 0 : -1}
                aria-hidden={!open || !nextOpen}
                aria-label="Posunout rozdělení"
                className="study-handle relative z-10 touch-none bg-border print:hidden"
                onPointerDown={(event) => {
                  if (!open || !nextOpen) {
                    return;
                  }
                  onHandleDown(event, pane, nextOpen);
                }}
                onDoubleClick={() => session.equalize()}
              >
                <span
                  className={cn(
                    "absolute bg-transparent",
                    stacked
                      ? "inset-x-0 inset-y-[-8px] cursor-row-resize"
                      : "inset-x-0 inset-y-[-8px] cursor-row-resize md:inset-x-[-8px] md:inset-y-0 md:cursor-col-resize",
                  )}
                />
              </button>
            ) : null}
          </Fragment>
        );
      })}
    </div>
  );
}
