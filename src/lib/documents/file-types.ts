export type StudyFileKind =
  | "pdf"
  | "text"
  | "markdown"
  | "html"
  | "image"
  | "docx"
  | "pptx"
  | "rtf"
  | "odt"
  | "odp"
  | "epub"
  | "pages"
  | "keynote";

const KIND_BY_EXTENSION: Record<string, StudyFileKind> = {
  pdf: "pdf",
  txt: "text",
  text: "text",
  csv: "text",
  tsv: "text",
  json: "text",
  xml: "text",
  tex: "text",
  latex: "text",
  rst: "text",
  srt: "text",
  vtt: "text",
  log: "text",
  md: "markdown",
  mdx: "markdown",
  markdown: "markdown",
  html: "html",
  htm: "html",
  rtf: "rtf",
  png: "image",
  jpg: "image",
  jpeg: "image",
  webp: "image",
  gif: "image",
  docx: "docx",
  pptx: "pptx",
  odt: "odt",
  odp: "odp",
  epub: "epub",
  pages: "pages",
  key: "keynote",
};

const MIME_BY_KIND: Record<StudyFileKind, string> = {
  pdf: "application/pdf",
  text: "text/plain; charset=utf-8",
  markdown: "text/markdown; charset=utf-8",
  html: "text/html; charset=utf-8",
  image: "application/octet-stream",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  rtf: "application/rtf",
  odt: "application/vnd.oasis.opendocument.text",
  odp: "application/vnd.oasis.opendocument.presentation",
  epub: "application/epub+zip",
  pages: "application/vnd.apple.pages",
  keynote: "application/vnd.apple.keynote",
};

const IMAGE_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

export function fileBaseName(path: string) {
  return path.replaceAll("\\", "/").split("/").pop() || "soubor";
}

export function fileExtension(name: string) {
  const base = name.replaceAll("\\", "/").split("/").pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot === -1 ? "" : base.slice(dot + 1).toLowerCase();
}

export function kindFromFileName(name: string): StudyFileKind | null {
  return KIND_BY_EXTENSION[fileExtension(name)] ?? null;
}

export function isEditableStudyKind(kind: StudyFileKind) {
  return (
    kind === "text" ||
    kind === "markdown" ||
    kind === "html" ||
    kind === "rtf"
  );
}

export function mimeForFile(name: string, kind: StudyFileKind) {
  if (kind === "image") {
    return IMAGE_MIME[fileExtension(name)] ?? "image/png";
  }
  if (kind === "text" && fileExtension(name) === "csv") {
    return "text/csv; charset=utf-8";
  }
  if (kind === "text" && fileExtension(name) === "json") {
    return "application/json; charset=utf-8";
  }
  return MIME_BY_KIND[kind];
}

export function isAllowedStudyFile(file: { name: string; type: string }) {
  if (kindFromFileName(file.name)) {
    return true;
  }

  return /^(application\/(pdf|rtf|epub\+zip|json|vnd\.apple\.(pages|keynote)|x-iwork-pages-sffpages|x-iwork-keynote-sffkey)|text\/(plain|markdown|csv|html|xml|rtf)|image\/(png|jpeg|webp|gif)|application\/vnd\.(openxmlformats|oasis\.opendocument))/i.test(
    file.type,
  );
}

export function kindFromMime(type: string): StudyFileKind | null {
  if (type === "application/pdf") {
    return "pdf";
  }
  if (type.startsWith("image/")) {
    return "image";
  }
  if (type.includes("wordprocessingml")) {
    return "docx";
  }
  if (type.includes("presentationml")) {
    return "pptx";
  }
  if (type.includes("opendocument.text")) {
    return "odt";
  }
  if (type.includes("opendocument.presentation")) {
    return "odp";
  }
  if (type.includes("epub")) {
    return "epub";
  }
  if (type.includes("apple.pages") || type.includes("iwork-pages")) {
    return "pages";
  }
  if (type.includes("apple.keynote") || type.includes("iwork-keynote")) {
    return "keynote";
  }
  if (type === "application/rtf" || type === "text/rtf") {
    return "rtf";
  }
  if (type === "text/html") {
    return "html";
  }
  if (type === "text/markdown") {
    return "markdown";
  }
  if (type.startsWith("text/") || type === "application/json" || type === "application/xml") {
    return "text";
  }
  return null;
}

export function resolveStudyKind(file: { name: string; type: string }) {
  return kindFromFileName(file.name) ?? kindFromMime(file.type);
}

export function bytesMatchKind(bytes: Uint8Array, kind: StudyFileKind) {
  if (kind === "pdf") {
    const sample = bytes.subarray(0, Math.min(bytes.length, 1024));
    for (let i = 0; i < sample.length - 3; i += 1) {
      if (
        sample[i] === 0x25 &&
        sample[i + 1] === 0x50 &&
        sample[i + 2] === 0x44 &&
        sample[i + 3] === 0x46
      ) {
        return true;
      }
    }
    return false;
  }

  if (kind === "image") {
    const png =
      bytes.length >= 4 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47;
    const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const gif =
      bytes.length >= 4 &&
      bytes[0] === 0x47 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x38;
    const webp =
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50;
    return png || jpeg || gif || webp;
  }

  if (kind === "rtf") {
    const head = new TextDecoder("utf-8", { fatal: false }).decode(
      bytes.subarray(0, 6),
    );
    return head.startsWith("{\\rtf");
  }

  if (
    kind === "docx" ||
    kind === "pptx" ||
    kind === "odt" ||
    kind === "odp" ||
    kind === "epub" ||
    kind === "pages" ||
    kind === "keynote"
  ) {
    return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  }

  const sample = bytes.subarray(0, Math.min(bytes.length, 800));
  return !sample.includes(0);
}

export function safeStudyFileName(name: string) {
  const base = name.replaceAll("\\", "/").split("/").pop() || "dokument";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_");
  return cleaned || "dokument";
}

export function titleFromFileName(name: string) {
  const base = name.replaceAll("\\", "/").split("/").pop() || "Dokument";
  return base.replace(/\.[a-z0-9]+$/i, "").replaceAll("_", " ").trim() || "Dokument";
}

export const STUDY_FILE_ACCEPT = [
  ".pdf",
  ".txt",
  ".md",
  ".mdx",
  ".csv",
  ".tsv",
  ".json",
  ".xml",
  ".html",
  ".tex",
  ".rst",
  ".srt",
  ".vtt",
  ".rtf",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".docx",
  ".pptx",
  ".odt",
  ".odp",
  ".epub",
  ".pages",
  ".key",
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/html",
  "text/rtf",
  "application/rtf",
  "application/epub+zip",
  "application/vnd.apple.pages",
  "application/vnd.apple.keynote",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
].join(",");
