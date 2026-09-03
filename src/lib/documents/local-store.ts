import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  LOCAL_DATA_DIR,
  LOCAL_DOCS_FILE,
  LOCAL_FOLDERS_FILE,
  LOCAL_KITS_FILE,
  LOCAL_USAGE_FILE,
} from "@/lib/documents/constants";
import type { ExamKit, StudyDocument } from "@/types/database";

export type StudyFolder = {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
};

export type FolderStore = {
  folders: StudyFolder[];
  documentFolders: Record<string, string>;
  documentOrder?: string[];
};

function dataDir() {
  return path.join(process.cwd(), LOCAL_DATA_DIR);
}

export function localFileAbsolutePath(filePath: string) {
  return path.join(dataDir(), "study-docs", filePath);
}

async function readJsonFile<T>(fileName: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(path.join(dataDir(), fileName), "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile(fileName: string, value: unknown) {
  await mkdir(dataDir(), { recursive: true });
  await writeFile(
    path.join(dataDir(), fileName),
    JSON.stringify(value, null, 2),
    "utf8",
  );
}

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

export async function readLocalDocuments() {
  const documents = await readJsonFile<StudyDocument[]>(LOCAL_DOCS_FILE, []);
  return documents.map(normalizeDocument);
}

export async function writeLocalDocuments(documents: StudyDocument[]) {
  await writeJsonFile(LOCAL_DOCS_FILE, documents.map(normalizeDocument));
}

export async function readLocalKits() {
  const kits = await readJsonFile<ExamKit[]>(LOCAL_KITS_FILE, []);
  return kits.map(normalizeKit);
}

export async function writeLocalKits(kits: ExamKit[]) {
  await writeJsonFile(LOCAL_KITS_FILE, kits);
}

export async function readLocalFolders() {
  return readJsonFile<FolderStore>(LOCAL_FOLDERS_FILE, {
    folders: [],
    documentFolders: {},
  });
}

export async function writeLocalFolders(store: FolderStore) {
  await writeJsonFile(LOCAL_FOLDERS_FILE, store);
}

export type UsageEvent = {
  id: string;
  user_id: string;
  document_id: string;
  created_at: string;
  provider: string;
  model: string;
  source_chars: number;
};

export async function readLocalUsage() {
  return readJsonFile<UsageEvent[]>(LOCAL_USAGE_FILE, []);
}

export async function writeLocalUsage(events: UsageEvent[]) {
  await writeJsonFile(LOCAL_USAGE_FILE, events);
}

export async function readLocalFileBytes(relativePath: string) {
  return readFile(localFileAbsolutePath(relativePath));
}

export async function writeLocalFile(relativePath: string, bytes: Uint8Array) {
  const absolute = localFileAbsolutePath(relativePath);
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, bytes);
}

export async function deleteLocalStudyFile(relativePath: string) {
  const absolute = localFileAbsolutePath(relativePath);
  await rm(path.dirname(absolute), { recursive: true, force: true });
}
