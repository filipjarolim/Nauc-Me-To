import { normalizeMath } from "@/lib/math-markdown";

function fenceBlocks(markdown: string, language: "mermaid" | "svg") {
  const pattern = new RegExp("```" + language + "\\s*([\\s\\S]*?)```", "gi");
  return [...markdown.matchAll(pattern)]
    .map((match) => match[1]?.trim() ?? "")
    .filter(Boolean);
}

function linesOf(markdown: string) {
  return markdown
    .replaceAll("\\n", "\n")
    .split("\n")
    .map((line) => line.replace(/^[-*]\s*/, "").trim())
    .filter(Boolean);
}

function lineMatching(markdown: string, pattern: RegExp) {
  return linesOf(markdown).find((line) => pattern.test(line)) ?? null;
}

function isResumeLike(text: string) {
  const value = text.toLowerCase();
  const resume =
    /pracovní zkušenost|gymnáz|životopis|brigád|maturita jaro/.test(value);
  const visual =
    /funkce|trojúhel|trojuhel|sinov|parabola|kvadratick|kružnic|derivac|integrál|vektor|matice/.test(
      value,
    );
  return resume && !visual;
}

export type StudyVisual =
  | { type: "linear"; note: string }
  | { type: "quadratic"; note: string }
  | { type: "inverse"; note: string }
  | { type: "rational"; note: string }
  | { type: "circle"; note: string }
  | {
      type: "triangle";
      notes: {
        angles: string | null;
        sine: string | null;
        cosine: string | null;
        area: string | null;
        circum: string | null;
      };
    }
  | { type: "mermaid"; code: string }
  | { type: "svg"; markup: string };

export function extractStudyVisuals(markdown: string): StudyVisual[] {
  const normalized = normalizeMath(markdown);
  const visuals: StudyVisual[] = [];

  for (const code of fenceBlocks(normalized, "mermaid")) {
    visuals.push({ type: "mermaid", code });
  }

  for (const markup of fenceBlocks(normalized, "svg")) {
    visuals.push({ type: "svg", markup });
  }

  if (isResumeLike(normalized)) {
    return visuals;
  }

  const text = normalized.toLowerCase();

  if (/y\s*=\s*ax\s*\+\s*b|lineární funkce|linearni funkce/.test(text)) {
    visuals.push({
      type: "linear",
      note:
        lineMatching(normalized, /monoton|rostouc|klesaj/i) ??
        "y = ax + b. Tahej a, b.",
    });
  }

  if (/ax\^2|kvadratick/.test(text)) {
    visuals.push({
      type: "quadratic",
      note:
        lineMatching(normalized, /vrchol|vertex/i) ??
        "y = ax² + bx + c. Tahej koeficienty.",
    });
  }

  if (/y\s*=\s*\\frac\{k\}|nepřímá úměr|neprima umer/.test(text)) {
    visuals.push({
      type: "inverse",
      note:
        lineMatching(normalized, /nepřímá úměr|neprima umer|y\s*=\s*\\frac\{k\}/) ??
        "y = k / x.",
    });
  }

  if (/\\frac\{ax\+b\}\{cx\+d\}|lineární lomen|linearni lomen/.test(text)) {
    visuals.push({
      type: "rational",
      note:
        lineMatching(normalized, /asymptot|středem|stredem/i) ??
        "y = (ax + b) / (cx + d).",
    });
  }

  if (/trojúhel|trojuhel|sinov|kosín|kosin|heron/.test(text)) {
    visuals.push({
      type: "triangle",
      notes: {
        angles: lineMatching(normalized, /180|vnitřních úhl/i),
        sine: lineMatching(normalized, /sinov/i),
        cosine: lineMatching(normalized, /kosín|kosin/i),
        area: lineMatching(normalized, /obsah|heron/i),
        circum: lineMatching(normalized, /opsan|vepsan/i),
      },
    });
  }

  if (/kružnice a kruh|kruznice a kruh|2\\pi r|\\pi r\^2|\\pi r\^{2}/.test(text)) {
    visuals.push({
      type: "circle",
      note:
        lineMatching(normalized, /2\\pi r|\\pi r\^2|\\pi r\^{2}/i) ??
        "o = 2πr, S = πr².",
    });
  }

  return visuals;
}

export function visualAnchorId(visual: StudyVisual, index: number) {
  return `viz-${visual.type}-${index}`;
}

export function visualSearchText(visual: StudyVisual) {
  if (visual.type === "triangle") {
    return [
      visual.notes.angles,
      visual.notes.sine,
      visual.notes.cosine,
      visual.notes.area,
      visual.notes.circum,
    ]
      .filter(Boolean)
      .join(" ");
  }

  if (visual.type === "mermaid") {
    return visual.code;
  }

  if (visual.type === "svg") {
    return "";
  }

  return visual.note;
}
