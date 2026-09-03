"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { saveSourceTextAction } from "@/app/kit/actions";
import { PdfReader } from "@/components/pdf-reader";
import {
  studyActionClass,
  useOptionalStudySession,
} from "@/components/study-session";
import { StudyInline, StudyMarkdown } from "@/components/study-markdown";
import {
  isEditableStudyKind,
  type StudyFileKind,
} from "@/lib/documents/file-types";
import { playSound } from "@/lib/sounds";
import {
  locateAllInSource,
  type SourceMatch,
  type SourcePage,
} from "@/lib/source-locate";
import { cn } from "@/lib/utils";

export function SourcePane({
  documentId,
  kind,
  fileName,
  readOnly = false,
}: {
  documentId: string;
  kind: StudyFileKind;
  fileName: string;
  readOnly?: boolean;
}) {
  const session = useOptionalStudySession();
  const query = session?.query ?? null;
  const queryAt = session?.queryAt ?? 0;
  const paneRef = useRef<HTMLDivElement | null>(null);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [hitCursor, setHitCursor] = useState({ at: 0, index: 0 });
  const [livePages, setLivePages] = useState<SourcePage[] | null>(null);
  const [editing, setEditing] = useState(false);
  const editable = !readOnly && isEditableStudyKind(kind);

  const liveHits = useMemo(
    () => (query && livePages ? locateAllInSource(query, livePages) : []),
    [livePages, query],
  );
  const hits = useMemo(() => {
    if (!query) {
      return [];
    }
    if (liveHits.length > 0) {
      return liveHits;
    }
    return session?.pages ? locateAllInSource(query, session.pages) : [];
  }, [liveHits, query, session]);
  const hitIndex = hitCursor.at === queryAt ? hitCursor.index : 0;
  const hit = hits[hitIndex] ?? null;
  const activePage =
    hitCursor.at === queryAt
      ? (hit?.page ?? page)
      : (hits[0]?.page ?? page);
  const queries = useMemo(() => {
    if (!hit || hit.page !== activePage) {
      return [];
    }
    const match = hit.match.trim();
    return match.length >= 3 ? [match] : [];
  }, [activePage, hit]);
  const onPage = Boolean(hit && hit.page === activePage);
  const live = liveHits.length > 0 && onPage;
  const preferredStart = live && hit ? hit.start : undefined;
  const preferredEnd = live && hit ? hit.end : undefined;
  const coreQuery = onPage && hit?.core.trim() ? hit.core.trim() : undefined;
  const coreStart = live && hit ? hit.coreStart : undefined;
  const coreEnd = live && hit ? hit.coreEnd : undefined;
  const searching = Boolean(query) && livePages === null && session?.pages === null;

  useEffect(() => {
    if (queryAt > 0 && session?.overlaySnap !== "peek") {
      paneRef.current?.focus();
    }
  }, [queryAt, session?.overlaySnap]);

  function goPage(next: number) {
    const total = pageCount || hits.at(-1)?.page || 1;
    if (next < 1 || next > total) {
      return;
    }
    playSound("tick");
    setPage(next);
  }

  function goHit(index: number) {
    const next = hits[index];
    if (!next) {
      return;
    }
    playSound("tick");
    setHitCursor({ at: queryAt, index });
    setPage(next.page);
  }

  const status = searching
    ? "Hledám…"
    : query && !hit
      ? "V souboru to nevidím přesně"
      : hits.length > 1
        ? `${hitIndex + 1}/${hits.length}`
        : null;

  return (
    <div
      ref={paneRef}
      className="absolute inset-0 flex min-h-0 flex-col outline-none"
      data-source-pane=""
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight" || event.key === "PageDown") {
          event.preventDefault();
          event.stopPropagation();
          goPage(activePage + 1);
        }
        if (event.key === "ArrowLeft" || event.key === "PageUp") {
          event.preventDefault();
          event.stopPropagation();
          goPage(activePage - 1);
        }
        if ((event.key === "n" || event.key === "N") && hits.length > 1) {
          event.preventDefault();
          event.stopPropagation();
          goHit((hitIndex + 1) % hits.length);
        }
      }}
    >
      <div className="shrink-0 border-b border-border/70 px-4 py-2.5 md:py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2">
          <p className="min-w-0 max-w-full flex-1 truncate text-sm text-muted-foreground">
            {fileName}
            {pageCount > 1 ? ` · ${activePage} / ${pageCount}` : null}
            {kind === "pdf" && pageCount === 1 ? ` · 1 / 1` : null}
            {status ? ` · ${status}` : null}
          </p>
          <div className="flex min-h-8 shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
            {editable ? (
              <button
                type="button"
                className={cn(studyActionClass, editing && "text-foreground")}
                onClick={() => {
                  playSound("tick");
                  setEditing((value) => !value);
                }}
              >
                {editing ? "Zobrazit" : "Upravit"}
              </button>
            ) : null}
            {pageCount > 1 && !editing ? (
              <>
                <button
                  type="button"
                  className={cn(
                    studyActionClass,
                    activePage <= 1 && "pointer-events-none opacity-40",
                  )}
                  onClick={() => goPage(activePage - 1)}
                >
                  Předchozí
                </button>
                <button
                  type="button"
                  className={cn(
                    studyActionClass,
                    activePage >= pageCount && "pointer-events-none opacity-40",
                  )}
                  onClick={() => goPage(activePage + 1)}
                >
                  Další
                </button>
              </>
            ) : null}
            {hits.length > 1 && !editing ? (
              <button
                type="button"
                className={studyActionClass}
                onClick={() => goHit((hitIndex + 1) % hits.length)}
              >
                Další místo
              </button>
            ) : null}
            {query && !editing ? (
              <button
                type="button"
                onClick={() => session?.clearQuery()}
                className={studyActionClass}
              >
                Celý soubor
              </button>
            ) : null}
          </div>
        </div>
        {query && hit ? (
          <div className="line-clamp-3 md:line-clamp-none">
            <HighlightedExcerpt match={hit} />
          </div>
        ) : null}
      </div>

      <div className="relative min-h-0 flex-1">
        {kind === "pdf" ? (
          <PdfReader
            documentId={documentId}
            queries={queries}
            occurrence={hit && hit.page === activePage ? hit.occurrence : 0}
            queryAt={queryAt}
            page={activePage}
            preferredStart={preferredStart}
            preferredEnd={preferredEnd}
            coreQuery={coreQuery}
            coreStart={coreStart}
            coreEnd={coreEnd}
            onPageCount={setPageCount}
            onLivePages={setLivePages}
          />
        ) : kind === "image" ? (
          <div className="absolute inset-0 overflow-auto p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/files/${documentId}`}
              alt={fileName}
              className="mx-auto max-w-full object-contain"
            />
          </div>
        ) : (
          <SourceTextView
            documentId={documentId}
            kind={kind}
            match={query && !editing ? hit : null}
            page={activePage}
            editing={editing}
            onPageCount={setPageCount}
            onLivePages={setLivePages}
            onSaved={() => setEditing(false)}
          />
        )}
      </div>
    </div>
  );
}

