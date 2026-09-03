import { cookies } from "next/headers";

import {
  getLlmProviders,
  isLlmProviderId,
  type LlmPreference,
  type LlmProviderId,
} from "@/lib/ai/providers";

export const LLM_PREFERENCE_COOKIE = "examkit_llm";

const PROVIDER_LABELS: Record<LlmProviderId, string> = {
  gemini: "Gemini",
  cerebras: "Cerebras",
  groq: "Groq",
  openai: "OpenAI",
  mistral: "Mistral",
  deepseek: "DeepSeek",
  openrouter: "OpenRouter",
};

const MODEL_LABELS: Record<string, { label: string; hint: string }> = {
  "gemini-flash-lite-latest": {
    label: "Flash Lite",
    hint: "Největší free kvóta, rychlé.",
  },
  "gemini-3.1-flash-lite": {
    label: "Flash Lite 3.1",
    hint: "Záloha, když latest není.",
  },
  "gemini-2.5-flash": {
    label: "Flash 2.5",
    hint: "Silnější, žere víc kvóty.",
  },
  "qwen/qwen3.8-27b": {
    label: "Qwen 3.8",
    hint: "Výchozí na Groq. Z Česka občas 403.",
  },
  "qwen/qwen3.6-27b": {
    label: "Qwen 3.6",
    hint: "Záloha na Groq.",
  },
  "qwen/qwen3-32b:free": {
    label: "Qwen 3 32B",
    hint: "Free na OpenRouter.",
  },
  "google/gemini-2.0-flash-exp:free": {
    label: "Gemini Flash",
    hint: "Free experiment na OpenRouter.",
  },
  "openai/gpt-oss-20b:free": {
    label: "GPT-OSS 20B",
    hint: "Free na OpenRouter, pomalejší JSON.",
  },
  "gpt-oss-120b": {
    label: "GPT-OSS 120B",
    hint: "Cerebras, rychlé. Groq z Česka často nejde.",
  },
  "gemma-4-31b": {
    label: "Gemma 4 31B",
    hint: "Záloha na Cerebras.",
  },
  "gpt-4.1-mini": {
    label: "GPT-4.1 Mini",
    hint: "Levný OpenAI model.",
  },
  "gpt-4o-mini": {
    label: "GPT-4o Mini",
    hint: "Záloha na OpenAI.",
  },
  "mistral-small-latest": {
    label: "Mistral Small",
    hint: "Rychlý Mistral.",
  },
  "deepseek-chat": {
    label: "DeepSeek Chat",
    hint: "Levný DeepSeek.",
  },
};

export type LlmChoice = {
  id: string;
  providerId: LlmProviderId;
  providerLabel: string;
  model: string;
  label: string;
  hint: string;
};

export function llmChoiceId(provider: LlmProviderId, model: string) {
  return `${provider}:${model}`;
}

export function parseLlmPreference(value: string | undefined | null): LlmPreference | null {
  if (!value) {
    return null;
  }

  const split = value.indexOf(":");
  if (split <= 0) {
    return null;
  }

  const provider = value.slice(0, split);
  const model = value.slice(split + 1).trim();
  if (!isLlmProviderId(provider) || !model) {
    return null;
  }

  return { provider, model };
}

export function listLlmChoices(): LlmChoice[] {
  return getLlmProviders().flatMap((provider) =>
    provider.models.map((model) => {
      const named = MODEL_LABELS[model];
      return {
        id: llmChoiceId(provider.id, model),
        providerId: provider.id,
        providerLabel: PROVIDER_LABELS[provider.id],
        model,
        label: named?.label ?? model,
        hint: named?.hint ?? model,
      };
    }),
  );
}

export async function getLlmPreference(): Promise<LlmPreference | null> {
  const cookieStore = await cookies();
  const parsed = parseLlmPreference(
    cookieStore.get(LLM_PREFERENCE_COOKIE)?.value,
  );
  if (!parsed) {
    return null;
  }

  const allowed = listLlmChoices().some(
    (choice) =>
      choice.providerId === parsed.provider && choice.model === parsed.model,
  );
  return allowed ? parsed : null;
}

export async function setLlmPreference(preference: LlmPreference) {
  const cookieStore = await cookies();
  cookieStore.set(LLM_PREFERENCE_COOKIE, llmChoiceId(preference.provider, preference.model), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
  });
}
