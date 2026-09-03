import { EXAM_KIT_JSON_SCHEMA } from "@/lib/ai/schema";

export type ChatRole = "system" | "user" | "assistant";

export type ChatMessage = {
  role: ChatRole;
  content: string;
};

export const LLM_PROVIDER_IDS = [
  "gemini",
  "cerebras",
  "groq",
  "openai",
  "mistral",
  "deepseek",
  "openrouter",
] as const;

export type LlmProviderId = (typeof LLM_PROVIDER_IDS)[number];

export function isLlmProviderId(value: string): value is LlmProviderId {
  return (LLM_PROVIDER_IDS as readonly string[]).includes(value);
}

export type LlmProvider = {
  id: LlmProviderId;
  baseUrl: string;
  apiKey: string;
  models: string[];
  headers: Record<string, string>;
};

const MAX_OUTPUT_TOKENS = 8192;

const GROQ_JSON_SCHEMA_MODELS = new Set([
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
  "openai/gpt-oss-120b",
]);

export class NetworkBlockedError extends Error {
  constructor() {
    super("Groq tuhle síť blokuje. Často to dělá VPN — vypni ji a zkus znovu.");
    this.name = "NetworkBlockedError";
  }
}

export class RateLimitError extends Error {
  constructor(readonly retryAfter: number) {
    super(`Model je chvíli plný. Zkus za ${retryAfter} s.`);
    this.name = "RateLimitError";
  }
}

export class LlmRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly providerId: LlmProviderId,
    readonly payload?: unknown,
  ) {
    super(message);
    this.name = "LlmRequestError";
  }
}

const DEPRECATED_MODELS: Record<string, string> = {
  "llama-3.3-70b-versatile": "qwen/qwen3.8-27b",
  "llama-3.1-8b-instant": "qwen/qwen3.6-27b",
};

const GROQ_FALLBACKS = ["qwen/qwen3.8-27b", "qwen/qwen3.6-27b"] as const;

const GEMINI_FALLBACKS = [
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
] as const;

const OPENROUTER_FALLBACKS = [
  "qwen/qwen3-32b:free",
  "google/gemini-2.0-flash-exp:free",
  "openai/gpt-oss-20b:free",
] as const;

const CEREBRAS_FALLBACKS = ["gpt-oss-120b", "gemma-4-31b"] as const;

const OPENAI_FALLBACKS = ["gpt-4.1-mini", "gpt-4o-mini"] as const;

const MISTRAL_FALLBACKS = ["mistral-small-latest"] as const;

const DEEPSEEK_FALLBACKS = ["deepseek-chat"] as const;

function resolveModel(requested: string | undefined, fallback: string) {
  const value = requested?.trim() || fallback;
  return DEPRECATED_MODELS[value] ?? value;
}

function resolveGroqModel(requested: string | undefined) {
  const value = resolveModel(requested, "qwen/qwen3.8-27b");
  return value === "openai/gpt-oss-120b" ? "qwen/qwen3.8-27b" : value;
}

function uniqueModels(primary: string, fallbacks: readonly string[]) {
  return [...new Set([primary, ...fallbacks])];
}

export type LlmPreference = {
  provider: LlmProviderId;
  model: string;
};

