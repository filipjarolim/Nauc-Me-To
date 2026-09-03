import type { AppUser } from "@/lib/auth/session";
import { STUDY_DOCS_BUCKET } from "@/lib/documents/constants";
import {
  kindFromFileName,
  mimeForFile,
  safeStudyFileName,
  titleFromFileName,
} from "@/lib/documents/file-types";
import {
  deleteLocalStudyFile,
  localFileAbsolutePath,
  readLocalDocuments,
  readLocalFileBytes,
  readLocalFolders,
  readLocalKits,
  writeLocalDocuments,
  writeLocalFile,
  writeLocalFolders,
  writeLocalKits,
  type StudyFolder,
} from "@/lib/documents/local-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { GeneratedExamKit } from "@/lib/ai/schema";
import type {
  ExamKit,
  FlashcardData,
  StudyDocument,
} from "@/types/database";

function normalizeDocument(document: StudyDocument): StudyDocument {
  return {
    ...document,
    notes: typeof document.notes === "string" ? document.notes : "",
  };
}

function normalizeKit(kit: ExamKit): ExamKit {
  return {
    ...kit,
    flashcards: Array.isArray(kit.flashcards) ? kit.flashcards : [],
    share_token: kit.share_token ?? null,
  };
}

export type DashboardItem = {
  documentId: string;
  title: string;
  createdAt: string;
  questionCount: number | null;
  folderId: string | null;
};

function usesCloudStore(user: AppUser) {
  return isSupabaseConfigured() && !user.isAdmin;
}

function applyDocumentOrder<T extends { documentId: string; createdAt: string }>(
  items: T[],
  order: string[] | undefined,
) {
  if (!order || order.length === 0) {
    return [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const byId = new Map(items.map((item) => [item.documentId, item]));
  const ranked: T[] = [];
  const seen = new Set<string>();
  for (const id of order) {
    const item = byId.get(id);
    if (item) {
      ranked.push(item);
      seen.add(id);
    }
  }
  const missing = items
    .filter((item) => !seen.has(item.documentId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return [...missing, ...ranked];
}

async function prependDocumentOrder(documentId: string) {
  const store = await readLocalFolders();
  const current =
    store.documentOrder && store.documentOrder.length > 0
      ? store.documentOrder
      : (await readLocalDocuments()).map((document) => document.id);
  store.documentOrder = [
    documentId,
    ...current.filter((id) => id !== documentId),
  ];
  await writeLocalFolders(store);
}

export async function listDashboardItems(
  user: AppUser,
): Promise<DashboardItem[]> {
  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      return [];
    }

    const { data: documents } = await supabase
      .from("documents")
      .select("id, title, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    const { data: kits } = await supabase
      .from("exam_kits")
      .select("document_id, quiz_data")
      .eq("user_id", user.id);

    const kitByDocument = new Map(
      (kits ?? []).map((kit) => [kit.document_id, kit.quiz_data]),
    );
    const folderStore = await readLocalFolders();

    return applyDocumentOrder(
      (documents ?? []).map((document) => {
        const quiz = kitByDocument.get(document.id);
        return {
          documentId: document.id,
          title: document.title,
          createdAt: document.created_at,
          questionCount: Array.isArray(quiz) ? quiz.length : null,
          folderId: folderStore.documentFolders[document.id] ?? null,
        };
      }),
      folderStore.documentOrder,
    );
  }

  const [documents, kits, folderStore] = await Promise.all([
    readLocalDocuments(),
    readLocalKits(),
    readLocalFolders(),
  ]);
  const kitByDocument = new Map(
    kits
      .filter((kit) => kit.user_id === user.id)
      .map((kit) => [kit.document_id, kit.quiz_data]),
  );

  return applyDocumentOrder(
    documents
      .filter((document) => document.user_id === user.id)
      .map((document) => {
        const quiz = kitByDocument.get(document.id);
        return {
          documentId: document.id,
          title: document.title,
          createdAt: document.created_at,
          questionCount: Array.isArray(quiz) ? quiz.length : null,
          folderId: folderStore.documentFolders[document.id] ?? null,
        };
      }),
    folderStore.documentOrder,
  );
}

export async function countUserDocuments(user: AppUser) {
  const items = await listDashboardItems(user);
  return items.length;
}

export async function countUserKitsSince(user: AppUser, sinceIso: string | null) {
  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      return 0;
    }

    let query = supabase
      .from("exam_kits")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);
    if (sinceIso) {
      query = query.gte("created_at", sinceIso);
    }
    const { count } = await query;
    return count ?? 0;
  }

  const kits = await readLocalKits();
  return kits.filter(
    (kit) =>
      kit.user_id === user.id && (!sinceIso || kit.created_at >= sinceIso),
  ).length;
}

