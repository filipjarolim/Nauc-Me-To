"use server";

import { revalidatePath } from "next/cache";

import { parseLlmPreference, setLlmPreference } from "@/lib/ai/preferences";
import { getLlmProviders } from "@/lib/ai/providers";
import { getAppUser } from "@/lib/auth/session";

export async function saveLlmPreference(choiceId: string) {
  const user = await getAppUser();
  if (!user) {
    throw new Error("Nejsi přihlášený.");
  }

  const parsed = parseLlmPreference(choiceId);
  if (!parsed) {
    throw new Error("Neplatný model.");
  }

  const allowed = getLlmProviders().some(
    (provider) =>
      provider.id === parsed.provider && provider.models.includes(parsed.model),
  );
  if (!allowed) {
    throw new Error("Tenhle model teď není zapnutý.");
  }

  await setLlmPreference(parsed);
  revalidatePath("/nastaveni");
}
