"use server";

import { revalidatePath } from "next/cache";

import { getAppUser } from "@/lib/auth/session";
import {
  processStudyUpload,
  type UploadState,
} from "@/lib/documents/upload";
import {
  assignDocumentFolder,
  createFolder,
  deleteFolder,
  deleteStudyDocument,
  listFolders,
  renameFolder,
  reorderUserDocuments,
} from "@/lib/documents/repository";

export type { UploadState };

export async function uploadStudyFile(formData: FormData): Promise<UploadState> {
  const user = await getAppUser();
  const file = formData.get("file");
  const folderValue = formData.get("folderId");
  const folderId =
    typeof folderValue === "string" && folderValue.trim()
      ? folderValue.trim()
      : null;

  if (!(file instanceof File)) {
    return {
      ok: false,
      error: "invalid",
      message: "Vyber soubor.",
    };
  }

  const result = await processStudyUpload(user, file, folderId);
  if (result.ok) {
    revalidatePath("/dashboard");
  }
  return result;
}

export async function createStudyFolder(formData: FormData) {
  const user = await getAppUser();
  if (!user) {
    return { ok: false as const, message: "Nejsi přihlášený." };
  }

  try {
    const folder = await createFolder(user, String(formData.get("name") ?? ""));
    revalidatePath("/dashboard");
    return { ok: true as const, folderId: folder.id };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Složku nejde založit.",
    };
  }
}

export async function renameStudyFolder(formData: FormData) {
  const user = await getAppUser();
  if (!user) {
    return { ok: false as const, message: "Nejsi přihlášený." };
  }

  try {
    await renameFolder(
      user,
      String(formData.get("folderId") ?? ""),
      String(formData.get("name") ?? ""),
    );
    revalidatePath("/dashboard");
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Přejmenování selhalo.",
    };
  }
}

export async function deleteStudyFolder(folderId: string) {
  const user = await getAppUser();
  if (!user) {
    return { ok: false as const, message: "Nejsi přihlášený." };
  }

  await deleteFolder(user, folderId);
  revalidatePath("/dashboard");
  return { ok: true as const };
}

export async function moveStudyDocument(documentId: string, folderId: string | null) {
  const user = await getAppUser();
  if (!user) {
    return { ok: false as const, message: "Nejsi přihlášený." };
  }

  const folders = await listFolders(user);
  if (folderId && !folders.some((folder) => folder.id === folderId)) {
    return { ok: false as const, message: "Složka neexistuje." };
  }

  await assignDocumentFolder(user, documentId, folderId);
  revalidatePath("/dashboard");
  return { ok: true as const };
}

export async function reorderStudyDocuments(orderedIds: string[]) {
  const user = await getAppUser();
  if (!user) {
    return { ok: false as const, message: "Nejsi přihlášený." };
  }

  await reorderUserDocuments(user, orderedIds);
  revalidatePath("/dashboard");
  return { ok: true as const };
}

export async function deleteStudyDocumentAction(documentId: string) {
  const user = await getAppUser();
  if (!user) {
    return { ok: false as const, message: "Nejsi přihlášený." };
  }

  try {
    await deleteStudyDocument(user, documentId);
    revalidatePath("/dashboard");
    revalidatePath(`/kit/${documentId}`);
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      message: error instanceof Error ? error.message : "Smazání selhalo.",
    };
  }
}
