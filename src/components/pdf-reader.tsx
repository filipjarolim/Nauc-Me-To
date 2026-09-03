"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import type { HighlightBox } from "@/lib/pdf-highlight";
import type { SourcePage } from "@/lib/source-locate";

const FIT_ZOOM = 1;
const MIN_ZOOM = 1.14;
const MAX_ZOOM = 2.1;

function easeOut(t: number) {
  return 1 - (1 - t) ** 4;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function lerp(from: number, to: number, t: number) {
  return from + (to - from) * t;
}

function hitZoom(box: HighlightBox, viewW: number, viewH: number) {
  const zoomX = (viewW * 0.58) / Math.max(box.width, 24);
  const zoomY = (viewH * 0.4) / Math.max(box.height, 16);
  return clamp(Math.min(zoomX, zoomY), MIN_ZOOM, MAX_ZOOM);
}

export function PdfReader({
  documentId,
  queries,
  occurrence,
  queryAt,
  page,
  preferredStart,
  preferredEnd,
  coreQuery,
  coreStart,
  coreEnd,
  onPageCount,
  onLivePages,
  onMarked,
}: {
  documentId: string;
  queries: string[];
  occurrence: number;
  queryAt: number;
  page: number;
  preferredStart?: number;
  preferredEnd?: number;
  coreQuery?: string;
  coreStart?: number;
  coreEnd?: number;
  onPageCount?: (count: number) => void;
  onLivePages?: (pages: SourcePage[]) => void;
  onMarked?: (found: boolean) => void;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sizerRef = useRef<HTMLDivElement | null>(null);
  const pageBoxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);
  const highlightRef = useRef<HTMLDivElement | null>(null);
  const pdfRef = useRef<import("@/lib/pdf-render").PDFDocumentProxy | null>(null);
  const pageRef = useRef<import("@/lib/pdf-render").PDFPageProxy | null>(null);
  const loadId = useRef(0);
  const zoomRef = useRef(FIT_ZOOM);
  const motionRef = useRef(0);
  const pageSizeRef = useRef({ width: 0, height: 0 });
  const queriesKey = queries.join("\n");
  const queriesRef = useRef(queries);
  const onPageCountRef = useRef(onPageCount);
  const onLivePagesRef = useRef(onLivePages);
  const onMarkedRef = useRef(onMarked);
  queriesRef.current = queries;
  onPageCountRef.current = onPageCount;
  onLivePagesRef.current = onLivePages;
  onMarkedRef.current = onMarked;
  const [pageCount, setPageCount] = useState(0);
  const [width, setWidth] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  function pageSize() {
    const canvas = canvasRef.current;
    const widthPx =
      canvas?.offsetWidth ||
      Number.parseFloat(canvas?.style.width || "") ||
      pageSizeRef.current.width;
    const heightPx =
      canvas?.offsetHeight ||
      Number.parseFloat(canvas?.style.height || "") ||
      pageSizeRef.current.height;
    if (widthPx > 0 && heightPx > 0) {
      pageSizeRef.current = { width: widthPx, height: heightPx };
    }
    return pageSizeRef.current;
  }

  function applyZoom(zoom: number) {
    const sizer = sizerRef.current;
    const pageBox = pageBoxRef.current;
    const { width: pageW, height: pageH } = pageSize();
    if (!sizer || !pageBox || pageW <= 0 || pageH <= 0) {
      return;
    }
    zoomRef.current = zoom;
    sizer.style.width = `${pageW * zoom}px`;
    sizer.style.height = `${pageH * zoom}px`;
    pageBox.style.transform = `scale(${zoom})`;
  }

  function viewFocus() {
    const stage = stageRef.current;
    const pageBox = pageBoxRef.current;
    const { width: pageW, height: pageH } = pageSize();
    if (!stage || !pageBox || pageW <= 0 || pageH <= 0) {
      return { x: 0, y: 0 };
    }
    const page = pageBox.getBoundingClientRect();
    const view = stage.getBoundingClientRect();
    const cx = view.left + view.width / 2 - page.left;
    const cy = view.top + view.height / 2 - page.top;
    return {
      x: clamp((cx / Math.max(page.width, 1)) * pageW, 0, pageW),
      y: clamp((cy / Math.max(page.height, 1)) * pageH, 0, pageH),
    };
  }

  function alignFocus(focusX: number, focusY: number) {
    const stage = stageRef.current;
    const pageBox = pageBoxRef.current;
    const { width: pageW, height: pageH } = pageSize();
    if (!stage || !pageBox || pageW <= 0 || pageH <= 0) {
      return;
    }
    const page = pageBox.getBoundingClientRect();
    const view = stage.getBoundingClientRect();
    const hitX = page.left + (focusX / pageW) * page.width;
    const hitY = page.top + (focusY / pageH) * page.height;
    stage.scrollLeft += hitX - (view.left + view.width / 2);
    stage.scrollTop += hitY - (view.top + view.height / 2);
  }

  function stopMotion() {
    if (motionRef.current) {
      cancelAnimationFrame(motionRef.current);
      motionRef.current = 0;
    }
  }

  function animateTo(nextZoom: number, focusX: number, focusY: number, animate: boolean) {
    const stage = stageRef.current;
    if (!stage) {
      applyZoom(nextZoom);
      return;
    }

    const reduced =
      !animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fromZoom = zoomRef.current;
    const from = viewFocus();

    stopMotion();

    if (reduced || (Math.abs(nextZoom - fromZoom) < 0.02 && Math.hypot(focusX - from.x, focusY - from.y) < 12)) {
      applyZoom(nextZoom);
      alignFocus(focusX, focusY);
      return;
    }

    const start = performance.now();
    const duration = 520;

    function frame(now: number) {
      const t = easeOut(Math.min(1, (now - start) / duration));
      applyZoom(lerp(fromZoom, nextZoom, t));
      alignFocus(lerp(from.x, focusX, t), lerp(from.y, focusY, t));
      if (t < 1) {
        motionRef.current = requestAnimationFrame(frame);
        return;
      }
      motionRef.current = 0;
      applyZoom(nextZoom);
      alignFocus(focusX, focusY);
    }

    motionRef.current = requestAnimationFrame(frame);
  }

  function zoomToHit(box: HighlightBox, animate: boolean) {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }
    const pad = 18;
    const focus = {
      left: Math.max(0, box.left - pad),
      top: Math.max(0, box.top - pad),
      width: box.width + pad * 2,
      height: box.height + pad * 2,
    };
    animateTo(
      hitZoom(focus, stage.clientWidth, stage.clientHeight),
      box.left + box.width / 2,
      box.top + box.height / 2,
      animate,
    );
  }

  function zoomToFit(animate: boolean) {
    const { x, y } = viewFocus();
    animateTo(FIT_ZOOM, x, y, animate);
  }

  useEffect(() => {
    return () => stopMotion();
  }, []);

  useEffect(() => {
    const node = stageRef.current;
    if (!node) {
      return;
    }

    const update = () => {
      const next = Math.floor(node.clientWidth);
      if (next > 0) {
        setWidth(next);
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const current = ++loadId.current;
    setReady(false);
    setPageCount(0);

    void (async () => {
      try {
        const { openPdfDocument, extractPdfPageTexts } = await import(
          "@/lib/pdf-render"
        );
        const pdf = await openPdfDocument(`/api/files/${documentId}`);
        if (cancelled || current !== loadId.current) {
          await pdf.destroy();
          return;
        }
        const live = await extractPdfPageTexts(pdf);
        if (cancelled || current !== loadId.current) {
          await pdf.destroy();
          return;
        }
        pdfRef.current = pdf;
        setPageCount(pdf.numPages);
        onPageCountRef.current?.(pdf.numPages);
        onLivePagesRef.current?.(live);
        setError(null);
      } catch {
        if (!cancelled) {
          setError("PDF nejde otevřít.");
          onLivePagesRef.current?.([]);
        }
      }
    })();

    return () => {
      cancelled = true;
      void pdfRef.current?.destroy();
      pdfRef.current = null;
      pageRef.current = null;
    };
  }, [documentId]);

  useEffect(() => {
    const pdf = pdfRef.current;
    const canvas = canvasRef.current;
    const textLayer = textRef.current;
    const highlightLayer = highlightRef.current;
    const pageBox = pageBoxRef.current;
    if (!pdf || !canvas || !textLayer || !highlightLayer || !pageBox || width < 80) {
      return;
    }

    const target = Math.min(Math.max(1, page), pdf.numPages || 1);
    let cancelled = false;
    stopMotion();
    applyZoom(FIT_ZOOM);

    void (async () => {
      try {
        const { renderPdfPage } = await import("@/lib/pdf-render");
        pageRef.current?.cleanup();
        const pdfPage = await pdf.getPage(target);
        if (cancelled) {
          pdfPage.cleanup();
          return;
        }
        pageRef.current = pdfPage;
        const focus = await renderPdfPage({
          page: pdfPage,
          canvas,
          textLayer,
          highlightLayer,
          pageBox,
          width,
          queries: queriesRef.current,
          occurrence,
          preferredStart,
          preferredEnd,
          coreQuery,
          coreStart,
          coreEnd,
        });
        if (cancelled) {
          return;
        }
        setReady(true);
        setError(null);
        applyZoom(zoomRef.current);
        onMarkedRef.current?.(Boolean(focus));
        if (focus) {
          zoomToHit(focus, true);
        } else {
          zoomToFit(zoomRef.current > 1.02);
        }
      } catch (caught) {
        if (!cancelled) {
          console.error(caught);
          setError("Stranu nejde vykreslit.");
          onMarkedRef.current?.(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    coreEnd,
    coreQuery,
    coreStart,
    occurrence,
    page,
    pageCount,
    preferredEnd,
    preferredStart,
    queriesKey,
    queryAt,
    width,
  ]);

  return (
    <div ref={stageRef} className="pdf-stage absolute inset-0 overflow-auto px-3 py-3">
      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : null}
      <div ref={sizerRef} className="pdf-zoom-sizer">
        <div
          ref={pageBoxRef}
          className={cn("pdf-page", !ready && "min-h-48")}
        >
          <canvas ref={canvasRef} className="block bg-white" />
          <div ref={highlightRef} className="pdf-highlights" />
          <div ref={textRef} className="textLayer pdf-text" />
        </div>
      </div>
    </div>
  );
}