function HighlightedExcerpt({ match }: { match: SourceMatch }) {
  const coreFrom = match.coreStart - match.start;
  const coreTo = match.coreEnd - match.start;
  const inside = coreFrom >= 0 && coreTo <= match.match.length && coreTo > coreFrom;

  if (!inside) {
    return (
      <p className="mt-2 text-sm leading-6">
        {match.before ? <StudyInline>{match.before}</StudyInline> : null}
        <mark className="source-mark source-mark-block">
          <StudyInline>{match.match.trim()}</StudyInline>
        </mark>
        {match.after ? <StudyInline>{match.after}</StudyInline> : null}
      </p>
    );
  }

  const lead = match.match.slice(0, coreFrom);
  const tail = match.match.slice(coreTo);
  const core = match.match.slice(coreFrom, coreTo);

  return (
    <p className="mt-2 text-sm leading-6">
      {match.before ? <StudyInline>{match.before}</StudyInline> : null}
      {lead ? (
        <mark className="source-mark source-mark-block">
          <StudyInline>{lead}</StudyInline>
        </mark>
      ) : null}
      <mark className="source-mark-core source-mark-block">
        <StudyInline>{core}</StudyInline>
      </mark>
      {tail ? (
        <mark className="source-mark source-mark-block">
          <StudyInline>{tail}</StudyInline>
        </mark>
      ) : null}
      {match.after ? <StudyInline>{match.after}</StudyInline> : null}
    </p>
  );
}