export function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function isGroqConfigured() {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

export function isOpenRouterConfigured() {
  return Boolean(process.env.OPENROUTER_API_KEY?.trim());
}

export function isCerebrasConfigured() {
  return Boolean(process.env.CEREBRAS_API_KEY?.trim());
}

export function isOpenAiConfigured() {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export function isMistralConfigured() {
  return Boolean(process.env.MISTRAL_API_KEY?.trim());
}

export function isDeepSeekConfigured() {
  return Boolean(process.env.DEEPSEEK_API_KEY?.trim());
}

export function isLlmConfigured() {
  return (
    isGeminiConfigured() ||
    isCerebrasConfigured() ||
    isGroqConfigured() ||
    isOpenAiConfigured() ||
    isMistralConfigured() ||
    isDeepSeekConfigured() ||
    isOpenRouterConfigured()
  );
}

export function getLlmProviders(preference?: LlmPreference | null): LlmProvider[] {
  const providers: LlmProvider[] = [];
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const cerebrasKey = process.env.CEREBRAS_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  const mistralKey = process.env.MISTRAL_API_KEY?.trim();
  const deepSeekKey = process.env.DEEPSEEK_API_KEY?.trim();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();

  if (geminiKey) {
    providers.push({
      id: "gemini",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      apiKey: geminiKey,
      models: uniqueModels(
        resolveModel(process.env.GEMINI_MODEL, "gemini-flash-lite-latest"),
        GEMINI_FALLBACKS,
      ),
      headers: {},
    });
  }

  if (cerebrasKey) {
    providers.push({
      id: "cerebras",
      baseUrl: "https://api.cerebras.ai/v1",
      apiKey: cerebrasKey,
      models: uniqueModels(
        resolveModel(process.env.CEREBRAS_MODEL, "gpt-oss-120b"),
        CEREBRAS_FALLBACKS,
      ),
      headers: {},
    });
  }

  if (groqKey) {
    providers.push({
      id: "groq",
      baseUrl: "https://api.groq.com/openai/v1",
      apiKey: groqKey,
      models: uniqueModels(
        resolveGroqModel(process.env.GROQ_MODEL),
        GROQ_FALLBACKS,
      ),
      headers: {},
    });
  }

  if (openAiKey) {
    providers.push({
      id: "openai",
      baseUrl: "https://api.openai.com/v1",
      apiKey: openAiKey,
      models: uniqueModels(
        resolveModel(process.env.OPENAI_MODEL, "gpt-4.1-mini"),
        OPENAI_FALLBACKS,
      ),
      headers: {},
    });
  }

  if (mistralKey) {
    providers.push({
      id: "mistral",
      baseUrl: "https://api.mistral.ai/v1",
      apiKey: mistralKey,
      models: uniqueModels(
        resolveModel(process.env.MISTRAL_MODEL, "mistral-small-latest"),
        MISTRAL_FALLBACKS,
      ),
      headers: {},
    });
  }

  if (deepSeekKey) {
    providers.push({
      id: "deepseek",
      baseUrl: "https://api.deepseek.com",
      apiKey: deepSeekKey,
      models: uniqueModels(
        resolveModel(process.env.DEEPSEEK_MODEL, "deepseek-chat"),
        DEEPSEEK_FALLBACKS,
      ),
      headers: {},
    });
  }

  if (openRouterKey) {
    providers.push({
      id: "openrouter",
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: openRouterKey,
      models: uniqueModels(
        resolveModel(process.env.OPENROUTER_MODEL, "qwen/qwen3-32b:free"),
        OPENROUTER_FALLBACKS,
      ),
      headers: {
        "HTTP-Referer":
          process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000",
        "X-Title": "NaučMěTo",
      },
    });
  }

  return applyLlmPreference(providers, preference);
}

function applyLlmPreference(
  providers: LlmProvider[],
  preference?: LlmPreference | null,
) {
  if (!preference) {
    return providers;
  }

  const preferred = providers.find((provider) => provider.id === preference.provider);
  if (!preferred) {
    return providers;
  }

  const rest = providers.filter((provider) => provider.id !== preference.provider);
  const models = preferred.models.includes(preference.model)
    ? uniqueModels(preference.model, preferred.models)
    : preferred.models;

  return [{ ...preferred, models }, ...rest];
}

export function assertLlmReady() {
  if (!isLlmConfigured()) {
    throw new Error(
      "Chybí API klíč. Doplň GEMINI_API_KEY, CEREBRAS_API_KEY nebo GROQ_API_KEY. Groq z Česka často vrací 403.",
    );
  }
}

export function isMissingModelError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /model_not_found|does not exist|not found|no endpoints found|no longer available/i.test(
    message,
  );
}

export function isNetworkDeniedError(error: unknown) {
  if (error instanceof NetworkBlockedError) {
    return true;
  }

  if (
    error instanceof LlmRequestError &&
    error.status === 403 &&
    error.providerId === "groq"
  ) {
    return true;
  }

  const message = error instanceof Error ? error.message : String(error);
  return /access denied|network settings|síť blokuje/i.test(message);
}

export function isRateLimitError(error: unknown) {
  if (error instanceof RateLimitError) {
    return true;
  }

  if (error instanceof LlmRequestError && error.status === 429) {
    return true;
  }

  const message = error instanceof Error ? error.message : String(error);
  return /rate limit|tokens per minute|TPM|resource.?exhausted|quota/i.test(
    message,
  );
}

export function getRetryAfterSeconds(error: unknown) {
  if (error instanceof RateLimitError) {
    return error.retryAfter;
  }

  const message = error instanceof Error ? error.message : String(error);
  return parseRetryAfterSeconds(message, null);
}

export function isJsonModeError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /failed to generate json|failed_generation|invalid json/i.test(message);
}

function readErrorObject(payload: unknown) {
  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    payload.error &&
    typeof payload.error === "object"
  ) {
    return payload.error as Record<string, unknown>;
  }

  return null;
}

function readErrorMessage(payload: unknown, fallback: string) {
  const error = readErrorObject(payload);
  if (typeof error?.message === "string") {
    return error.message;
  }

  return fallback;
}

export function getFailedGeneration(error: unknown) {
  if (!(error instanceof LlmRequestError)) {
    return null;
  }

  const payloadError = readErrorObject(error.payload);
  return typeof payloadError?.failed_generation === "string"
    ? payloadError.failed_generation
    : null;
}

export function isEmptyContentError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /nevrátil žádný obsah/i.test(message);
}

function parseRetryAfterSeconds(message: string, header: string | null) {
  const fromMessage = message.match(/try again in ([\d.]+)\s*s/i);
  if (fromMessage) {
    return Math.max(1, Math.ceil(Number(fromMessage[1])));
  }

  if (header) {
    const headerSeconds = Number(header);
    if (Number.isFinite(headerSeconds) && headerSeconds > 0) {
      return Math.ceil(headerSeconds);
    }
  }

  return 45;
}

