import { getLlmPreference } from "@/lib/ai/preferences";
import { tryParseExamKit, tryParseFlashcards } from "@/lib/ai/json";
import {
  assertLlmReady,
  createChatCompletion,
  getFailedGeneration,
  getLlmProviders,
  isEmptyContentError,
  isJsonModeError,
  isMissingModelError,
  isNetworkDeniedError,
  isRateLimitError,
  NetworkBlockedError,
  RateLimitError,
  getRetryAfterSeconds,
  toUserFacingLlmError,
  type ChatMessage,
  type LlmProvider,
  type LlmProviderId,
} from "@/lib/ai/providers";
import { takeSourceBudget } from "@/lib/ai/extract-pdf";
import { GENERATE_SOURCE_CHARS } from "@/lib/documents/constants";
import type { GeneratedExamKit, GeneratedFlashcards } from "@/lib/ai/schema";

const SYSTEM_PROMPT = `Jsi zkoušející. Z materiálu slož přípravu na test. Vrať jen jeden JSON objekt, nic jiného.

Vzorce v JSON stringách s dvojitými backslashi: \\frac{a}{b}. Inline $...$, display $$...$.
Schéma (krátký mermaid/svg) jen když téma bez něj nejde pochopit.
Každá otázka musí mít topic = přesný název jedné ## sekce z cheatSheet.
sourceQuote je 6–14 slov doslova z MATERIÁLU, podle kterých v něm otázku najdeš. Nevymýšlej citaci.
Flashcards: krátký líc (pojem/otázka) a rub (definice/odpověď).`;

function buildUserPrompt(sourceText: string) {
  return `JSON:
- cheatSheet: markdown s ## tématy, definice a vzorce jako $...$ / $$...$$. Stručně, ať z toho jde učit.
- questions: přesně 10 položek {id, question, options[4], correctIndex, explanation, sourceQuote, topic}. topic = přesný ## nadpis z cheatSheet. explanation 1–2 věty.
- flashcards: 10–14 položek {id, front, back, sourceQuote?}. front = pojem nebo krátká otázka, back = stručná odpověď.

Piš česky, pokud je materiál česky. Nevymýšlej fakta mimo text.

MATERIÁL:
${sourceText}`;
}

const REPAIR_PROMPT =
  "Oprav na platný JSON objekt s cheatSheet, questions (10) a flashcards (8–16). Každá otázka má topic. Žádný markdown plot. LaTeX s \\\\frac. Nic jiného.";

const FLASHCARDS_SYSTEM = `Jsi zkoušející. Z materiálu slož flashcards. Vrať jen jeden JSON objekt { "flashcards": [...] }, nic jiného.
Každá karta: {id, front, back, sourceQuote?}. front = pojem/otázka, back = stručná odpověď.
sourceQuote je 6–14 slov doslova z MATERIÁLU, nebo vynech.`;

function buildFlashcardsPrompt(sourceText: string) {
  return `JSON:
- flashcards: 10–14 položek {id, front, back, sourceQuote?}

Piš česky, pokud je materiál česky. Nevymýšlej fakta mimo text.

MATERIÁL:
${sourceText}`;
}

async function completeKit({
  provider,
  model,
  messages,
  temperature,
  jsonMode,
}: {
  provider: LlmProvider;
  model: string;
  messages: ChatMessage[];
  temperature: number;
  jsonMode: boolean;
}): Promise<{ kit: GeneratedExamKit | null; draft: string | null }> {
  try {
    const content = await createChatCompletion({
      provider,
      model,
      messages,
      temperature,
      jsonMode,
    });
    return { kit: tryParseExamKit(content), draft: content };
  } catch (error) {
    const failed = getFailedGeneration(error);
    if (failed) {
      const parsed = tryParseExamKit(failed);
      if (parsed) {
        return { kit: parsed, draft: failed };
      }
      return { kit: null, draft: failed };
    }

    throw error;
  }
}

function shouldAdvanceProvider(error: unknown) {
  return isNetworkDeniedError(error) || isRateLimitError(error);
}

