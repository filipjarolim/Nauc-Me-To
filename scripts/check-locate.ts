import { readFile } from "node:fs/promises";
import path from "node:path";

import { extractStudyPages } from "../src/lib/documents/extract";
import { locateAllInSource, sourceQueryForQuestion } from "../src/lib/source-locate";

type StoredDocument = {
  id: string;
  title: string;
  file_path: string;
};

type StoredKit = {
  document_id: string;
  quiz_data: Array<{
    id: string;
    question: string;
    explanation: string;
    options: string[];
    correctIndex: number;
    sourceQuote?: string;
  }>;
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
  let hit = 0;

  for (const document of documents) {
    if (only && document.id !== only) {
      continue;
    }
    const kit = kits.find((item) => item.document_id === document.id);
    if (!kit?.quiz_data?.length || !document.file_path.endsWith(".pdf")) {
      continue;
    }

    const bytes = await readFile(
      path.join(root, ".data/study-docs", document.file_path),
    );
    const pages = await extractStudyPages(new Uint8Array(bytes), "pdf");

    console.log(`\n=== ${document.title} (${pages.length} str.)`);

    for (const [index, question] of kit.quiz_data.entries()) {
      asked += 1;
      const query = sourceQueryForQuestion(question);
      const found = locateAllInSource(query, pages);
      const best = found[0];
      if (!best) {
        console.log(`  ${index + 1}. MISS  ${JSON.stringify(query.split("\n")[0])}`);
        continue;
      }
      hit += 1;
      console.log(`  ${index + 1}. str.${best.page}  ot.: ${JSON.stringify(question.question)}`);
      console.log(`       citace: ${JSON.stringify(question.sourceQuote ?? "-")}`);
      console.log(`       jadro: ${JSON.stringify(best.core)}`);
      console.log(`       veta : ${JSON.stringify(best.match)}`);
    }
  }

  console.log(`\n${hit}/${asked} otazek naslo misto v souboru`);
}

void main();
