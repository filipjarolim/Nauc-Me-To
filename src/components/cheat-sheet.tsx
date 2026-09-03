"use client";

import { useEffect, useRef, useState, useTransition, type MouseEvent } from "react";
import { useRouter } from "next/navigation";

import { saveCheatSheetAction } from "@/app/kit/actions";
import {
  studyActionClass,
  useOptionalStudySession,
} from "@/components/study-session";
import { StudyInline, StudyMarkdown } from "@/components/study-markdown";
import { cheatSheetHeadings } from "@/lib/math-markdown";
import { playSound } from "@/lib/sounds";
import { queryLooksInText } from "@/lib/source-locate";
import { cn } from "@/lib/utils";

function katexSource(node: Element) {
  return (
    node.querySelector("annotation")?.textContent?.trim() ||
    node.textContent?.trim() ||
    ""
  );
}

function clearHits(root: HTMLElement) {
  root.querySelectorAll(".study-hit").forEach((node) => {
    node.classList.remove("study-hit", "study-hit-now");
  });
}

export function CheatSheet({
  markdown,
  documentId,
  readOnly = false,
}: {
  markdown: string;
  documentId?: string;
  readOnly?: boolean;
}) {
  const session = useOptionalStudySession();
  const router = useRouter();
  const articleRef = useRef<HTMLElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(markdown);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const headings = cheatSheetHeadings(editing ? draft : markdown);
  const query = session?.query ?? null;
  const queryAt = session?.queryAt ?? 0;
  const focusId = session?.focusId ?? null;
  const canEdit = Boolean(documentId) && !readOnly;

  async function copySheet() {
    await navigator.clipboard.writeText(editing ? draft : markdown);
    playSound("copy");
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  function jumpHeading(id: string, title: string) {
    if (session) {
      session.openSheet(id, title);
      return;
    }
    playSound("tick");
    document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function onSheetClick(event: MouseEvent<HTMLElement>) {
    if (!session?.available || editing) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    if (target.closest("button, a")) {
      return;
    }

    const katex = target.closest(".katex");
    if (katex instanceof HTMLElement) {
      const tex = katexSource(katex);
      const around =
        katex.closest("p, li, h2, h3, td")?.textContent?.trim() ?? tex;
      const queryText = tex && around && tex !== around ? `${tex}\n${around}` : around || tex;
      if (queryText.length >= 3) {
        event.preventDefault();
        session.openSource(queryText);
        clearHits(event.currentTarget);
        katex.classList.add("study-hit", "study-hit-now");
      }
      return;
    }

    const heading = target.closest("h2, h3");
    if (heading instanceof HTMLElement && heading.id) {
      session.openSheet(heading.id, heading.textContent ?? "");
    }
  }

  function saveEdits() {
    if (!documentId) {
      return;
    }
    startTransition(async () => {
      setError(null);
      const result = await saveCheatSheetAction(documentId, draft);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      playSound("copy");
      setEditing(false);
      router.refresh();
    });
  }

  useEffect(() => {
    const root = articleRef.current;
    if (!root || editing) {
      return;
    }

    clearHits(root);
    if (!query) {
      return;
    }

    const ranked: Array<{ node: HTMLElement; score: number }> = [];
    for (const node of root.querySelectorAll<HTMLElement>("h2, h3, .katex")) {
      const text = node.classList.contains("katex")
        ? katexSource(node)
        : node.textContent ?? "";
      const score = queryLooksInText(query, text);
      if (score >= 2.2) {
        ranked.push({ node, score });
      }
    }

    ranked.sort((left, right) => right.score - left.score);
    const hits = ranked.slice(0, 6);
    for (const hit of hits) {
      hit.node.classList.add("study-hit");
    }

    const focused = focusId ? document.getElementById(focusId) : null;
    if (focused) {
      focused.classList.add("study-hit");
    }

    const now = focused ?? hits[0]?.node;
    if (now) {
      now.classList.add("study-hit-now");
      now.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [editing, focusId, query, queryAt]);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
        <button
          type="button"
          className={studyActionClass}
          onClick={() => void copySheet()}
        >
          {copied ? "Zkopírováno" : "Kopírovat"}
        </button>
        <button
          type="button"
          className={studyActionClass}
          onClick={() => {
            playSound("tap");
            window.print();
          }}
        >
          Tisk
        </button>
        {canEdit ? (
          editing ? (
            <>
              <button
                type="button"
                className={studyActionClass}
                disabled={pending}
                onClick={() => saveEdits()}
              >
                {pending ? "Ukládám…" : "Uložit"}
              </button>
              <button
                type="button"
                className={studyActionClass}
                disabled={pending}
                onClick={() => {
                  setDraft(markdown);
                  setEditing(false);
                  setError(null);
                }}
              >
                Zrušit
              </button>
            </>
          ) : (
            <button
              type="button"
              className={studyActionClass}
              onClick={() => {
                playSound("tick");
                setDraft(markdown);
                setError(null);
                setEditing(true);
              }}
            >
              Upravit
            </button>
          )
        ) : null}
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {!editing && headings.length > 1 ? (
        <nav className="flex flex-wrap gap-x-4 gap-y-1 print:hidden">
          {headings.map((heading) => (
            <button
              key={heading.id}
              type="button"
              onClick={() => jumpHeading(heading.id, heading.title)}
              className={cn(
                studyActionClass,
                session?.focusId === heading.id && "text-foreground",
              )}
            >
              <StudyInline>{heading.title}</StudyInline>
            </button>
          ))}
        </nav>
      ) : null}

      {editing ? (
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="min-h-[min(70vh,36rem)] w-full resize-y rounded-md border border-border/80 bg-transparent px-3 py-2.5 font-mono text-sm leading-6 outline-none focus:border-foreground/40 print:hidden"
        />
      ) : (
        <article
          ref={articleRef}
          id="cheat-sheet-print"
          className="study-sheet prose prose-neutral max-w-none prose-headings:scroll-mt-24 prose-headings:font-heading prose-headings:font-normal prose-headings:tracking-tight dark:prose-invert"
          onClick={onSheetClick}
        >
          <StudyMarkdown>{markdown}</StudyMarkdown>
        </article>
      )}
    </div>
  );
}
