import { cheatSheetHeadings } from "@/lib/math-markdown";
import { relateQuestion } from "@/lib/study-relate";
import { extractStudyVisuals } from "@/lib/visuals";
import type { GeneratedExamKit } from "@/lib/ai/schema";

export function enrichExamKit(kit: GeneratedExamKit): GeneratedExamKit {
  const headings = cheatSheetHeadings(kit.cheatSheet);
  const headingIds = new Set(headings.map((heading) => heading.id));
  const visuals = extractStudyVisuals(kit.cheatSheet);

  const questions = kit.questions.map((question) => {
    const topicSlug =
      question.topicSlug && headingIds.has(question.topicSlug)
        ? question.topicSlug
        : relateQuestion(
            {
              ...question,
              topicSlug: undefined,
            },
            kit.cheatSheet,
            visuals,
          ).heading?.id;

    return {
      ...question,
      topicSlug: topicSlug || undefined,
    };
  });

  return {
    cheatSheet: kit.cheatSheet,
    questions,
    flashcards: kit.flashcards ?? [],
  };
}

export function enrichStoredQuestions(
  cheatSheet: string,
  questions: GeneratedExamKit["questions"],
) {
  return enrichExamKit({ cheatSheet, questions, flashcards: [] }).questions;
}