function SourceTextView({
  documentId,
  kind,
  match,
  page,
  editing,
  onPageCount,
  onLivePages,
  onSaved,
}: {
  documentId: string;
  kind: StudyFileKind;
  match: SourceMatch | null;
  page: number;
  editing: boolean;
  onPageCount: (count: number) => void;
  onLivePages: (pages: SourcePage[]) => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const [pages, setPages] = useState<SourcePage[] | null>(null);
  const [fullText, setFullText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [reloadKey, setReloadKey] = useState(0);
  const markRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const response = await fetch(`/api/files/${documentId}?pages=1`);
        if (!response.ok) {
          throw new Error("Soubor nejde načíst.");
        }
        const payload = (await response.json()) as { pages?: SourcePage[] };
        const next = payload.pages ?? [];
        if (cancelled) {
          return;
        }
        setPages(next);
        const joined = next.map((item) => item.text).join("\n\n");
        setFullText(joined);
        onPageCount(next.length);
        onLivePages(next);
      } catch (caught) {
        if (!cancelled) {
          setError(
            caught instanceof Error ? caught.message : "Soubor nejde načíst.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [documentId, onLivePages, onPageCount, reloadKey]);

  useEffect(() => {
    markRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [match, pages, page]);

  function saveText(draft: string) {
    startTransition(async () => {
      setSaveError(null);
      const result = await saveSourceTextAction(documentId, draft);
      if (!result.ok) {
        setSaveError(result.message);
        return;
      }
      playSound("copy");
      setFullText(draft);
      setReloadKey((value) => value + 1);
      onSaved();
      router.refresh();
    });
  }

  if (error) {
    return <p className="absolute inset-0 p-4 text-sm text-destructive">{error}</p>;
  }

  if (pages === null) {
    return (
      <p className="absolute inset-0 p-4 text-sm text-muted-foreground">Načítám…</p>
    );
  }

  if (editing) {
    return (
      <SourceTextEditor
        key={`${documentId}:${reloadKey}:${fullText.length}`}
        initialText={fullText}
        pending={pending}
        saveError={saveError}
        onSave={saveText}
      />
    );
  }

  const current =
    pages.find((item) => item.page === page) ?? pages[0] ?? { page: 1, text: "" };
  const text = current.text;
  const start = match && match.page === current.page ? match.start : -1;
  const end = match && match.page === current.page ? match.end : -1;
  const canSlice = start >= 0 && end > start && end <= text.length;

  if (kind === "markdown" && !canSlice) {
    return (
      <div className="absolute inset-0 overflow-auto px-4 py-3">
        <div className="mx-auto max-w-3xl">
          <StudyMarkdown>{text}</StudyMarkdown>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 overflow-auto px-4 py-3">
      <div className="mx-auto max-w-3xl text-sm leading-7">
        {canSlice ? (
          <>
            <StudyInline>{text.slice(0, start)}</StudyInline>
            <mark ref={markRef} className="source-mark source-mark-block">
              <StudyInline>{text.slice(start, end)}</StudyInline>
            </mark>
            <StudyInline>{text.slice(end)}</StudyInline>
          </>
        ) : kind === "markdown" ? (
          <StudyMarkdown>{text}</StudyMarkdown>
        ) : (
          <span className="whitespace-pre-wrap">{text}</span>
        )}
      </div>
    </div>
  );
}

function SourceTextEditor({
  initialText,
  pending,
  saveError,
  onSave,
}: {
  initialText: string;
  pending: boolean;
  saveError: string | null;
  onSave: (text: string) => void;
}) {
  const [draft, setDraft] = useState(initialText);

  return (
    <div className="absolute inset-0 flex min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-border/70 px-4 py-2">
        <button
          type="button"
          className={studyActionClass}
          disabled={pending}
          onClick={() => onSave(draft)}
        >
          {pending ? "Ukládám…" : "Uložit"}
        </button>
        <p className="text-sm text-muted-foreground">
          Po úpravě může být vygenerovaná sada zastaralá.
        </p>
        {saveError ? <p className="text-sm text-destructive">{saveError}</p> : null}
      </div>
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className="min-h-0 flex-1 resize-none border-0 bg-transparent px-4 py-3 font-mono text-sm leading-7 outline-none"
      />
    </div>
  );
}
