import { unzipSync, strFromU8 } from "fflate";

import {
  cleanExtractedText,
  extractPdfPages,
  extractPdfText,
} from "@/lib/ai/extract-pdf";
import { MAX_SOURCE_TEXT_CHARS } from "@/lib/documents/constants";
import { extractIWorkText } from "@/lib/documents/extract-iwork";
import type { StudyFileKind } from "@/lib/documents/file-types";

function decodeUtf8(bytes: Uint8Array) {
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function decodeXmlEntities(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCharCode(Number(dec)),
    )
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'");
}

function officeXmlToText(xml: string) {
  const text = decodeXmlEntities(
    xml
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<w:instrText\b[^>]*>[\s\S]*?<\/w:instrText>/gi, " ")
      .replace(/<w:del\b[^>]*>[\s\S]*?<\/w:del>/gi, " ")
      .replace(/<w:drawing\b[\s\S]*?<\/w:drawing>/gi, " ")
      .replace(/<w:pict\b[\s\S]*?<\/w:pict>/gi, " ")
      .replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/gi, " ")
      .replace(/<w:tab\b[^>]*\/?>/gi, "\t")
      .replace(/<w:br\b[^>]*\/?>/gi, "\n")
      .replace(/<a:br\b[^>]*\/?>/gi, "\n")
      .replace(/<text:tab\b[^>]*\/?>/gi, "\t")
      .replace(/<text:line-break\b[^>]*\/?>/gi, "\n")
      .replace(/<\/w:tc>/gi, " · ")
      .replace(/<\/w:tr>/gi, "\n")
      .replace(/<\/table:table-cell>/gi, " · ")
      .replace(/<\/table:table-row>/gi, "\n")
      .replace(/<\/w:p>/gi, "\n")
      .replace(/<\/a:p>/gi, "\n")
      .replace(/<text:h\b[^>]*>/gi, "\n")
      .replace(/<text:p\b[^>]*>/gi, "\n")
      .replace(/<draw:page\b[^>]*>/gi, "\n\n")
      .replace(/<[^>]+>/g, " "),
  );
  return cleanExtractedText(text)
    .replace(/^[ \t]+/gm, "")
    .replace(/[ \t]+$/gm, "")
    .replace(/(?: ·)+/g, " · ")
    .replace(/^·\s*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function htmlToText(html: string) {
  return cleanExtractedText(
    decodeXmlEntities(
      html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/p>/gi, "\n\n")
        .replace(/<\/h[1-6]>/gi, "\n\n")
        .replace(/<\/div>/gi, "\n")
        .replace(/<\/li>/gi, "\n")
        .replace(/<[^>]+>/g, " "),
    ),
  );
}

