"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/auth/session";
import {
  clearKitShareToken,
  setKitShareToken,
  updateDocumentNotes,
  updateDocumentTextContent,
  updateKitCheatSheet,
} from "@/lib/documents/repository";

export type KitActionResult =
  | { ok: true }
  | { ok: false; message: string };

export type ShareActionResult =
  | { ok: true; token: string | null }
  | { ok: false; message: string };

export async function saveCheatSheetAction(
  documentId: string,
  markdown: string,
): Promise<KitActionResult> {
  const user = await getAppUser();
  if (!user) {
    return { ok: false, message: "Nejsi přihlášený." };
  }

  try {
    await updateKitCheatSheet(user, documentId, markdown);
    revalidatePath(`/kit/${documentId}`);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error ? error.message : "Uložení taháku selhalo.",
    };
  }
}

export async function saveDocumentNotesAction(
  documentId: string,
  notes: string,
): Promise<KitActionResult> {
  const user = await getAppUser();
  if (!user) {
    return { ok: false, message: "Nejsi přihlášený." };
  }

  try {
    await updateDocumentNotes(user, documentId, notes);
    revalidatePath(`/kit/${documentId}`);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error ? error.message : "Uložení poznámek selhalo.",
    };
  }
}

export async function saveSourceTextAction(
  documentId: string,
  text: string,
): Promise<KitActionResult> {
  const user = await getAppUser();
  if (!user) {
    return { ok: false, message: "Nejsi přihlášený." };
  }

  try {
    await updateDocumentTextContent(user, documentId, text);
    revalidatePath(`/kit/${documentId}`);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error ? error.message : "Uložení souboru selhalo.",
    };
  }
}

export async function enableKitShareAction(
  documentId: string,
): Promise<ShareActionResult> {
  const user = await getAppUser();
  if (!user) {
    return { ok: false, message: "Nejsi přihlášený." };
  }

  try {
    const kit = await setKitShareToken(user, documentId);
    revalidatePath(`/kit/${documentId}`);
    return { ok: true, token: kit.share_token };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error ? error.message : "Sdílení se nepodařilo zapnout.",
    };
  }
}

export async function disableKitShareAction(
  documentId: string,
): Promise<ShareActionResult> {
  const user = await getAppUser();
  if (!user) {
    return { ok: false, message: "Nejsi přihlášený." };
  }

  try {
    await clearKitShareToken(user, documentId);
    revalidatePath(`/kit/${documentId}`);
    return { ok: true, token: null };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error ? error.message : "Sdílení se nepodařilo vypnout.",
    };
  }
}
