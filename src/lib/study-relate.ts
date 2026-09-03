import { cheatSheetHeadings, headingId } from "@/lib/math-markdown";
import { formulaSnippetsFromQuery, sourceQueryForQuestion } from "@/lib/source-locate";
import { studyPlainText, studySearchWords } from "@/lib/study-text";
import {
  visualAnchorId,
  visualSearchText,
  type StudyVisual,
} from "@/lib/visuals";
import type { QuizQuestion } from "@/types/database";

const VISUAL_HINTS: Partial<Record<StudyVisual["type"], RegExp>> = {
  linear: /lineár|linearn|y\s*=\s*ax\s*\+\s*b|rostouc|klesaj|konstantn|monoton/,
  quadratic: /kvadrat|parabola|ax\^2|ax2|vrchol|vertex/,
  inverse: /nepřím|neprima|úměr|umer|y\s*=\s*k\s*\/\s*x/,
  rational: /lomen|racion|cx\s*\+\s*d|asymptot|hyperbol/,
  triangle: /trojúhel|trojuhel|sinov|kosin|heron|pythagor|vnitřních úhl/,
  circle: /kružnic|kruznic|2\\pi|\\pi r|poloměr|polomer|kruhov|úsek|sektor/,
};

function overlapScore(left: string[], right: string[]) {
  if (left.length === 0 || right.length === 0) {
    return 0;
  }
  let score = 0;
  for (const word of left) {
    if (right.some((item) => item === word || item.includes(word) || word.includes(item))) {
      score += 1;
    }
  }
  return score;
}

function compactForm(text: string) {
  return studyPlainText(text).replace(/\s+/g, "");
}

function formulaOverlap(left: string, right: string) {
  const compactLeft = compactForm(left);
  const compactRight = compactForm(right);
  if (!compactLeft || !compactRight) {
    return 0;
  }

  let score = 0;
  for (const snippet of formulaSnippetsFromQuery(left)) {
    if (snippet.length >= 3 && compactRight.includes(snippet)) {
      score += 2 + Math.min(snippet.length, 16) * 0.15;
    }
  }
  for (const snippet of formulaSnippetsFromQuery(right)) {
    if (snippet.length >= 3 && compactLeft.includes(snippet)) {
      score += 1.5;
    }
  }
  return score;
}

function sectionText(markdown: string, heading: { title: string; id: string }) {
  const sections = markdown.replaceAll("\\n", "\n").split(/^(?=#{2,3}\s)/m);
  return (
    sections.find((block) =>
      new RegExp(
        `^#{2,3}\\s+${heading.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`,
        "m",
      ).test(block),
    ) ?? heading.title
  );
}

export function relatedHeading(
  text: string,
  markdown: string,
  weights?: { answer?: string; explanation?: string; question?: string },
) {
  const headings = cheatSheetHeadings(markdown);
  if (headings.length === 0) {
    return null;
  }

  const answerWords = studySearchWords(weights?.answer ?? text);
  const explanationWords = studySearchWords(weights?.explanation ?? "");
  const questionWords = studySearchWords(weights?.question ?? text);
  const formulaText = [weights?.answer, weights?.explanation, text]
    .filter(Boolean)
    .join("\n");

  let best: { title: string; id: string } | null = null;
  let bestScore = 0;

  for (const heading of headings) {
    const section = sectionText(markdown, heading);
    const titleWords = studySearchWords(heading.title);
    const bodyWords = studySearchWords(section);
    const titleScore = overlapScore(titleWords, answerWords) * 5;
    const answerScore = overlapScore(bodyWords, answerWords) * 4;
    const explanationScore = overlapScore(bodyWords, explanationWords) * 1.5;
    const questionScore = overlapScore(bodyWords, questionWords) * 0.8;
    const formulaScore = formulaOverlap(formulaText, section) * 2;
    const answerPlain = studyPlainText(weights?.answer ?? "");
    const vectorAnswer = /u_?i|vektor|→/.test(answerPlain);
    const vectorBoost =
      vectorAnswer && /vektor/i.test(heading.title) ? 6 : 0;
    const score =
      titleScore +
      answerScore +
      explanationScore +
      questionScore +
      formulaScore +
      vectorBoost;

    if (score > bestScore) {
      best = heading;
      bestScore = score;
    }
  }

  return bestScore > 0.8 ? best : null;
}

export function relatedVisualId(
  text: string,
  visuals: StudyVisual[],
  focus?: { answer?: string; explanation?: string },
) {
  const haystack = [focus?.answer, focus?.explanation, text]
    .filter(Boolean)
    .join("\n");
  const value = studyPlainText(haystack).toLowerCase();
  const words = studySearchWords(haystack);
  let bestId: string | null = null;
  let bestScore = 0;

  for (const [index, visual] of visuals.entries()) {
    const hint = VISUAL_HINTS[visual.type];
    const noteWords = studySearchWords(visualSearchText(visual));
    const hintBoost = hint?.test(value) ? 5 : 0;
    const wordScore = overlapScore(noteWords, words) * 1.5;
    const formulaScore = formulaOverlap(haystack, visualSearchText(visual));
    const score = hintBoost + wordScore + formulaScore;

    if (hintBoost === 0 && wordScore < 1.5) {
      continue;
    }

    if (score > bestScore) {
      bestId = visualAnchorId(visual, index);
      bestScore = score;
    }
  }

  return bestScore > 0.5 ? bestId : null;
}

export type StudyRelate = {
  sourceQuery: string;
  heading: { title: string; id: string } | null;
  visualId: string | null;
};

export function relateQuestion(
  question: QuizQuestion,
  cheatSheet: string,
  visuals: StudyVisual[] = [],
): StudyRelate {
  const sourceQuery = sourceQueryForQuestion(question);
  const answer = question.options[question.correctIndex]?.trim() ?? "";
  const weights = {
    answer,
    explanation: question.explanation,
    question: question.question,
  };

  let heading: { title: string; id: string } | null = null;
  if (question.topicSlug) {
    const headings = cheatSheetHeadings(cheatSheet);
    heading = headings.find((item) => item.id === question.topicSlug) ?? null;
  }
  if (!heading) {
    heading = relatedHeading(
      `${answer}\n${question.explanation}\n${question.question}`,
      cheatSheet,
      weights,
    );
  }

  const visualId =
    visuals.length > 0
      ? relatedVisualId(
          `${question.question} ${question.explanation}`,
          visuals,
          { answer, explanation: question.explanation },
        )
      : null;

  return { sourceQuery, heading, visualId };
}

export function topicSlugFromTitle(title: string) {
  return headingId(title);
}