export type GeneratedExamKitResult = {
  kit: GeneratedExamKit;
  provider: LlmProviderId;
  model: string;
};

export async function generateExamKitFromText(
  sourceText: string,
): Promise<GeneratedExamKitResult> {
  assertLlmReady();

  const source = takeSourceBudget(sourceText, GENERATE_SOURCE_CHARS);
  const providers = getLlmProviders(await getLlmPreference());
  let lastMissingModel: string | null = null;
  let lastError: unknown = null;
  let lastRateLimit: unknown = null;

  for (const provider of providers) {
    for (const model of provider.models) {
      const messages: ChatMessage[] = [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: buildUserPrompt(source) },
      ];

      let draft: string | null = null;

      try {
        const first = await completeKit({
          provider,
          model,
          messages,
          temperature: 0.2,
          jsonMode: true,
        });
        if (first.kit) {
          return { kit: first.kit, provider: provider.id, model };
        }
        draft = first.draft;
      } catch (error) {
        lastError = error;

        if (isNetworkDeniedError(error)) {
          break;
        }

        if (isRateLimitError(error)) {
          lastRateLimit = error;
          break;
        }

        if (isMissingModelError(error)) {
          lastMissingModel = model;
          continue;
        }

        if (!isJsonModeError(error) && !isEmptyContentError(error)) {
          continue;
        }
      }

      if (!draft) {
        try {
          const loose = await completeKit({
            provider,
            model,
            messages,
            temperature: 0.1,
            jsonMode: false,
          });
          if (loose.kit) {
            return { kit: loose.kit, provider: provider.id, model };
          }
          draft = loose.draft;
        } catch (error) {
          lastError = error;

          if (isNetworkDeniedError(error)) {
            break;
          }

          if (isRateLimitError(error)) {
            lastRateLimit = error;
            break;
          }

          if (isMissingModelError(error)) {
            lastMissingModel = model;
          }

          continue;
        }
      }

      if (!draft) {
        continue;
      }

      try {
        const repaired = await completeKit({
          provider,
          model,
          messages: [
            { role: "system", content: REPAIR_PROMPT },
            { role: "user", content: draft.slice(0, 12_000) },
          ],
          temperature: 0,
          jsonMode: false,
        });
        if (repaired.kit) {
          return { kit: repaired.kit, provider: provider.id, model };
        }

        lastError = new Error("Model nevrátil čistý JSON. Zkus znovu.");
      } catch (error) {
        lastError = error;

        if (shouldAdvanceProvider(error)) {
          if (isRateLimitError(error)) {
            lastRateLimit = error;
          }
          break;
        }

        if (isMissingModelError(error)) {
          lastMissingModel = model;
        }
      }
    }
  }

  if (lastError && isNetworkDeniedError(lastError)) {
    throw new NetworkBlockedError();
  }

  if (isRateLimitError(lastError)) {
    throw new RateLimitError(getRetryAfterSeconds(lastError));
  }

  if (lastError) {
    throw new Error(
      lastMissingModel
        ? `Model ${lastMissingModel} není dostupný.`
        : toUserFacingLlmError(lastError),
    );
  }

  if (lastRateLimit) {
    throw new RateLimitError(getRetryAfterSeconds(lastRateLimit));
  }

  throw new Error(
    lastMissingModel
      ? `Model ${lastMissingModel} není dostupný.`
      : "Generování selhalo.",
  );
}

async function completeFlashcards({
  provider,
  model,
  messages,
  temperature,
  jsonMode,
}: {
  provider: LlmProvider;
  model: string;
  messages: ChatMessage[];
  temperature: number;
  jsonMode: boolean;
}): Promise<{ cards: GeneratedFlashcards | null; draft: string | null }> {
  try {
    const content = await createChatCompletion({
      provider,
      model,
      messages,
      temperature,
      jsonMode,
    });
    return { cards: tryParseFlashcards(content), draft: content };
  } catch (error) {
    const failed = getFailedGeneration(error);
    if (failed) {
      const parsed = tryParseFlashcards(failed);
      if (parsed) {
        return { cards: parsed, draft: failed };
      }
      return { cards: null, draft: failed };
    }

    throw error;
  }
}

