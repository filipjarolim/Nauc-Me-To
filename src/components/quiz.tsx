"use client";

import { useEffect, useMemo, useState } from "react";

import { StudyJumps, useOptionalStudySession } from "@/components/study-session";
import { StudyInline, StudyMarkdown } from "@/components/study-markdown";
import { Button } from "@/components/ui/button";
import { playSound } from "@/lib/sounds";
import { relateQuestion } from "@/lib/study-relate";
import { cn } from "@/lib/utils";
import type { StudyVisual } from "@/lib/visuals";
import type { QuizQuestion } from "@/types/database";

const LETTERS = ["A", "B", "C", "D"] as const;

export function Quiz({
  questions,
  cheatSheet,
  visuals = [],
}: {
  questions: QuizQuestion[];
  cheatSheet: string;
  visuals?: StudyVisual[];
}) {
  const session = useOptionalStudySession();
  const active =
    !session || (session.compact ? session.primary === "quiz" : session.paneOpen("quiz"));
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [showScore, setShowScore] = useState(false);
  const [answers, setAnswers] = useState<Array<number | null>>(
    () => questions.map(() => null),
  );

  const total = questions.length;
  const question = questions[index];
  const answeredCount = answers.filter((answer) => answer !== null).length;
  const score = answers.reduce<number>((sum, answer, answerIndex) => {
    return answer === questions[answerIndex]?.correctIndex ? sum + 1 : sum;
  }, 0);
  const progress = total === 0 ? 0 : answeredCount / total;
  const wrong = questions
    .map((item, itemIndex) => ({ item, itemIndex }))
    .filter(({ item, itemIndex }) => {
      const answer = answers[itemIndex];
      return answer !== null && answer !== item.correctIndex;
    });

  const relate = useMemo(
    () => (question ? relateQuestion(question, cheatSheet, visuals) : null),
    [cheatSheet, question, visuals],
  );
  const sourceQuery = relate?.sourceQuery ?? "";
  const heading = relate?.heading ?? null;
  const visualId = relate?.visualId ?? null;

  function pickOption(optionIndex: number) {
    if (!question || selected !== null) {
      return;
    }

    playSound(optionIndex === question.correctIndex ? "correct" : "wrong");
    setSelected(optionIndex);
    setAnswers((current) => {
      const next = [...current];
      next[index] = optionIndex;
      return next;
    });
  }

  function goTo(nextIndex: number) {
    if (nextIndex < 0 || nextIndex >= total) {
      return;
    }
    setIndex(nextIndex);
    setSelected(answers[nextIndex]);
    setShowScore(false);
  }

  function goNext() {
    if (index >= total - 1) {
      playSound("success");
      setShowScore(true);
      return;
    }

    playSound("tick");
    goTo(index + 1);
  }

  function restart(onlyWrong = false) {
    playSound("tap");
    if (onlyWrong && wrong.length > 0) {
      const keep = answers.map((answer, answerIndex) => {
        const item = questions[answerIndex];
        return answer !== null && item && answer === item.correctIndex
          ? answer
          : null;
      });
      const first = keep.findIndex((answer) => answer === null);
      setAnswers(keep);
      setIndex(first === -1 ? 0 : first);
      setSelected(null);
      setShowScore(false);
      return;
    }

    setIndex(0);
    setSelected(null);
    setShowScore(false);
    setAnswers(questions.map(() => null));
  }

  const syncStudy = session?.syncStudy;
  const peekSource = session?.peekSource;

  useEffect(() => {
    if (selected === null || showScore || !sourceQuery || !syncStudy) {
      return;
    }
    syncStudy(sourceQuery, heading?.id ?? null, visualId);
    peekSource?.();
  }, [heading?.id, peekSource, question?.id, selected, showScore, sourceQuery, syncStudy, visualId]);

  useEffect(() => {
    if (!active) {
      return;
    }

    function onKey(event: KeyboardEvent) {
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const focused = document.activeElement;
      const inPane = (node: EventTarget | null, pane: string) =>
        node instanceof HTMLElement && node.closest(`[data-study-pane="${pane}"]`);

      if (
        inPane(event.target, "source") ||
        inPane(focused, "source") ||
        (session?.paneOpen("quiz") &&
          (inPane(event.target, "sheet") ||
            inPane(event.target, "figures") ||
            inPane(focused, "sheet") ||
            inPane(focused, "figures")))
      ) {
        return;
      }

      const fromDigit = ["1", "2", "3", "4"].indexOf(event.key);
      const fromLetter = ["a", "b", "c", "d", "A", "B", "C", "D"].indexOf(
        event.key,
      );

      if (selected === null && !showScore) {
        if (fromDigit !== -1) {
          event.preventDefault();
          pickOption(fromDigit);
          return;
        }
        if (fromLetter !== -1) {
          event.preventDefault();
          pickOption(fromLetter % 4);
          return;
        }
      }

      if (selected !== null && !showScore && session) {
        if (event.key === "m" || event.key === "M") {
          event.preventDefault();
          session.openSource(sourceQuery);
          return;
        }
        if ((event.key === "t" || event.key === "T") && heading) {
          event.preventDefault();
          session.openSheet(heading.id, sourceQuery);
          return;
        }
        if ((event.key === "s" || event.key === "S") && visualId && session.hasVisuals) {
          event.preventDefault();
          session.openFigures(visualId, sourceQuery);
          return;
        }
      }

      if (
        (event.key === "Enter" || event.key === "ArrowRight") &&
        selected !== null &&
        !showScore
      ) {
        event.preventDefault();
        goNext();
        return;
      }

      if (event.key === "ArrowLeft" && !showScore) {
        event.preventDefault();
        playSound("tick");
        goTo(index - 1);
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, heading, index, selected, session, showScore, sourceQuery, visualId, answers]);

  if (total === 0 || !question) {
    return <p className="text-sm text-muted-foreground">Žádné otázky.</p>;
  }

  if (showScore) {
    return (
      <div className="fx-in grid gap-6">
        <p className="font-heading text-3xl tracking-tight">
          {score} / {total}
        </p>
        <p className="text-sm text-muted-foreground">
          {score === total
            ? "Všechno sedí."
            : wrong.length === 1
              ? "Jedna chyba — otevři ji a dohledej to v materiálu."
              : `${wrong.length} chyby. Projdi je, ať zůstanou.`}
        </p>

        {wrong.length > 0 ? (
          <ul className="grid gap-2">
            {wrong.map(({ item, itemIndex }) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    playSound("tick");
                    goTo(itemIndex);
                  }}
                  className="w-full rounded-md border px-4 py-3 text-left text-sm leading-6 transition-colors hover:border-foreground/35"
                >
                  <span className="text-muted-foreground">{itemIndex + 1} · </span>
                  <StudyInline>{item.question}</StudyInline>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="flex flex-wrap gap-4">
          {wrong.length > 0 ? (
            <Button type="button" onClick={() => restart(true)}>
              Jen chyby
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={() => restart(false)}>
            Znovu
          </Button>
        </div>
      </div>
    );
  }

  const revealed = selected !== null;
  const shortcuts = [
    session?.available ? "M materiál" : null,
    heading ? "T tahák" : null,
    visualId && session?.hasVisuals ? "S schéma" : null,
  ].filter(Boolean);

  return (
    <div className="grid min-w-0 gap-6">
      <div className="grid gap-3">
        <div className="flex items-baseline justify-between gap-3 text-sm text-muted-foreground">
          <p>
            {index + 1} / {total}
            {answeredCount > 0 ? ` · ${score} správně` : null}
          </p>
          <p className="hidden sm:block">
            {revealed && shortcuts.length > 0
              ? `${shortcuts.join(" · ")} · Enter další`
              : "1–4 vybere · Enter další"}
          </p>
        </div>
        <div className="h-0.5 overflow-hidden rounded-full bg-border">
          <div
            className="h-0.5 origin-left rounded-full bg-foreground transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {questions.map((item, itemIndex) => {
            const answer = answers[itemIndex];
            const current = itemIndex === index;
            const state =
              answer === null
                ? "empty"
                : answer === item.correctIndex
                  ? "ok"
                  : "bad";

            return (
              <button
                key={item.id}
                type="button"
                aria-label={`Otázka ${itemIndex + 1}`}
                onClick={() => {
                  playSound("tick");
                  goTo(itemIndex);
                }}
                className={cn(
                  "h-2 w-2 rounded-full transition-colors",
                  current && "ring-1 ring-foreground ring-offset-2 ring-offset-background",
                  state === "empty" && "bg-border",
                  state === "ok" && "bg-foreground",
                  state === "bad" && "bg-destructive",
                )}
              />
            );
          })}
        </div>
      </div>

      <div key={question.id} className="fx-in grid gap-6">
        <div className="font-heading text-[1.45rem] leading-snug tracking-tight md:text-2xl">
          <StudyMarkdown className="study-md-compact study-md-heading">
            {question.question}
          </StudyMarkdown>
        </div>

        <div className="grid gap-2">
          {question.options.map((option, optionIndex) => {
            const isSelected = selected === optionIndex;
            const isCorrect = optionIndex === question.correctIndex;

            return (
              <button
                key={`${question.id}-${optionIndex}`}
                type="button"
                disabled={revealed}
                onClick={() => pickOption(optionIndex)}
                className={cn(
                  "grid w-full grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-3 rounded-md border bg-card px-4 py-3.5 text-left text-[0.95rem] leading-6 transition-[border-color,background-color,transform] duration-200 md:py-3",
                  !revealed && "hover:border-foreground/35 active:scale-[0.995]",
                  revealed && isCorrect && "fx-correct border-foreground/50 bg-foreground/[0.04]",
                  revealed &&
                    isSelected &&
                    !isCorrect &&
                    "fx-wrong border-destructive/40 bg-destructive/5",
                )}
              >
                <span className="mt-0.5 text-sm text-muted-foreground">
                  {LETTERS[optionIndex]}
                </span>
                <StudyInline>{option}</StudyInline>
              </button>
            );
          })}
        </div>

        {revealed ? (
            <div className="fx-in grid gap-4">
              <StudyInline className="text-sm leading-6 text-muted-foreground">
                {question.explanation}
              </StudyInline>
              <div className="grid gap-4 md:contents">
                <StudyJumps
                  query={sourceQuery}
                  relateFrom={`${question.options[question.correctIndex]} ${question.explanation}`}
                  markdown={cheatSheet}
                  visuals={visuals}
                  headingId={heading?.id ?? null}
                  visualId={visualId}
                />
                <div
                  className={cn(
                    "sticky z-10 -mx-4 border-t border-border/60 bg-background/95 px-4 py-3 backdrop-blur-md md:static md:z-auto md:mx-0 md:border-0 md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none",
                    session?.compact && session.overlay
                      ? "bottom-[min(42dvh,22rem)]"
                      : "bottom-0",
                  )}
                >
                  <Button type="button" onClick={goNext}>
                    {index === total - 1 ? "Souhrn" : "Další"}
                  </Button>
                </div>
              </div>
            </div>
        ) : null}
      </div>
    </div>
  );
}
