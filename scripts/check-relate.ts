import { readFile } from "node:fs/promises";
import path from "node:path";

import { enrichStoredQuestions } from "../src/lib/study-enrich";
import { relateQuestion } from "../src/lib/study-relate";
import { extractStudyVisuals } from "../src/lib/visuals";
import type { QuizQuestion } from "../src/types/database";

type StoredDocument = {
  id: string;
  title: string;
};

type StoredKit = {
  document_id: string;
  cheat_sheet: string;
  quiz_data: QuizQuestion[];
};

const root = process.cwd();
const only = process.argv[2];

async function main() {
  const documents = JSON.parse(
    await readFile(path.join(root, ".data/documents.json"), "utf8"),
  ) as StoredDocument[];
  const kits = JSON.parse(
    await readFile(path.join(root, ".data/exam_kits.json"), "utf8"),
  ) as StoredKit[];

  let asked = 0;
  let withHeading = 0;
  let withVisual = 0;
  let weak = 0;

  for (const document of documents) {
    if (only && document.id !== only) {
      continue;
    }
    const kit = kits.find((item) => item.document_id === document.id);
    if (!kit?.quiz_data?.length || !kit.cheat_sheet?.trim()) {
      continue;
    }

    const visuals = extractStudyVisuals(kit.cheat_sheet);
    const questions = enrichStoredQuestions(kit.cheat_sheet, kit.quiz_data);

    console.log(`\n=== ${document.title} (${visuals.length} schémat)`);

    for (const [index, question] of questions.entries()) {
      asked += 1;
      const relate = relateQuestion(question, kit.cheat_sheet, visuals);
      if (relate.heading) {
        withHeading += 1;
      }
      if (relate.visualId) {
        withVisual += 1;
      }
      if (!relate.heading) {
        weak += 1;
      }

      console.log(`  ${index + 1}. ot.: ${JSON.stringify(question.question.slice(0, 72))}`);
      console.log(
        `       odpověď: ${JSON.stringify(question.options[question.correctIndex]?.slice(0, 72) ?? "-")}`,
      );
      console.log(`       tahák: ${relate.heading?.title ?? "MISS"}`);
      console.log(`       schéma: ${relate.visualId ?? "-"}`);
      console.log(`       topic: ${question.topicSlug ?? "-"}`);
    }
  }

  console.log(
    `\n${withHeading}/${asked} otázek má tahák · ${withVisual}/${asked} má schéma · ${weak} bez taháku`,
  );

  if (weak > Math.max(2, Math.floor(asked * 0.08))) {
    process.exitCode = 1;
  }
}

void main();
