import { extractStudyText } from "@/lib/documents/extract";
import {
  generateExamKitFromText,
  generateFlashcardsFromText,
} from "@/lib/ai/generate";
import { enrichExamKit } from "@/lib/study-enrich";
import { assertLlmReady } from "@/lib/ai/providers";
import type { AppUser } from "@/lib/auth/session";
import { accountPlanFromUser } from "@/lib/billing/plans";
import { assertCanGenerate, recordGeneration } from "@/lib/billing/usage";
import { MIN_SOURCE_TEXT_CHARS } from "@/lib/documents/constants";
import { kindFromFileName } from "@/lib/documents/file-types";
import {
  getDocumentBytes,
  getDocumentForUser,
  getKitForDocument,
  saveExamKit,
  updateDocumentPageCount,
  updateKitFlashcards,
} from "@/lib/documents/repository";
import { readActiveStripePlan } from "@/lib/stripe/billing";

async function loadSourceText(user: AppUser, documentId: string) {
  const document = await getDocumentForUser(user, documentId);
  if (!document) {
    throw new Error("Dokument nebyl nalezen.");
  }

  const kind = kindFromFileName(document.file_path);
  if (!kind) {
    throw new Error("Tento typ souboru neumím číst.");
  }

  const bytes = await getDocumentBytes(user, document);
  const { text, pageCount } = await extractStudyText(bytes, kind);
  await updateDocumentPageCount(user, document.id, pageCount);

  if (kind === "image") {
    throw new Error(
      "Z obrázku text neučtu. Nahraj PDF, Word, PowerPoint, Pages, OpenDocument, EPUB nebo text.",
    );
  }

  if (text.length < MIN_SOURCE_TEXT_CHARS) {
    throw new Error(
      kind === "pdf"
        ? "Z PDF se nepodařilo vytáhnout dostatek textu. Naskenované slajdy bez OCR kvíz nesloží."
        : kind === "pages" || kind === "keynote"
          ? "Z dokumentu Pages se nepodařilo vytáhnout dostatek textu. Zkus soubor uložit s náhledem PDF, nebo exportovat do PDF."
          : "Ze souboru se nepodařilo vytáhnout dostatek textu.",
    );
  }

  return { document, text };
}

export async function runExamKitPipeline(user: AppUser, documentId: string) {
  const existing = await getKitForDocument(user, documentId);
  if (existing) {
    return { kit: existing, reused: true as const };
  }

  assertLlmReady();

  const { document, text } = await loadSourceText(user, documentId);

  const plan = accountPlanFromUser(user, await readActiveStripePlan(user));
  await assertCanGenerate(user, plan);

  const generated = await generateExamKitFromText(text);
  const kit = await saveExamKit(user, document.id, enrichExamKit(generated.kit));
  await recordGeneration(user, {
    documentId: document.id,
    provider: generated.provider,
    model: generated.model,
    sourceChars: text.length,
  });

  return { kit, reused: false as const };
}

export async function runFlashcardsPipeline(user: AppUser, documentId: string) {
  const existing = await getKitForDocument(user, documentId);
  if (!existing) {
    throw new Error("Nejdřív vygeneruj sadu (kvíz a tahák).");
  }

  assertLlmReady();

  const { document, text } = await loadSourceText(user, documentId);
  const generated = await generateFlashcardsFromText(text);
  const kit = await updateKitFlashcards(
    user,
    document.id,
    generated.flashcards,
  );

  return { kit, provider: generated.provider, model: generated.model };
}