function extractRtf(bytes: Uint8Array) {
  const raw = decodeUtf8(bytes);
  const text = cleanExtractedText(
    raw
      .replace(/\\'[0-9a-fA-F]{2}/g, " ")
      .replace(/\\[a-zA-Z]+\-?\d* ?/g, " ")
      .replace(/[{}]/g, " ")
      .replace(/\\\\/g, "\\"),
  );
  return { text: text.slice(0, MAX_SOURCE_TEXT_CHARS), pageCount: 1 };
}

function unzipOffice(bytes: Uint8Array) {
  try {
    return unzipSync(bytes);
  } catch {
    throw new Error("Soubor nejde otevřít.");
  }
}

function pptxSlideNames(files: Record<string, Uint8Array>) {
  return Object.keys(files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((left, right) => {
      const a = Number(/slide(\d+)/i.exec(left)?.[1] ?? 0);
      const b = Number(/slide(\d+)/i.exec(right)?.[1] ?? 0);
      return a - b;
    });
}

function extractDocx(bytes: Uint8Array) {
  const files = unzipOffice(bytes);
  const document = files["word/document.xml"];
  if (!document) {
    return { text: "", pageCount: 1 };
  }
  return {
    text: officeXmlToText(strFromU8(document)).slice(0, MAX_SOURCE_TEXT_CHARS),
    pageCount: 1,
  };
}

function extractPptxPages(bytes: Uint8Array): StudyPage[] {
  const files = unzipOffice(bytes);
  return pptxSlideNames(files).flatMap((name, index) => {
    const text = officeXmlToText(strFromU8(files[name])).slice(0, 12_000);
    return text ? [{ page: index + 1, text }] : [];
  });
}

function extractPptx(bytes: Uint8Array) {
  const pages = extractPptxPages(bytes);
  return {
    text: pages
      .map((page) => `## Snímek ${page.page}\n${page.text}`)
      .join("\n\n")
      .slice(0, MAX_SOURCE_TEXT_CHARS),
    pageCount: Math.max(pages.length, 1),
  };
}

function openDocumentXml(bytes: Uint8Array) {
  const files = unzipOffice(bytes);
  const document = files["content.xml"];
  return document ? strFromU8(document) : "";
}

function extractOdpPages(bytes: Uint8Array): StudyPage[] {
  const xml = openDocumentXml(bytes);
  if (!xml) {
    return [];
  }
  const chunks = xml.split(/<draw:page\b/i).slice(1);
  if (chunks.length === 0) {
    const text = officeXmlToText(xml).slice(0, 12_000);
    return text ? [{ page: 1, text }] : [];
  }
  return chunks.flatMap((chunk, index) => {
    const text = officeXmlToText(`<draw:page ${chunk}`).slice(0, 12_000);
    return text ? [{ page: index + 1, text }] : [];
  });
}

function extractOpenDocument(bytes: Uint8Array, slides: boolean) {
  if (slides) {
    const pages = extractOdpPages(bytes);
    return {
      text: pages
        .map((page) => `## Snímek ${page.page}\n${page.text}`)
        .join("\n\n")
        .slice(0, MAX_SOURCE_TEXT_CHARS),
      pageCount: Math.max(pages.length, 1),
    };
  }

  const xml = openDocumentXml(bytes);
  return {
    text: officeXmlToText(xml).slice(0, MAX_SOURCE_TEXT_CHARS),
    pageCount: 1,
  };
}

function extractEpubPages(bytes: Uint8Array): StudyPage[] {
  const files = unzipOffice(bytes);
  const chapters = Object.keys(files)
    .filter((name) => /\.(xhtml|html|htm)$/i.test(name))
    .sort((left, right) => left.localeCompare(right, "en"));

  return chapters.flatMap((name, index) => {
    const text = htmlToText(strFromU8(files[name])).slice(0, 12_000);
    return text ? [{ page: index + 1, text }] : [];
  });
}

function extractEpub(bytes: Uint8Array) {
  const pages = extractEpubPages(bytes);
  return {
    text: pages
      .map((page) => page.text)
      .join("\n\n")
      .slice(0, MAX_SOURCE_TEXT_CHARS),
    pageCount: Math.max(pages.length, 1),
  };
}

export async function extractStudyText(bytes: Uint8Array, kind: StudyFileKind) {
  if (kind === "pdf") {
    return extractPdfText(bytes);
  }

  if (kind === "image") {
    return { text: "", pageCount: 1 };
  }

  if (kind === "docx") {
    return extractDocx(bytes);
  }

  if (kind === "pptx") {
    return extractPptx(bytes);
  }

  if (kind === "rtf") {
    return extractRtf(bytes);
  }

  if (kind === "odt") {
    return extractOpenDocument(bytes, false);
  }

  if (kind === "odp") {
    return extractOpenDocument(bytes, true);
  }

  if (kind === "epub") {
    return extractEpub(bytes);
  }

  if (kind === "pages" || kind === "keynote") {
    return extractIWorkText(bytes);
  }

  const raw = decodeUtf8(bytes);
  const text =
    kind === "html"
      ? htmlToText(raw).slice(0, MAX_SOURCE_TEXT_CHARS)
      : cleanExtractedText(raw).slice(0, MAX_SOURCE_TEXT_CHARS);

  return { text, pageCount: 1 };
}

export type StudyPage = {
  page: number;
  text: string;
};

export async function extractStudyPages(
  bytes: Uint8Array,
  kind: StudyFileKind,
): Promise<StudyPage[]> {
  if (kind === "pdf") {
    const pages = await extractPdfPages(bytes);
    return pages.filter((page) => page.text.length > 0);
  }

  if (kind === "pptx") {
    return extractPptxPages(bytes);
  }

  if (kind === "odp") {
    return extractOdpPages(bytes);
  }

  if (kind === "epub") {
    return extractEpubPages(bytes);
  }

  const { text } = await extractStudyText(bytes, kind);
  return text ? [{ page: 1, text }] : [];
}
