import { PDFParse } from "pdf-parse";

import { MAX_PDF_TEXT_CHARS } from "@/lib/documents/constants";
import { normalizePdfArtifacts } from "@/lib/documents/text-normalize";

export function cleanExtractedText(text: string) {
  return normalizePdfArtifacts(text)
    .replace(/\r/g, "")
    .replace(/(\p{L})-\n+(\p{L})/gu, "$1$2")
    .replace(/\f/g, "\n\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/^\s*\d{1,4}\s*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function takeSourceBudget(text: string, maxChars: number) {
  const cleaned = cleanExtractedText(text);
  if (cleaned.length <= maxChars) {
    return cleaned;
  }

  const gap = "\n…\n";
  const head = Math.floor(maxChars * 0.5);
  const tail = Math.floor(maxChars * 0.25);
  const mid = Math.max(0, maxChars - head - tail - gap.length * 2);
  const midStart = Math.max(head, Math.floor((cleaned.length - mid) / 2));

  return [
    cleaned.slice(0, head).trimEnd(),
    gap,
    cleaned.slice(midStart, midStart + mid).trim(),
    gap,
    cleaned.slice(-tail).trimStart(),
  ].join("");
}

export async function extractPdfPages(bytes: Uint8Array) {
  const parser = new PDFParse({ data: bytes.slice() });

  try {
    const result = await parser.getText();
    return result.pages.map((page) => ({
      page: page.num,
      text: cleanExtractedText(page.text).slice(0, 12_000),
    }));
  } finally {
    await parser.destroy();
  }
}

export async function extractPdfText(bytes: Uint8Array) {
  const parser = new PDFParse({ data: bytes.slice() });

  try {
    const result = await parser.getText();
    const text = cleanExtractedText(result.text).slice(0, MAX_PDF_TEXT_CHARS);
    const pageCount = result.pages.length || result.total || 0;

    return { text, pageCount };
  } finally {
    await parser.destroy();
  }
}
