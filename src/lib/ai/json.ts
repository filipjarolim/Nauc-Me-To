import {
  ExamKitSchema,
  FlashcardsOnlySchema,
  type GeneratedExamKit,
  type GeneratedFlashcards,
} from "@/lib/ai/schema";
import { headingId } from "@/lib/math-markdown";

const VALID_JSON_ESCAPES = new Set(['"', "\\", "/", "b", "f", "n", "r", "t"]);

function stripThink(raw: string) {
  return raw.replace(/<think>[\s\S]*?(<\/think>|$)/gi, "").trim();
}

function extractJsonObject(raw: string) {
  const trimmed = stripThink(raw.trim());
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = (fenced?.[1] ?? trimmed).trim();
  const marker = body.search(/"(cheatSheet|questions|flashcards)"\s*:/);
  const start =
    marker === -1 ? body.indexOf("{") : body.lastIndexOf("{", marker);
  if (start === -1) {
    return null;
  }

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < body.length; i += 1) {
    const ch = body[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return body.slice(start, i + 1);
      }
    }
  }

  return closeTruncatedJson(body.slice(start));
}

function closeTruncatedJson(raw: string) {
  let inString = false;
  let escaped = false;
  const stack: string[] = [];

  for (const ch of raw) {
    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") {
      stack.push("}");
    } else if (ch === "[") {
      stack.push("]");
    } else if (ch === "}" || ch === "]") {
      stack.pop();
    }
  }

  let result = raw.trimEnd().replace(/,+$/, "");
  if (inString) {
    result += '"';
  }
  while (stack.length > 0) {
    result += stack.pop();
  }
  return result;
}

function sanitizeJsonStrings(raw: string) {
  let out = "";
  let inString = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];

    if (!inString) {
      out += ch;
      if (ch === '"') {
        inString = true;
      }
      continue;
    }

    if (ch === "\\") {
      const next = raw[i + 1];
      if (next === undefined) {
        out += "\\\\";
        continue;
      }
      if (next === "u") {
        const hex = raw.slice(i + 2, i + 6);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          out += raw.slice(i, i + 6);
          i += 5;
        } else {
          out += "\\\\u";
          i += 1;
        }
        continue;
      }
      if (VALID_JSON_ESCAPES.has(next)) {
        out += `\\${next}`;
        i += 1;
        continue;
      }
      out += `\\\\${next}`;
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = false;
      out += ch;
      continue;
    }

    if (ch === "\n" || ch === "\r") {
      out += "\\n";
      if (ch === "\r" && raw[i + 1] === "\n") {
        i += 1;
      }
      continue;
    }

    if (ch === "\t") {
      out += "\\t";
      continue;
    }

    const code = ch.charCodeAt(0);
    if (code < 32) {
      out += `\\u${code.toString(16).padStart(4, "0")}`;
      continue;
    }

    out += ch;
  }

  return out;
}

function restoreLatexControls(value: string) {
  return value.replace(/[\b\f](?=[a-zA-Z])/g, (ch) =>
    ch === "\b" ? "\\b" : "\\f",
  );
}

function asFiniteNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function normalizeExamKit(value: unknown) {
  if (!value || typeof value !== "object") {
    return value;
  }

  const record = value as Record<string, unknown>;
  const questions = Array.isArray(record.questions)
    ? record.questions
    : record.quiz_data;
  if (!Array.isArray(questions)) {
    return value;
  }

  const cheatSheet = restoreLatexControls(
    String(record.cheatSheet ?? record.cheat_sheet ?? "").trim(),
  );

  const normalized = questions.flatMap((item, index) => {
    if (!item || typeof item !== "object") {
      return [];
    }

    const question = item as Record<string, unknown>;
    const options = Array.isArray(question.options)
      ? question.options
          .map((option) => restoreLatexControls(String(option).trim()))
          .filter(Boolean)
      : [];
    if (options.length < 4) {
      return [];
    }

    const correctIndex = asFiniteNumber(
      question.correctIndex ?? question.correct_index,
    );
    if (
      correctIndex === null ||
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex > 3
    ) {
      return [];
    }

    const prompt = restoreLatexControls(String(question.question ?? "").trim());
    const explanation = restoreLatexControls(
      String(question.explanation ?? "").trim(),
    );
    if (prompt.length < 8 || explanation.length < 8) {
      return [];
    }

    const quote = question.sourceQuote ?? question.source_quote;
    const topicRaw = question.topic ?? question.topicSlug ?? question.topic_slug;
    const topicSlug =
      typeof topicRaw === "string" && topicRaw.trim()
        ? headingId(topicRaw.trim())
        : undefined;
    return [
      {
        id: index + 1,
        question: prompt,
        options: options.slice(0, 4),
        correctIndex,
        explanation,
        sourceQuote:
          typeof quote === "string" ? quote.trim().slice(0, 220) : undefined,
        topicSlug: topicSlug || undefined,
      },
    ];
  });

  return {
    cheatSheet,
    questions: normalized.slice(0, 15),
    flashcards: normalizeFlashcards(record.flashcards),
  };
}

function normalizeFlashcards(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item, index) => {
    if (!item || typeof item !== "object") {
      return [];
    }
    const card = item as Record<string, unknown>;
    const front = restoreLatexControls(String(card.front ?? "").trim());
    const back = restoreLatexControls(String(card.back ?? "").trim());
    if (front.length < 2 || back.length < 2) {
      return [];
    }
    const quote = card.sourceQuote ?? card.source_quote;
    return [
      {
        id: index + 1,
        front,
        back,
        sourceQuote:
          typeof quote === "string" ? quote.trim().slice(0, 220) : undefined,
      },
    ];
  }).slice(0, 16);
}

function parseObject(raw: string) {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export function tryParseExamKit(raw: string): GeneratedExamKit | null {
  const object = extractJsonObject(raw);
  if (!object) {
    return null;
  }

  const candidates = [
    object,
    object.replace(/,\s*([}\]])/g, "$1"),
    sanitizeJsonStrings(object),
    sanitizeJsonStrings(object.replace(/,\s*([}\]])/g, "$1")),
    closeTruncatedJson(sanitizeJsonStrings(object)),
  ];

  for (const candidate of candidates) {
    const parsed = parseObject(candidate);
    if (parsed === null) {
      continue;
    }

    const result = ExamKitSchema.safeParse(normalizeExamKit(parsed));
    if (result.success) {
      return result.data;
    }
  }

  return null;
}

export function tryParseFlashcards(raw: string): GeneratedFlashcards | null {
  const object = extractJsonObject(raw);
  if (!object) {
    return null;
  }

  const candidates = [
    object,
    object.replace(/,\s*([}\]])/g, "$1"),
    sanitizeJsonStrings(object),
    sanitizeJsonStrings(object.replace(/,\s*([}\]])/g, "$1")),
    closeTruncatedJson(sanitizeJsonStrings(object)),
  ];

  for (const candidate of candidates) {
    const parsed = parseObject(candidate);
    if (parsed === null) {
      continue;
    }

    const record =
      parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : null;
    const result = FlashcardsOnlySchema.safeParse({
      flashcards: normalizeFlashcards(record?.flashcards ?? parsed),
    });
    if (result.success) {
      return result.data;
    }
  }

  return null;
}