export async function getDocumentForUser(user: AppUser, documentId: string) {
  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      return null;
    }

    const { data } = await supabase
      .from("documents")
      .select("*")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .maybeSingle();

    return data ? normalizeDocument(data) : null;
  }

  const documents = await readLocalDocuments();
  return (
    documents.find(
      (document) => document.id === documentId && document.user_id === user.id,
    ) ?? null
  );
}

export async function getKitForDocument(user: AppUser, documentId: string) {
  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      return null;
    }

    const { data } = await supabase
      .from("exam_kits")
      .select("*")
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .maybeSingle();

    return data ? normalizeKit(data) : null;
  }

  const kits = await readLocalKits();
  return (
    kits.find(
      (kit) => kit.document_id === documentId && kit.user_id === user.id,
    ) ?? null
  );
}

export async function saveUploadedStudyFile(
  user: AppUser,
  file: File,
  folderId?: string | null,
) {
  const id = crypto.randomUUID();
  const fileName = safeStudyFileName(file.name);
  const title = titleFromFileName(fileName);
  const kind = kindFromFileName(fileName);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const createdAt = new Date().toISOString();
  const relativePath = `${user.id}/${id}/${fileName}`;
  const contentType = kind ? mimeForFile(fileName, kind) : file.type;

  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      throw new Error("Supabase client is not available.");
    }

    const { error: storageError } = await supabase.storage
      .from(STUDY_DOCS_BUCKET)
      .upload(relativePath, bytes, {
        contentType,
        upsert: false,
      });

    if (storageError) {
      throw new Error(storageError.message);
    }

    const { data, error } = await supabase
      .from("documents")
      .insert({
        id,
        user_id: user.id,
        title,
        file_path: relativePath,
        page_count: 0,
      })
      .select("*")
      .single();

    if (error || !data) {
      // Best-effort cleanup if the row insert fails after storage upload.
      await supabase.storage.from(STUDY_DOCS_BUCKET).remove([relativePath]);
      throw new Error(error?.message ?? "Document insert failed.");
    }

    await assignDocumentFolder(user, data.id, folderId);
    try {
      await prependDocumentOrder(data.id);
    } catch {
      // Order is cosmetic; never fail the upload because of it.
    }
    return normalizeDocument(data);
  }

  await writeLocalFile(relativePath, bytes);

  const document: StudyDocument = {
    id,
    user_id: user.id,
    title,
    file_path: relativePath,
    page_count: 0,
    notes: "",
    created_at: createdAt,
  };

  const documents = await readLocalDocuments();
  documents.push(document);
  await writeLocalDocuments(documents);
  await assignDocumentFolder(user, document.id, folderId);
  try {
    await prependDocumentOrder(document.id);
  } catch {
    // ignore
  }
  return document;
}

export function resolveLocalPdfPath(document: StudyDocument) {
  return localFileAbsolutePath(document.file_path);
}

export async function getDocumentBytes(user: AppUser, document: StudyDocument) {
  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      throw new Error("Supabase client is not available.");
    }

    const { data, error } = await supabase.storage
      .from(STUDY_DOCS_BUCKET)
      .download(document.file_path);

    if (error || !data) {
      throw new Error(error?.message ?? "Soubor se nepodařilo stáhnout.");
    }

    return new Uint8Array(await data.arrayBuffer());
  }

  return new Uint8Array(await readLocalFileBytes(document.file_path));
}

export async function updateDocumentPageCount(
  user: AppUser,
  documentId: string,
  pageCount: number,
) {
  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      return;
    }

    await supabase
      .from("documents")
      .update({ page_count: pageCount })
      .eq("id", documentId)
      .eq("user_id", user.id);
    return;
  }

  const documents = await readLocalDocuments();
  await writeLocalDocuments(
    documents.map((document) =>
      document.id === documentId && document.user_id === user.id
        ? { ...document, page_count: pageCount }
        : document,
    ),
  );
}

