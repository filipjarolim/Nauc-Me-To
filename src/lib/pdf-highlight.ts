"use client";

import { Util, type PageViewport } from "pdfjs-dist";

import {
  findExactFoldedRanges,
  overlappingIndices,
} from "@/lib/source-locate";

export type PdfGlyph = {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
};

export type HighlightBox = {
  left: number;
  top: number;
  width: number;
  height: number;
};

function glyphRun(items: PdfGlyph[]) {
  let text = "";
  const spans: Array<{ start: number; end: number; index: number }> = [];

  items.forEach((item, index) => {
    const start = text.length;
    text += item.str;
    if (item.hasEOL) {
      text += " ";
    }
    spans.push({ start, end: text.length, index });
  });

  return { text, spans };
}

export function layerPlainText(root: HTMLElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let text = "";
  let node = walker.nextNode();
  while (node) {
    text += (node as Text).data;
    node = walker.nextNode();
  }
  return text;
}

export function glyphOffsetsToLayerOffsets(
  items: PdfGlyph[],
  start: number,
  end: number,
) {
  let glyphAt = 0;
  let layerAt = 0;
  let mappedStart: number | undefined;
  let mappedEnd: number | undefined;

  for (const item of items) {
    const length = item.str.length;
    const overlapStart = Math.max(start, glyphAt);
    const overlapEnd = Math.min(end, glyphAt + length);
    if (overlapStart < overlapEnd) {
      const from = layerAt + (overlapStart - glyphAt);
      const to = layerAt + (overlapEnd - glyphAt);
      mappedStart = mappedStart === undefined ? from : Math.min(mappedStart, from);
      mappedEnd = mappedEnd === undefined ? to : Math.max(mappedEnd, to);
    }
    glyphAt += length + (item.hasEOL ? 1 : 0);
    layerAt += length;
  }

  if (mappedStart === undefined || mappedEnd === undefined || mappedEnd <= mappedStart) {
    return null;
  }
  return { start: mappedStart, end: mappedEnd };
}

function boxFromItem(
  item: PdfGlyph,
  viewport: PageViewport,
  from: number,
  to: number,
): HighlightBox | null {
  const length = Math.max(item.str.length, 1);
  const start = Math.max(0, Math.min(from, length)) / length;
  const end = Math.max(start, Math.min(to, length) / length);
  if (end - start <= 0) {
    return null;
  }

  const tx = Util.transform(viewport.transform, item.transform);
  const fontSize = Math.hypot(item.transform[0] ?? 0, item.transform[1] ?? 0) || 1;
  const axis = Math.hypot(tx[0], tx[1]) || viewport.scale;
  const height = Math.hypot(tx[2], tx[3]) || Math.max(item.height * viewport.scale, 1);
  const width = Math.max(
    item.width * (axis / fontSize),
    item.str.length * height * 0.32,
    1,
  );
  return {
    left: tx[4] + width * start,
    top: tx[5] - height,
    width: Math.max(1, width * (end - start)),
    height,
  };
}

function mergeBoxes(boxes: HighlightBox[], inflate = true) {
  const sorted = [...boxes].sort((left, right) => {
    const line = Math.max(left.height, right.height) * 0.55;
    if (Math.abs(left.top - right.top) > line) {
      return left.top - right.top;
    }
    return left.left - right.left;
  });
  const merged: HighlightBox[] = [];

  for (const box of sorted) {
    const last = merged.at(-1);
    const line = Math.max(last?.height ?? 0, box.height);
    const sameLine = last && Math.abs(last.top - box.top) < line * 0.45;
    const gap = last ? box.left - (last.left + last.width) : Number.POSITIVE_INFINITY;
    const touching =
      last &&
      (gap <= Math.max(5, line * 0.32) ||
        (sameLine && gap <= Math.max(line * 6, 48)));

    if (last && sameLine && touching) {
      const right = Math.max(last.left + last.width, box.left + box.width);
      const bottom = Math.max(last.top + last.height, box.top + box.height);
      last.left = Math.min(last.left, box.left);
      last.top = Math.min(last.top, box.top);
      last.width = right - last.left;
      last.height = bottom - last.top;
      continue;
    }

    merged.push({ ...box });
  }

  if (!inflate) {
    return merged;
  }

  return merged.map((box) => ({
    left: box.left - 1,
    top: box.top - 1.4,
    width: box.width + 2,
    height: box.height + 2.6,
  }));
}

export function unionHighlight(boxes: HighlightBox[]) {
  const first = boxes[0];
  if (!first) {
    return null;
  }

  let left = first.left;
  let top = first.top;
  let right = first.left + first.width;
  let bottom = first.top + first.height;

  for (const box of boxes.slice(1)) {
    left = Math.min(left, box.left);
    top = Math.min(top, box.top);
    right = Math.max(right, box.left + box.width);
    bottom = Math.max(bottom, box.top + box.height);
  }

  return {
    left,
    top,
    width: right - left,
    height: bottom - top,
  };
}

