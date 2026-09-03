import { normalizeMath } from "@/lib/math-markdown";
import { contentWords, plainMath } from "@/lib/source-locate";

export function stripMarkdown(value: string) {
  return value
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]+`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** LaTeX + markdown → plain text for search and cross-pane linking. */
export function studyPlainText(value: string) {
  const normalized = normalizeMath(value);
  const stripped = stripMarkdown(normalized);
  return plainMath(stripped).replace(/\n+/g, " ").trim();
}

export function studySearchWords(value: string) {
  return contentWords(studyPlainText(value));
}

export function studySearchLines(...parts: Array<string | null | undefined>) {
  return parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part && part.length >= 2))
    .map((part) => studyPlainText(part))
    .filter(Boolean);
}