export async function saveExamKit(
  user: AppUser,
  documentId: string,
  generated: GeneratedExamKit,
) {
  const flashcards = generated.flashcards ?? [];
  const kit: ExamKit = {
    id: crypto.randomUUID(),
    document_id: documentId,
    user_id: user.id,
    cheat_sheet: generated.cheatSheet,
    quiz_data: generated.questions,
    flashcards,
    share_token: null,
    created_at: new Date().toISOString(),
  };

  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      throw new Error("Supabase client is not available.");
    }

    const payload = {
      id: kit.id,
      document_id: kit.document_id,
      user_id: kit.user_id,
      cheat_sheet: kit.cheat_sheet,
      quiz_data: kit.quiz_data,
      flashcards: kit.flashcards,
      share_token: null as string | null,
    };

    let { data, error } = await supabase
      .from("exam_kits")
      .insert(payload)
      .select("*")
      .single();

    // Older DBs may not have flashcards / share_token yet.
    if (error && /flashcards|share_token/i.test(error.message)) {
      const legacy = await supabase
        .from("exam_kits")
        .insert({
          id: kit.id,
          document_id: kit.document_id,
          user_id: kit.user_id,
          cheat_sheet: kit.cheat_sheet,
          quiz_data: kit.quiz_data,
        })
        .select("*")
        .single();
      data = legacy.data;
      error = legacy.error;
    }

    if (error || !data) {
      throw new Error(error?.message ?? "Uložení kitu selhalo.");
    }

    return normalizeKit(data);
  }

  const kits = await readLocalKits();
  kits.push(kit);
  await writeLocalKits(kits);
  return kit;
}

export async function updateKitCheatSheet(
  user: AppUser,
  documentId: string,
  cheatSheet: string,
) {
  const trimmed = cheatSheet.trim();
  if (trimmed.length < 1) {
    throw new Error("Tahák nemůže být prázdný.");
  }

  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      throw new Error("Supabase client is not available.");
    }

    const { data, error } = await supabase
      .from("exam_kits")
      .update({ cheat_sheet: trimmed })
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error || !data) {
      throw new Error(error?.message ?? "Uložení taháku selhalo.");
    }

    return normalizeKit(data);
  }

  const kits = await readLocalKits();
  const index = kits.findIndex(
    (kit) => kit.document_id === documentId && kit.user_id === user.id,
  );
  if (index === -1) {
    throw new Error("Kit nebyl nalezen.");
  }
  kits[index] = { ...kits[index], cheat_sheet: trimmed };
  await writeLocalKits(kits);
  return kits[index];
}

export async function updateKitFlashcards(
  user: AppUser,
  documentId: string,
  flashcards: FlashcardData,
) {
  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      throw new Error("Supabase client is not available.");
    }

    const { data, error } = await supabase
      .from("exam_kits")
      .update({ flashcards })
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error || !data) {
      throw new Error(error?.message ?? "Uložení kartiček selhalo.");
    }

    return normalizeKit(data);
  }

  const kits = await readLocalKits();
  const index = kits.findIndex(
    (kit) => kit.document_id === documentId && kit.user_id === user.id,
  );
  if (index === -1) {
    throw new Error("Kit nebyl nalezen.");
  }
  kits[index] = { ...kits[index], flashcards };
  await writeLocalKits(kits);
  return kits[index];
}

export async function setKitShareToken(user: AppUser, documentId: string) {
  const token = crypto.randomUUID().replaceAll("-", "");

  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      throw new Error("Supabase client is not available.");
    }

    const { data, error } = await supabase
      .from("exam_kits")
      .update({ share_token: token })
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error || !data) {
      throw new Error(error?.message ?? "Sdílení se nepodařilo zapnout.");
    }

    return normalizeKit(data);
  }

  const kits = await readLocalKits();
  const index = kits.findIndex(
    (kit) => kit.document_id === documentId && kit.user_id === user.id,
  );
  if (index === -1) {
    throw new Error("Kit nebyl nalezen.");
  }
  kits[index] = { ...kits[index], share_token: token };
  await writeLocalKits(kits);
  return kits[index];
}

export async function clearKitShareToken(user: AppUser, documentId: string) {
  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      throw new Error("Supabase client is not available.");
    }

    const { data, error } = await supabase
      .from("exam_kits")
      .update({ share_token: null })
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error || !data) {
      throw new Error(error?.message ?? "Sdílení se nepodařilo vypnout.");
    }

    return normalizeKit(data);
  }

  const kits = await readLocalKits();
  const index = kits.findIndex(
    (kit) => kit.document_id === documentId && kit.user_id === user.id,
  );
  if (index === -1) {
    throw new Error("Kit nebyl nalezen.");
  }
  kits[index] = { ...kits[index], share_token: null };
  await writeLocalKits(kits);
  return kits[index];
}