function sleep(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function toUserFacingLlmError(error: unknown) {
  if (isNetworkDeniedError(error)) {
    return "Groq tuhle síť blokuje. Často to dělá VPN — vypni ji a zkus znovu.";
  }

  if (isRateLimitError(error)) {
    return new RateLimitError(getRetryAfterSeconds(error)).message;
  }

  if (isJsonModeError(error) || isEmptyContentError(error)) {
    return "Model nevrátil čistý JSON. Zkus znovu.";
  }

  if (error instanceof LlmRequestError) {
    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Generování selhalo.";
}

function isGptOss(model: string) {
  return model.includes("gpt-oss");
}

function isQwen(model: string) {
  return /qwen/i.test(model);
}

function completionExtras(
  provider: LlmProvider,
  model: string,
  jsonMode: boolean,
) {
  const extras: Record<string, unknown> =
    provider.id === "groq"
      ? { max_completion_tokens: MAX_OUTPUT_TOKENS }
      : { max_tokens: MAX_OUTPUT_TOKENS };

  if (isQwen(model)) {
    extras.reasoning_effort = "none";
  } else if (isGptOss(model) && (provider.id === "groq" || provider.id === "cerebras")) {
    extras.reasoning_effort = "low";
    if (provider.id === "groq") {
      extras.include_reasoning = false;
    }
  } else if (isGptOss(model) && provider.id === "openrouter") {
    extras.reasoning = { effort: "low", exclude: true };
  }

  if (jsonMode) {
    extras.response_format = jsonSchemaFormat(provider, model);
  }

  return extras;
}

function jsonSchemaFormat(provider: LlmProvider, model: string) {
  if (provider.id === "groq" && GROQ_JSON_SCHEMA_MODELS.has(model)) {
    return {
      type: "json_schema",
      json_schema: {
        name: "exam_kit",
        strict: true,
        schema: EXAM_KIT_JSON_SCHEMA,
      },
    };
  }

  return { type: "json_object" };
}

function isJsonSchemaRequest(body: Record<string, unknown>) {
  const format = body.response_format;
  return (
    typeof format === "object" &&
    format !== null &&
    "type" in format &&
    format.type === "json_schema"
  );
}

function readTextPart(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value)) {
    return value
      .map((part) => {
        if (typeof part === "string") {
          return part;
        }
        if (
          part &&
          typeof part === "object" &&
          "text" in part &&
          typeof part.text === "string"
        ) {
          return part.text;
        }
        return "";
      })
      .join("");
  }

  return "";
}

function readMessageText(payload: unknown) {
  if (
    !payload ||
    typeof payload !== "object" ||
    !("choices" in payload) ||
    !Array.isArray(payload.choices)
  ) {
    return "";
  }

  const message = payload.choices[0]?.message;
  if (!message || typeof message !== "object") {
    return "";
  }

  const record = message as Record<string, unknown>;
  return (
    readTextPart(record.content) ||
    readTextPart(record.reasoning) ||
    readTextPart(record.reasoning_content)
  ).trim();
}

export async function createChatCompletion({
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
}) {
  const requestBody: Record<string, unknown> = {
    model,
    temperature,
    messages,
    ...completionExtras(provider, model, jsonMode),
  };

  async function post(body: Record<string, unknown>) {
    const response = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${provider.apiKey}`,
        "Content-Type": "application/json",
        ...provider.headers,
      },
      body: JSON.stringify(body),
    });
    const payload: unknown = await response.json().catch(() => null);
    return { response, payload };
  }

  let { response, payload } = await post(requestBody);

  if (!response.ok && response.status === 400) {
    const message = readErrorMessage(payload, "");
    if (/reasoning/i.test(message)) {
      const plain = { ...requestBody };
      delete plain.reasoning_format;
      delete plain.reasoning;
      delete plain.reasoning_effort;
      delete plain.include_reasoning;
      ({ response, payload } = await post(plain));
    } else if (
      isJsonSchemaRequest(requestBody) &&
      /json_schema|response_format|strict|schema/i.test(message)
    ) {
      ({ response, payload } = await post({
        ...requestBody,
        response_format: { type: "json_object" },
      }));
    }
  }

  if (!response.ok && response.status === 429) {
    const wait = parseRetryAfterSeconds(
      readErrorMessage(payload, ""),
      response.headers.get("retry-after"),
    );
    if (wait <= 12) {
      await sleep(wait * 1000 + 400);
      ({ response, payload } = await post(requestBody));
    }

    if (!response.ok && response.status === 429) {
      throw new RateLimitError(
        parseRetryAfterSeconds(
          readErrorMessage(payload, ""),
          response.headers.get("retry-after"),
        ),
      );
    }
  }

  if (!response.ok) {
    throw new LlmRequestError(
      response.status,
      readErrorMessage(payload, `HTTP ${response.status}`),
      provider.id,
      payload,
    );
  }

  const content = readMessageText(payload);
  if (!content) {
    throw new Error("Model nevrátil žádný obsah.");
  }

  return content;
}
