import { assertLlmReady, isLlmConfigured } from "@/lib/ai/providers";

export function assertGroqReady() {
  assertLlmReady();
}

export function isExamKitLlmReady() {
  return isLlmConfigured();
}
