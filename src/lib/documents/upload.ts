import type { AppUser } from "@/lib/auth/session";
import { accountPlanFromUser, quotaMessage } from "@/lib/billing/plans";
import { collectUsage } from "@/lib/billing/usage";
import { MAX_STUDY_FILE_BYTES } from "@/lib/documents/constants";
import {
  bytesMatchKind,
  resolveStudyKind,
} from "@/lib/documents/file-types";
import {
  listFolders,
  saveUploadedStudyFile,
} from "@/lib/documents/repository";
import { readActiveStripePlan } from "@/lib/stripe/billing";

export type UploadState =
  | { ok: true; documentId: string; title: string }
  | {
      ok: false;
      error: "unauthenticated" | "paywall" | "invalid" | "too-large" | "failed";
      message: string;
    };

const FORMAT_HINT =
  "PDF, Word, PowerPoint, Pages, OpenDocument, EPUB, RTF, text nebo obrázek.";

export async function processStudyUpload(
  user: AppUser | null,
  file: File,
  folderId?: string | null,
): Promise<UploadState> {
  if (!user) {
    return {
      ok: false,
      error: "unauthenticated",
      message: "Nejsi přihlášený.",
    };
  }

  const plan = accountPlanFromUser(user, await readActiveStripePlan(user));
  const usage = await collectUsage(user, plan);

  if (!usage.canUpload) {
    return {
      ok: false,
      error: "paywall",
      message: quotaMessage("documents", plan),
    };
  }

  if (!(file instanceof File) || file.size === 0) {
    return {
      ok: false,
      error: "invalid",
      message: "Vyber soubor.",
    };
  }

  if (file.size > MAX_STUDY_FILE_BYTES) {
    return {
      ok: false,
      error: "too-large",
      message: "Soubor je větší než 25 MB.",
    };
  }

  const kind = resolveStudyKind(file);

  if (!kind) {
    return {
      ok: false,
      error: "invalid",
      message: FORMAT_HINT,
    };
  }

  const sniffBytes =
    kind === "text" || kind === "markdown" || kind === "html" || kind === "rtf"
      ? 800
      : kind === "pdf"
        ? 1024
        : 16;
  const rest = new Uint8Array(await file.slice(0, sniffBytes).arrayBuffer());

  if (!bytesMatchKind(rest, kind)) {
    return {
      ok: false,
      error: "invalid",
      message: "Soubor nesedí k příponě.",
    };
  }

  const normalizedFolderId =
    typeof folderId === "string" && folderId.trim() ? folderId.trim() : null;

  if (normalizedFolderId) {
    const folders = await listFolders(user);
    if (!folders.some((folder) => folder.id === normalizedFolderId)) {
      return {
        ok: false,
        error: "invalid",
        message: "Složka neexistuje.",
      };
    }
  }

  try {
    const document = await saveUploadedStudyFile(
      user,
      file,
      normalizedFolderId,
    );
    return { ok: true, documentId: document.id, title: document.title };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Nahrávání selhalo.";
    return { ok: false, error: "failed", message };
  }
}
