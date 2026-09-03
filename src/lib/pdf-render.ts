"use client";

import {
  getDocument,
  GlobalWorkerOptions,
  OutputScale,
  TextLayer,
  type PDFDocumentProxy,
  type PDFPageProxy,
  type RenderTask,
} from "pdfjs-dist";

import {
  glyphOffsetsToLayerOffsets,
  highlightBoxesForQuery,
  highlightBoxesForRange,
  highlightBoxesFromDivs,
  highlightBoxesFromLayer,
  layerPlainText,
  paintHighlightBoxes,
  type HighlightBox,
  type PdfGlyph,
} from "@/lib/pdf-highlight";
import { normalizePdfArtifacts } from "@/lib/documents/text-normalize";

let workerConfigured = false;

function ensureWorker() {
  if (workerConfigured || typeof window === "undefined") {
    return;
  }
  GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  workerConfigured = true;
}

function isGlyph(item: unknown): item is PdfGlyph {
  return (
    typeof item === "object" &&
    item !== null &&
    "str" in item &&
    typeof (item as { str: unknown }).str === "string" &&
    "transform" in item
  );
}

export function glyphsFromContent(items: unknown[]) {
  const glyphs: PdfGlyph[] = [];
  for (const item of items) {
    if (isGlyph(item)) {
      glyphs.push(item);
    }
  }
  return glyphs;
}

export function textFromGlyphs(glyphs: PdfGlyph[]) {
  return normalizePdfArtifacts(
    glyphs.map((item) => item.str + (item.hasEOL ? " " : "")).join(""),
  );
}

export async function openPdfDocument(url: string) {
  ensureWorker();
  const task = getDocument({
    url,
    withCredentials: true,
    isEvalSupported: false,
  });
  return task.promise;
}

export async function extractPdfPageTexts(pdf: PDFDocumentProxy) {
  const pages: Array<{ page: number; text: string }> = [];

  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const content = await page.getTextContent();
    pages.push({
      page: number,
      text: textFromGlyphs(glyphsFromContent(content.items)),
    });
    page.cleanup();
  }

  return pages;
}

let activeRender: RenderTask | null = null;

export async function renderPdfPage({
  page,
  canvas,
  textLayer,
  highlightLayer,
  pageBox,
  width,
  queries,
  occurrence,
  preferredStart,
  preferredEnd,
  coreQuery,
  coreStart,
  coreEnd,
}: {
  page: PDFPageProxy;
  canvas: HTMLCanvasElement;
  textLayer: HTMLDivElement;
  highlightLayer: HTMLDivElement;
  pageBox: HTMLElement;
  width: number;
  queries: string[];
  occurrence: number;
  preferredStart?: number;
  preferredEnd?: number;
  coreQuery?: string;
  coreStart?: number;
  coreEnd?: number;
}): Promise<HighlightBox | null> {
  const unscaled = page.getViewport({ scale: 1 });
  const scale = Math.max(0.6, width / unscaled.width);
  const viewport = page.getViewport({ scale });
  const output = new OutputScale();

  pageBox.style.setProperty("--scale-factor", String(scale));
  pageBox.style.setProperty("--total-scale-factor", String(scale));
  pageBox.style.setProperty("--scale-round-x", "1px");
  pageBox.style.setProperty("--scale-round-y", "1px");

  canvas.width = Math.floor(viewport.width * output.sx);
  canvas.height = Math.floor(viewport.height * output.sy);
  canvas.style.width = `${Math.floor(viewport.width)}px`;
  canvas.style.height = `${Math.floor(viewport.height)}px`;

  activeRender?.cancel();
  const renderTask: RenderTask = page.render({
    canvas,
    viewport,
    ...(output.scaled
      ? { transform: [output.sx, 0, 0, output.sy, 0, 0] }
      : {}),
  });
  activeRender = renderTask;
  try {
    await renderTask.promise;
  } catch (caught) {
    if (
      caught &&
      typeof caught === "object" &&
      "name" in caught &&
      caught.name === "RenderingCancelledException"
    ) {
      return null;
    }
    throw caught;
  } finally {
    if (activeRender === renderTask) {
      activeRender = null;
    }
  }

  const content = await page.getTextContent();
  const glyphs = glyphsFromContent(content.items);

  textLayer.replaceChildren();
  highlightLayer.replaceChildren();

  const layer = new TextLayer({
    textContentSource: content,
    container: textLayer,
    viewport,
  });
  await layer.render();
  textLayer.style.width = canvas.style.width;
  textLayer.style.height = canvas.style.height;
  highlightLayer.style.width = canvas.style.width;
  highlightLayer.style.height = canvas.style.height;

  const needles = queries
    .map((value) => value.trim())
    .filter((value) => value.length >= 3);
  if (needles.length === 0) {
    return null;
  }

  if (typeof document !== "undefined") {
    try {
      await document.fonts.ready;
    } catch {
      /* ignore */
    }
  }
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });

  const previousTransform = pageBox.style.transform;
  pageBox.style.transform = "none";

  try {
    const layerText = layerPlainText(textLayer);
    const at = Math.max(occurrence, 0);

    function boxesFor(from?: number, to?: number, needle?: string) {
      const mapped =
        from !== undefined && to !== undefined && to > from
          ? glyphOffsetsToLayerOffsets(glyphs, from, to)
          : null;

      if (mapped && mapped.start >= 0 && mapped.end <= layerText.length) {
        const fromLayer = highlightBoxesFromLayer(
          textLayer,
          highlightLayer,
          mapped.start,
          mapped.end,
        );
        if (fromLayer.length > 0) {
          return fromLayer;
        }
      }

      const trimmed = needle?.trim() ?? "";
      if (trimmed.length >= 3) {
        const origin = highlightLayer.getBoundingClientRect();
        const measured = highlightBoxesFromDivs(
          textLayer,
          trimmed,
          at,
          origin,
          mapped?.start,
          highlightLayer,
        );
        if (measured.length > 0) {
          return measured;
        }
        const fromGlyphs = highlightBoxesForQuery(
          glyphs,
          viewport,
          trimmed,
          at,
          from,
        );
        if (fromGlyphs.length > 0) {
          return fromGlyphs;
        }
      }

      if (from !== undefined && to !== undefined) {
        return highlightBoxesForRange(glyphs, viewport, from, to);
      }
      return [] as HighlightBox[];
    }

    const needle = needles[0] ?? "";
    let band = boxesFor(preferredStart, preferredEnd, needle);

    if (band.length === 0) {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
      band = boxesFor(preferredStart, preferredEnd, needle);
    }

    const core =
      coreQuery || coreStart !== undefined
        ? boxesFor(coreStart, coreEnd, coreQuery)
        : [];

    if (band.length === 0 && core.length === 0) {
      return null;
    }

    return paintHighlightBoxes(highlightLayer, band, core);
  } finally {
    pageBox.style.transform = previousTransform;
  }
}

export type { PDFDocumentProxy, PDFPageProxy };
