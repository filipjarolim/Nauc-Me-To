"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { saveDocumentNotesAction } from "@/app/kit/actions";
import { DragGhost, DragHandle } from "@/components/drag-handle";
import {
  studyActionClass,
  useOptionalStudySession,
} from "@/components/study-session";
import { StudyMarkdown } from "@/components/study-markdown";
import { useArm } from "@/hooks/use-arm";
import { usePointerDrag } from "@/hooks/use-pointer-drag";
import {
  createNoteId,
  isNoteTextFile,
  notesFromTextFiles,
  parseStudyNotes,
  serializeStudyNotes,
  type StudyNote,
} from "@/lib/notes";
import {
  placeByClientY,
  sameIds,
} from "@/lib/pointer-drop";
import { playSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";

function asNotes(raw: string): StudyNote[] {
  const parsed = parseStudyNotes(raw);
  if (parsed.length > 0) {
    return parsed;
  }
  return [{ id: "draft", body: "" }];
}

export function NotesPane({
  documentId,
  initialNotes,
  readOnly = false,
}: {
  documentId: string;
  initialNotes: string;
  readOnly?: boolean;
}) {
  const session = useOptionalStudySession();
  const [notes, setNotes] = useState<StudyNote[]>(() => asNotes(initialNotes));
  const [preview, setPreview] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const [dropOver, setDropOver] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPoint, setDragPoint] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();
  const savedRef = useRef(serializeStudyNotes(parseStudyNotes(initialNotes)));
  const timerRef = useRef<number | null>(null);
  const focusRef = useRef<string | null>(null);

  useEffect(() => {
    const incoming = serializeStudyNotes(parseStudyNotes(initialNotes));
    if (incoming === savedRef.current) {
      return;
    }
    setNotes(asNotes(initialNotes));
    savedRef.current = incoming;
  }, [initialNotes]);

  useEffect(() => {
    if (readOnly) {
      return;
    }
    const serialized = serializeStudyNotes(notes);
    if (serialized === savedRef.current) {
      return;
    }

    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }

    timerRef.current = window.setTimeout(() => {
      startTransition(async () => {
        setStatus("saving");
        setError(null);
        const result = await saveDocumentNotesAction(documentId, serialized);
        if (!result.ok) {
          setStatus("error");
          setError(result.message);
          return;
        }
        savedRef.current = serialized;
        setStatus("saved");
        playSound("copy");
        window.setTimeout(() => setStatus("idle"), 1400);
      });
    }, 700);

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [documentId, notes, readOnly]);

  useEffect(() => {
    if (!focusRef.current) {
      return;
    }
    const node = document.querySelector<HTMLTextAreaElement>(
      `[data-note-id="${focusRef.current}"] textarea`,
    );
    node?.focus();
    focusRef.current = null;
  }, [notes]);

  const label =
    status === "saving" || pending
      ? "Ukládám…"
      : status === "saved"
        ? "Uloženo"
        : status === "error"
          ? (error ?? "Chyba")
          : "Poznámky";

  const hasContent = notes.some((note) => note.body.trim());
  const shown = readOnly
    ? notes.filter((note) => note.body.trim())
    : notes;

  function updateNote(id: string, body: string) {
    setNotes((current) =>
      current.map((note) => (note.id === id ? { ...note, body } : note)),
    );
  }

  function addNote(body = "") {
    const id = createNoteId();
    focusRef.current = id;
    setNotes((current) => [...current, { id, body }]);
    playSound("tap");
  }

  function removeNote(id: string) {
    setNotes((current) => {
      const next = current.filter((note) => note.id !== id);
      if (next.length === 0) {
        return [{ id: "draft", body: "" }];
      }
      return next;
    });
    playSound("tick");
  }

  async function importFiles(files: File[]) {
    const textFiles = files.filter(isNoteTextFile);
    if (textFiles.length === 0) {
      setError("Přetáhni text nebo Markdown.");
      playSound("wrong");
      return;
    }
    const chunks = await notesFromTextFiles(textFiles);
    setNotes((current) => {
      const filled = current.filter((note) => note.body.trim());
      return [
        ...filled,
        ...chunks
          .filter((chunk) => chunk.trim())
          .map((chunk) => ({ id: createNoteId(), body: chunk.trim() })),
      ];
    });
    playSound("drop");
  }

  return (
    <div
      className={cn(
        "flex h-full min-h-0 flex-col",
        dropOver && "bg-muted/40",
      )}
      onDragEnter={(event) => {
        if (readOnly || ![...event.dataTransfer.types].includes("Files")) {
          return;
        }
        event.preventDefault();
        setDropOver(true);
      }}
      onDragOver={(event) => {
        if (readOnly) {
          return;
        }
        event.preventDefault();
        setDropOver(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node)) {
          return;
        }
        setDropOver(false);
      }}
      onDrop={(event) => {
        if (readOnly) {
          return;
        }
        event.preventDefault();
        setDropOver(false);
        void importFiles([...event.dataTransfer.files]);
      }}
    >
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-border/70 px-4 py-2.5">
        <p className="text-sm text-muted-foreground">{label}</p>
        {!readOnly ? (
          <>
            <button
              type="button"
              className={cn(studyActionClass, preview && "text-foreground")}
              onClick={() => {
                playSound("tick");
                setPreview((value) => !value);
              }}
            >
              {preview ? "Upravit" : "Náhled"}
            </button>
            <button
              type="button"
              className={studyActionClass}
              onClick={() => addNote()}
            >
              Nová
            </button>
          </>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-auto px-4 py-3">
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">Zatím žádné poznámky.</p>
        ) : (
          <div className="grid gap-3">
            {shown.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                preview={preview || readOnly}
                readOnly={readOnly}
                dragging={draggingId === note.id}
                canDrag={!readOnly && shown.length > 1}
                onChange={(body) => updateNote(note.id, body)}
                onFocus={() => session?.showPane("notes")}
                onDelete={() => removeNote(note.id)}
                onDragStart={() => {
                  setDraggingId(note.id);
                  document.documentElement.dataset.examkitDrag = "note";
                  playSound("tick");
                }}
                onDragMove={(x, y) => {
                  setDragPoint({ x, y });
                  setNotes((current) => {
                    const next = placeByClientY(
                      current,
                      (item) => item.id,
                      note.id,
                      y,
                      (id) => `[data-note-id="${id}"]`,
                    );
                    return sameIds(current, next, (item) => item.id)
                      ? current
                      : next;
                  });
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragPoint(null);
                  delete document.documentElement.dataset.examkitDrag;
                }}
                onDragCancel={() => {
                  setDraggingId(null);
                  setDragPoint(null);
                  delete document.documentElement.dataset.examkitDrag;
                }}
              />
            ))}
          </div>
        )}
        {dropOver && !readOnly ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Pusť sem text nebo Markdown — přidá se jako poznámka.
          </p>
        ) : null}
        {!readOnly && !hasContent && shown.length === 1 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Můžeš přetáhnout .md / .txt, nebo přidat další poznámku.
          </p>
        ) : null}
      </div>
      {draggingId && dragPoint ? (
        <DragGhost x={dragPoint.x} y={dragPoint.y}>
          {shown.find((note) => note.id === draggingId)?.body.trim().split("\n")[0] ||
            "Poznámka"}
        </DragGhost>
      ) : null}
    </div>
  );
}

