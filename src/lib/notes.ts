export type StudyNote = {
  id: string;
  body: string;
};

const PREFIX = "<!--examkit-notes:1-->";

export function createNoteId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function parseStudyNotes(raw: string): StudyNote[] {
  const text = raw ?? "";
  const trimmed = text.trim();
  if (!trimmed) {
    return [];
  }

  if (trimmed.startsWith(PREFIX)) {
    try {
      const parsed = JSON.parse(trimmed.slice(PREFIX.length).trim()) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.flatMap((item) => {
          if (
            !item ||
            typeof item !== "object" ||
            typeof (item as StudyNote).id !== "string" ||
            typeof (item as StudyNote).body !== "string"
          ) {
            return [];
          }
          return [
            {
              id: (item as StudyNote).id,
              body: (item as StudyNote).body,
            },
          ];
        });
      }
    } catch {
      return [{ id: "legacy", body: text }];
    }
  }

  return [{ id: "legacy", body: text }];
}

export function serializeStudyNotes(notes: StudyNote[]): string {
  const items = notes
    .map((note) => ({
      id: note.id,
      body: note.body,
    }))
    .filter((note) => note.body.trim());

  if (items.length === 0) {
    return "";
  }

  if (items.length === 1) {
    return items[0].body;
  }

  return `${PREFIX}\n${JSON.stringify(items)}`;
}

export function notesFromTextFiles(files: File[]): Promise<string[]> {
  return Promise.all(
    files.map(async (file) => {
      const text = await file.text();
      return text.replace(/^\uFEFF/, "");
    }),
  );
}

export function isNoteTextFile(file: File) {
  const name = file.name.toLowerCase();
  if (/\.(md|mdx|markdown|txt|text|tex|rst)$/i.test(name)) {
    return true;
  }
  return file.type.startsWith("text/") || file.type === "application/json";
}
