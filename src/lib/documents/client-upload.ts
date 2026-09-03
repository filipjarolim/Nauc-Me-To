import { MAX_STUDY_FILE_BYTES } from "@/lib/documents/constants";
import { isAllowedStudyFile } from "@/lib/documents/file-types";
import type { UploadState } from "@/lib/documents/upload";

export function filesFromDataTransfer(data: DataTransfer | null) {
  if (!data) {
    return [] as File[];
  }

  const fromItems: File[] = [];
  if (data.items?.length) {
    for (const item of data.items) {
      if (item.kind !== "file") {
        continue;
      }
      const file = item.getAsFile();
      if (file && file.size > 0) {
        fromItems.push(file);
      }
    }
  }

  if (fromItems.length > 0) {
    return fromItems;
  }

  return [...data.files].filter((file) => file.size > 0);
}

export async function uploadStudyFile(
  file: File,
  folderId?: string | null,
) {
  if (!isAllowedStudyFile(file)) {
    throw new Error(
      "PDF, Word, PowerPoint, Pages, OpenDocument, EPUB, RTF, text nebo obrázek.",
    );
  }

  if (file.size > MAX_STUDY_FILE_BYTES) {
    throw new Error("Maximum 25 MB.");
  }

  const formData = new FormData();
  formData.set("file", file);
  if (folderId) {
    formData.set("folderId", folderId);
  }

  const response = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  let payload: UploadState | null = null;
  try {
    payload = (await response.json()) as UploadState;
  } catch {
    payload = null;
  }

  if (!payload) {
    throw new Error(
      response.status === 413
        ? "Soubor je moc velký pro server (zkus menší PDF)."
        : `Nahrávání selhalo (${response.status}).`,
    );
  }

  if (!payload.ok) {
    const failure = new Error(payload.message) as Error & { paywall?: boolean };
    failure.paywall = payload.error === "paywall";
    throw failure;
  }

  return {
    documentId: payload.documentId,
    title: payload.title || file.name,
  };
}

export function isPaywallError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "paywall" in error &&
    Boolean((error as { paywall?: boolean }).paywall)
  );
}