function unscaleBoxes(boxes: HighlightBox[], scale: number) {
  if (boxes.length === 0 || scale < 0.05 || Math.abs(scale - 1) < 0.015) {
    return boxes;
  }
  return boxes.map((box) => ({
    left: box.left / scale,
    top: box.top / scale,
    width: box.width / scale,
    height: box.height / scale,
  }));
}

function pickHighlightRange<T extends { start: number }>(
  ranges: T[],
  occurrence: number,
  preferredStart?: number,
) {
  if (ranges.length === 0) {
    return undefined;
  }
  if (preferredStart !== undefined) {
    return ranges.reduce((best, range) =>
      Math.abs(range.start - preferredStart) < Math.abs(best.start - preferredStart)
        ? range
        : best,
    );
  }
  return ranges[Math.min(Math.max(occurrence, 0), ranges.length - 1)];
}

export function highlightBoxesForRange(
  items: PdfGlyph[],
  viewport: PageViewport,
  start: number,
  end: number,
) {
  if (end <= start) {
    return [] as HighlightBox[];
  }
  const { spans } = glyphRun(items);
  const boxes: HighlightBox[] = [];
  for (const index of overlappingIndices(spans, start, end)) {
    const span = spans[index];
    const item = items[index];
    if (!span || !item || !item.str) {
      continue;
    }
    const from = Math.max(0, start - span.start);
    const to = Math.min(item.str.length, end - span.start);
    const box = boxFromItem(item, viewport, from, to);
    if (box) {
      boxes.push(box);
    }
  }
  return mergeBoxes(boxes);
}

function rangesForNeedle(text: string, query: string) {
  return findExactFoldedRanges(text, query);
}

export function highlightBoxesForQuery(
  items: PdfGlyph[],
  viewport: PageViewport,
  query: string,
  occurrence: number,
  preferredStart?: number,
) {
  const { text, spans } = glyphRun(items);
  const range = pickHighlightRange(
    rangesForNeedle(text, query),
    occurrence,
    preferredStart,
  );
  if (!range) {
    return [] as HighlightBox[];
  }

  const boxes: HighlightBox[] = [];
  for (const index of overlappingIndices(spans, range.start, range.end)) {
    const span = spans[index];
    const item = items[index];
    if (!span || !item || !item.str) {
      continue;
    }
    const from = Math.max(0, range.start - span.start);
    const to = Math.min(item.str.length, range.end - span.start);
    const box = boxFromItem(item, viewport, from, to);
    if (box) {
      boxes.push(box);
    }
  }

  return mergeBoxes(boxes);
}

function originScale(layer: HTMLElement, origin: DOMRect) {
  return origin.width / Math.max(layer.offsetWidth, 1);
}

export function highlightBoxesFromLayer(
  root: HTMLElement,
  layer: HTMLElement,
  start: number,
  end: number,
) {
  const origin = layer.getBoundingClientRect();
  return unscaleBoxes(
    boxesFromTextOffsets(root, start, end, origin),
    originScale(layer, origin),
  );
}

export function highlightBoxesFromDivs(
  root: HTMLElement,
  query: string,
  occurrence: number,
  pageBox: DOMRect,
  preferredStart?: number,
  layer?: HTMLElement,
) {
  const text = layerPlainText(root);
  const range = pickHighlightRange(
    rangesForNeedle(text, query),
    occurrence,
    preferredStart,
  );
  if (!range) {
    return [] as HighlightBox[];
  }

  const originLayer = layer ?? root;
  const scale = originScale(originLayer, pageBox);
  const tight = boxesFromTextOffsets(root, range.start, range.end, pageBox);
  if (tight.length > 0) {
    return unscaleBoxes(tight, scale);
  }

  const divs = Array.from(root.querySelectorAll<HTMLElement>("span"));
  const spans: Array<{ start: number; end: number }> = [];
  let offset = 0;
  for (const node of divs) {
    const start = offset;
    offset += node.textContent?.length ?? 0;
    spans.push({ start, end: offset });
  }

  return unscaleBoxes(
    boxesFromDivs(
      divs,
      overlappingIndices(spans, range.start, range.end),
      pageBox,
    ),
    scale,
  );
}

export function boxesFromTextOffsets(
  root: HTMLElement,
  start: number,
  end: number,
  pageBox: DOMRect,
) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let offset = 0;
  const boxes: HighlightBox[] = [];
  let node = walker.nextNode();

  while (node) {
    const text = node as Text;
    const length = text.data.length;
    const overlapStart = Math.max(start, offset);
    const overlapEnd = Math.min(end, offset + length);
    if (overlapStart < overlapEnd) {
      const range = document.createRange();
      try {
        range.setStart(text, overlapStart - offset);
        range.setEnd(text, overlapEnd - offset);
        for (const rect of range.getClientRects()) {
          if (rect.width < 0.5 || rect.height < 0.5) {
            continue;
          }
          boxes.push({
            left: rect.left - pageBox.left,
            top: rect.top - pageBox.top,
            width: rect.width,
            height: rect.height,
          });
        }
      } catch {
        /* skip broken range */
      }
    }
    offset += length;
    if (offset >= end) {
      break;
    }
    node = walker.nextNode();
  }

  return mergeBoxes(dropGiantBoxes(boxes));
}