function NoteCard({
  note,
  preview,
  readOnly,
  dragging,
  canDrag,
  onChange,
  onFocus,
  onDelete,
  onDragStart,
  onDragMove,
  onDragEnd,
  onDragCancel,
}: {
  note: StudyNote;
  preview: boolean;
  readOnly: boolean;
  dragging: boolean;
  canDrag: boolean;
  onChange: (body: string) => void;
  onFocus: () => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDragMove: (x: number, y: number) => void;
  onDragEnd: (x: number, y: number) => void;
  onDragCancel: () => void;
}) {
  const { armed, arm, reset } = useArm();
  const handleDrag = usePointerDrag({ disabled: !canDrag, immediate: true });
  const bind = handleDrag.bind<HTMLButtonElement>({
    onStart: onDragStart,
    onMove: onDragMove,
    onEnd: onDragEnd,
    onCancel: onDragCancel,
  });

  return (
    <article
      data-note-id={note.id}
      className={cn(
        "rounded-md border border-border/80 transition-[opacity,border-color,background-color] duration-200",
        dragging && "opacity-35",
      )}
    >
      {!readOnly ? (
        <div className="flex items-center justify-between gap-2 px-1.5 py-0.5">
          <DragHandle
            disabled={!canDrag}
            label="Přesunout poznámku"
            onPointerDown={bind.onPointerDown}
            onPointerMove={bind.onPointerMove}
            onPointerUp={bind.onPointerUp}
            onPointerCancel={bind.onPointerCancel}
            onClickCapture={bind.onClickCapture}
          />
          <button
            type="button"
            className={cn(
              studyActionClass,
              "mr-2",
              armed && "text-destructive",
            )}
            onClick={() => {
              if (!note.body.trim()) {
                onDelete();
                return;
              }
              if (!armed) {
                playSound("tick");
                arm();
                return;
              }
              reset();
              onDelete();
            }}
          >
            {armed ? "Opravdu smazat?" : "Smazat"}
          </button>
        </div>
      ) : null}

      <div className="px-3 pb-3">
        {preview ? (
          note.body.trim() ? (
            <div className="prose prose-neutral max-w-none dark:prose-invert">
              <StudyMarkdown>{note.body}</StudyMarkdown>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Prázdná poznámka.</p>
          )
        ) : (
          <textarea
            value={note.body}
            onChange={(event) => onChange(event.target.value)}
            onFocus={onFocus}
            placeholder="Piš si poznámky v Markdownu…"
            className="min-h-36 w-full resize-y bg-transparent py-1 font-mono text-sm leading-6 outline-none"
          />
        )}
      </div>
    </article>
  );
}