export type GeneratedFlashcardsResult = {
  flashcards: GeneratedFlashcards["flashcards"];
  provider: LlmProviderId;
  model: string;
};

export async function generateFlashcardsFromText(
  sourceText: string,
): Promise<GeneratedFlashcardsResult> {
  assertLlmReady();

  const source = takeSourceBudget(sourceText, GENERATE_SOURCE_CHARS);
  const providers = getLlmProviders(await getLlmPreference());
  let lastMissingModel: string | null = null;
  let lastError: unknown = null;
  let lastRateLimit: unknown = null;

  for (const provider of providers) {
    for (const model of provider.models) {
      const messages: ChatMessage[] = [
        { role: "system", content: FLASHCARDS_SYSTEM },
        { role: "user", content: buildFlashcardsPrompt(source) },
      ];

      let draft: string | null = null;

      try {
        const first = await completeFlashcards({
          provider,
          model,
          messages,
          temperature: 0.2,
          jsonMode: true,
        });
        if (first.cards) {
          return {
            flashcards: first.cards.flashcards,
            provider: provider.id,
            model,
          };
        }
        draft = first.draft;
      } catch (error) {
        lastError = error;

        if (isNetworkDeniedError(error)) {
          break;
        }

        if (isRateLimitError(error)) {
          lastRateLimit = error;
          break;
        }

        if (isMissingModelError(error)) {
          lastMissingModel = model;
          continue;
        }

        if (!isJsonModeError(error) && !isEmptyContentError(error)) {
          continue;
        }
      }

      if (!draft) {
        try {
          const loose = await completeFlashcards({
            provider,
            model,
            messages,
            temperature: 0.1,
            jsonMode: false,
          });
          if (loose.cards) {
            return {
              flashcards: loose.cards.flashcards,
              provider: provider.id,
              model,
            };
          }
          draft = loose.draft;
        } catch (error) {
          lastError = error;

          if (isNetworkDeniedError(error)) {
            break;
          }

          if (isRateLimitError(error)) {
            lastRateLimit = error;
            break;
          }

          if (isMissingModelError(error)) {
            lastMissingModel = model;
          }

          continue;
        }
      }

      if (!draft) {
        continue;
      }

      try {
        const repaired = await completeFlashcards({
          provider,
          model,
          messages: [
            {
              role: "system",
              content:
                'Oprav na platný JSON { "flashcards": [...] } s 8–16 kartami. Nic jiného.',
            },
            { role: "user", content: draft.slice(0, 12_000) },
          ],
          temperature: 0,
          jsonMode: false,
        });
        if (repaired.cards) {
          return {
            flashcards: repaired.cards.flashcards,
            provider: provider.id,
            model,
          };
        }

        lastError = new Error("Model nevrátil čistý JSON. Zkus znovu.");
      } catch (error) {
        lastError = error;

        if (shouldAdvanceProvider(error)) {
          if (isRateLimitError(error)) {
            lastRateLimit = error;
          }
          break;
        }

        if (isMissingModelError(error)) {
          lastMissingModel = model;
        }
      }
    }
  }

  if (lastError && isNetworkDeniedError(lastError)) {
    throw new NetworkBlockedError();
  }

  if (isRateLimitError(lastError)) {
    throw new RateLimitError(getRetryAfterSeconds(lastError));
  }

  if (lastError) {
    throw new Error(
      lastMissingModel
        ? `Model ${lastMissingModel} není dostupný.`
        : toUserFacingLlmError(lastError),
    );
  }

  if (lastRateLimit) {
    throw new RateLimitError(getRetryAfterSeconds(lastRateLimit));
  }

  throw new Error(
    lastMissingModel
      ? `Model ${lastMissingModel} není dostupný.`
      : "Generování kartiček selhalo.",
  );
}