function dropGiantBoxes(boxes: HighlightBox[]) {
  if (boxes.length < 2) {
    return boxes;
  }
  const heights = [...boxes.map((box) => box.height)].sort((left, right) => left - right);
  const median = heights[Math.floor(heights.length / 2)] ?? 0;
  if (median <= 0) {
    return boxes;
  }
  return boxes.filter((box) => box.height <= median * 2.4);
}

export function boxesFromDivs(
  divs: Array<HTMLElement | undefined>,
  indices: number[],
  pageBox: DOMRect,
) {
  const boxes: HighlightBox[] = [];

  for (const index of indices) {
    const node = divs[index];
    if (!node?.isConnected) {
      continue;
    }
    const rect = node.getBoundingClientRect();
    if (rect.width < 0.5 || rect.height < 0.5) {
      continue;
    }
    boxes.push({
      left: rect.left - pageBox.left,
      top: rect.top - pageBox.top,
      width: rect.width,
      height: rect.height,
    });
  }

  return mergeBoxes(boxes);
}

function placeMark(layer: HTMLElement, box: HighlightBox, className: string) {
  const mark = document.createElement("span");
  mark.className = className;
  mark.style.left = `${box.left}px`;
  mark.style.top = `${box.top}px`;
  mark.style.width = `${box.width}px`;
  mark.style.height = `${box.height}px`;
  layer.append(mark);
}

function unionBox(left: HighlightBox, right: HighlightBox): HighlightBox {
  const leftEdge = Math.min(left.left, right.left);
  const topEdge = Math.min(left.top, right.top);
  return {
    left: leftEdge,
    top: topEdge,
    width: Math.max(left.left + left.width, right.left + right.width) - leftEdge,
    height: Math.max(left.top + left.height, right.top + right.height) - topEdge,
  };
}

function stacksOver(left: HighlightBox, right: HighlightBox) {
  const tall = Math.max(left.height, right.height);
  const narrow = Math.min(left.width, right.width);
  if (left.width > tall * 4 || right.width > tall * 4) {
    return false;
  }
  const overlap =
    Math.min(left.left + left.width, right.left + right.width) -
    Math.max(left.left, right.left);
  if (overlap < narrow * 0.55) {
    return false;
  }
  const gap =
    Math.max(left.top, right.top) -
    Math.min(left.top + left.height, right.top + right.height);
  return gap <= tall * 0.5;
}

function joinStacks(boxes: HighlightBox[]) {
  const merged = boxes.map((box) => ({ ...box }));
  let changed = true;

  while (changed) {
    changed = false;
    for (let index = 0; index < merged.length && !changed; index += 1) {
      for (let other = index + 1; other < merged.length; other += 1) {
        const left = merged[index];
        const right = merged[other];
        if (!left || !right || !stacksOver(left, right)) {
          continue;
        }
        merged[index] = unionBox(left, right);
        merged.splice(other, 1);
        changed = true;
        break;
      }
    }
  }

  return merged;
}

function sameRow(left: HighlightBox, right: HighlightBox) {
  const top = Math.max(left.top, right.top);
  const bottom = Math.min(left.top + left.height, right.top + right.height);
  return bottom - top > Math.min(left.height, right.height) * 0.5;
}

function cutOutBoxes(band: HighlightBox[], core: HighlightBox[]) {
  const kept: HighlightBox[] = [];

  for (const box of band) {
    let pieces: HighlightBox[] = [box];

    for (const hole of core) {
      const next: HighlightBox[] = [];
      for (const piece of pieces) {
        if (!sameRow(piece, hole)) {
          next.push(piece);
          continue;
        }
        const from = Math.max(piece.left, hole.left);
        const to = Math.min(piece.left + piece.width, hole.left + hole.width);
        if (to <= from) {
          next.push(piece);
          continue;
        }
        if (from - piece.left > 1.5) {
          next.push({ ...piece, width: from - piece.left });
        }
        const rest = piece.left + piece.width - to;
        if (rest > 1.5) {
          next.push({ ...piece, left: to, width: rest });
        }
      }
      pieces = next;
    }

    kept.push(...pieces);
  }

  return kept;
}

export function paintHighlightBoxes(
  layer: HTMLElement,
  boxes: HighlightBox[],
  coreBoxes: HighlightBox[] = [],
) {
  layer.replaceChildren();

  const band = mergeBoxes(boxes, false);
  const core = joinStacks(mergeBoxes(coreBoxes, false));
  const context = core.length > 0 ? cutOutBoxes(band, core) : band;

  context.forEach((box, index) => {
    placeMark(
      layer,
      box,
      index === 0 && core.length === 0 ? "pdf-hit pdf-hit-now" : "pdf-hit",
    );
  });
  core.forEach((box) => placeMark(layer, box, "pdf-hit-core"));

  const framed = band.length > 0 ? band : core;
  return unionHighlight(framed);
}
