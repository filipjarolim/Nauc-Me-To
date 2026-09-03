import {
  isCerebrasConfigured,
  isGeminiConfigured,
  isGroqConfigured,
  isLlmConfigured,
  isOpenRouterConfigured,
} from "@/lib/ai/providers";
import { isStripeConfigured } from "@/lib/stripe/config";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export {
  isCerebrasConfigured,
  isGeminiConfigured,
  isGroqConfigured,
  isLlmConfigured,
  isOpenRouterConfigured,
};

export function getAppUrl() {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
}

export function getRuntimeConfig() {
  return {
    supabase: isSupabaseConfigured(),
    gemini: isGeminiConfigured(),
    cerebras: isCerebrasConfigured(),
    groq: isGroqConfigured(),
    openrouter: isOpenRouterConfigured(),
    llm: isLlmConfigured(),
    stripe: isStripeConfigured(),
  };
}