export async function getSharedKitByToken(token: string) {
  const trimmed = token.trim();
  if (!trimmed) {
    return null;
  }

  if (isSupabaseConfigured()) {
    const admin = createAdminClient();
    if (admin) {
      const { data } = await admin
        .from("exam_kits")
        .select("*")
        .eq("share_token", trimmed)
        .maybeSingle();
      return data ? normalizeKit(data) : null;
    }

    const supabase = await createClient();
    if (supabase) {
      const { data } = await supabase
        .from("exam_kits")
        .select("*")
        .eq("share_token", trimmed)
        .maybeSingle();
      return data ? normalizeKit(data) : null;
    }
  }

  const kits = await readLocalKits();
  return kits.find((kit) => kit.share_token === trimmed) ?? null;
}

export async function getSharedDocumentTitle(documentId: string, userId: string) {
  if (isSupabaseConfigured()) {
    const admin = createAdminClient();
    if (admin) {
      const { data } = await admin
        .from("documents")
        .select("title")
        .eq("id", documentId)
        .eq("user_id", userId)
        .maybeSingle();
      return data?.title ?? "Sdílená sada";
    }

    const supabase = await createClient();
    if (supabase) {
      const { data } = await supabase
        .from("documents")
        .select("title")
        .eq("id", documentId)
        .eq("user_id", userId)
        .maybeSingle();
      return data?.title ?? "Sdílená sada";
    }
  }

  const documents = await readLocalDocuments();
  return (
    documents.find(
      (document) => document.id === documentId && document.user_id === userId,
    )?.title ?? "Sdílená sada"
  );
}

export async function updateDocumentNotes(
  user: AppUser,
  documentId: string,
  notes: string,
) {
  const next = notes.slice(0, 100_000);

  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      throw new Error("Supabase client is not available.");
    }

    const { data, error } = await supabase
      .from("documents")
      .update({ notes: next })
      .eq("id", documentId)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error) {
      if (/notes/i.test(error.message)) {
        throw new Error(
          "Poznámky vyžadují DB migraci (sloupec documents.notes).",
        );
      }
      throw new Error(error.message);
    }
    if (!data) {
      throw new Error("Uložení poznámek selhalo.");
    }

    return normalizeDocument(data);
  }

  const documents = await readLocalDocuments();
  const index = documents.findIndex(
    (document) => document.id === documentId && document.user_id === user.id,
  );
  if (index === -1) {
    throw new Error("Dokument nebyl nalezen.");
  }
  documents[index] = { ...documents[index], notes: next };
  await writeLocalDocuments(documents);
  return documents[index];
}

export async function updateDocumentTextContent(
  user: AppUser,
  documentId: string,
  text: string,
) {
  const document = await getDocumentForUser(user, documentId);
  if (!document) {
    throw new Error("Dokument nebyl nalezen.");
  }

  const kind = kindFromFileName(document.file_path);
  if (
    kind !== "text" &&
    kind !== "markdown" &&
    kind !== "html" &&
    kind !== "rtf"
  ) {
    throw new Error("Tento typ souboru nejde upravit.");
  }

  const bytes = new TextEncoder().encode(text);
  const contentType = mimeForFile(
    document.file_path.split("/").pop() ?? "notes.txt",
    kind,
  );

  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      throw new Error("Supabase client is not available.");
    }

    const { error } = await supabase.storage
      .from(STUDY_DOCS_BUCKET)
      .upload(document.file_path, bytes, {
        contentType,
        upsert: true,
      });

    if (error) {
      throw new Error(error.message);
    }

    return document;
  }

  await writeLocalFile(document.file_path, bytes);
  return document;
}

export async function incrementFreeCredits(user: AppUser) {
  if (user.isAdmin || user.isSubscribed) {
    return;
  }

  if (!usesCloudStore(user)) {
    return;
  }

  const supabase = await createClient();
  if (!supabase) {
    return;
  }

  await supabase
    .from("profiles")
    .update({ free_credits_used: user.freeCreditsUsed + 1 })
    .eq("id", user.id);
}

function normalizeFolderName(name: string) {
  return name.replace(/\s+/g, " ").trim().slice(0, 48);
}

export async function listFolders(user: AppUser): Promise<StudyFolder[]> {
  const store = await readLocalFolders();
  return store.folders
    .filter((folder) => folder.user_id === user.id)
    .sort((a, b) => a.name.localeCompare(b.name, "cs"));
}

export async function createFolder(user: AppUser, name: string) {
  const trimmed = normalizeFolderName(name);
  if (!trimmed) {
    throw new Error("Napiš název složky.");
  }

  const store = await readLocalFolders();
  const exists = store.folders.some(
    (folder) =>
      folder.user_id === user.id &&
      folder.name.toLocaleLowerCase("cs") === trimmed.toLocaleLowerCase("cs"),
  );
  if (exists) {
    throw new Error("Taková složka už je.");
  }

  const folder: StudyFolder = {
    id: crypto.randomUUID(),
    user_id: user.id,
    name: trimmed,
    created_at: new Date().toISOString(),
  };
  store.folders.push(folder);
  await writeLocalFolders(store);
  return folder;
}

export async function renameFolder(user: AppUser, folderId: string, name: string) {
  const trimmed = normalizeFolderName(name);
  if (!trimmed) {
    throw new Error("Napiš název složky.");
  }

  const store = await readLocalFolders();
  const folder = store.folders.find(
    (item) => item.id === folderId && item.user_id === user.id,
  );
  if (!folder) {
    throw new Error("Složka neexistuje.");
  }

  folder.name = trimmed;
  await writeLocalFolders(store);
  return folder;
}

export async function deleteFolder(user: AppUser, folderId: string) {
  const store = await readLocalFolders();
  store.folders = store.folders.filter(
    (folder) => !(folder.id === folderId && folder.user_id === user.id),
  );
  for (const [documentId, assigned] of Object.entries(store.documentFolders)) {
    if (assigned === folderId) {
      delete store.documentFolders[documentId];
    }
  }
  await writeLocalFolders(store);
}

export async function assignDocumentFolder(
  user: AppUser,
  documentId: string,
  folderId?: string | null,
) {
  const store = await readLocalFolders();
  if (!folderId) {
    delete store.documentFolders[documentId];
    await writeLocalFolders(store);
    return;
  }

  const folder = store.folders.find(
    (item) => item.id === folderId && item.user_id === user.id,
  );
  if (!folder) {
    throw new Error("Složka neexistuje.");
  }

  store.documentFolders[documentId] = folderId;
  await writeLocalFolders(store);
}

export async function reorderUserDocuments(user: AppUser, orderedIds: string[]) {
  if (orderedIds.length === 0) {
    return;
  }

  const items = await listDashboardItems(user);
  const allowed = new Set(items.map((item) => item.documentId));
  const store = await readLocalFolders();
  const incoming = orderedIds.filter((id) => allowed.has(id));
  if (incoming.length === 0) {
    return;
  }
  const prior =
    store.documentOrder && store.documentOrder.length > 0
      ? store.documentOrder
      : items.map((item) => item.documentId);
  const rest = prior.filter(
    (id) => allowed.has(id) && !incoming.includes(id),
  );
  store.documentOrder = [...incoming, ...rest];
  await writeLocalFolders(store);
}

export async function deleteStudyDocument(user: AppUser, documentId: string) {
  const document = await getDocumentForUser(user, documentId);
  if (!document) {
    throw new Error("Dokument nebyl nalezen.");
  }

  if (usesCloudStore(user)) {
    const supabase = await createClient();
    if (!supabase) {
      throw new Error("Supabase client is not available.");
    }

    await supabase
      .from("exam_kits")
      .delete()
      .eq("document_id", documentId)
      .eq("user_id", user.id);

    await supabase.storage.from(STUDY_DOCS_BUCKET).remove([document.file_path]);

    const { error } = await supabase
      .from("documents")
      .delete()
      .eq("id", documentId)
      .eq("user_id", user.id);

    if (error) {
      throw new Error(error.message ?? "Smazání selhalo.");
    }
  } else {
    const kits = await readLocalKits();
    await writeLocalKits(
      kits.filter(
        (kit) => !(kit.document_id === documentId && kit.user_id === user.id),
      ),
    );
    const documents = await readLocalDocuments();
    await writeLocalDocuments(
      documents.filter(
        (item) => !(item.id === documentId && item.user_id === user.id),
      ),
    );
    try {
      await deleteLocalStudyFile(document.file_path);
    } catch {
      // soubor už nemusí existovat
    }
  }

  const store = await readLocalFolders();
  delete store.documentFolders[documentId];
  store.documentOrder = (store.documentOrder ?? []).filter(
    (id) => id !== documentId,
  );
  await writeLocalFolders(store);
}
