import { z } from "zod";

export const FlashcardSchema = z.object({
  id: z.number(),
  front: z.string().min(2),
  back: z.string().min(2),
  sourceQuote: z.string().max(220).optional(),
});

export const FlashcardsOnlySchema = z.object({
  flashcards: z.array(FlashcardSchema).min(8).max(16),
});

export const EXAM_KIT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["cheatSheet", "questions", "flashcards"],
  properties: {
    cheatSheet: { type: "string" },
    questions: {
      type: "array",
      minItems: 10,
      maxItems: 10,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "id",
          "question",
          "options",
          "correctIndex",
          "explanation",
          "sourceQuote",
          "topic",
        ],
        properties: {
          id: { type: "number" },
          question: { type: "string" },
          options: {
            type: "array",
            items: { type: "string" },
            minItems: 4,
            maxItems: 4,
          },
          correctIndex: { type: "number" },
          explanation: { type: "string" },
          sourceQuote: { type: "string" },
          topic: { type: "string" },
        },
      },
    },
    flashcards: {
      type: "array",
      minItems: 8,
      maxItems: 16,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "front", "back"],
        properties: {
          id: { type: "number" },
          front: { type: "string" },
          back: { type: "string" },
          sourceQuote: { type: "string" },
        },
      },
    },
  },
} as const;

export const ExamKitSchema = z.object({
  cheatSheet: z
    .string()
    .min(40)
    .describe(
      "Markdown text containing high-yield exam summary, definitions, key formulas and bullet points.",
    ),
  questions: z
    .array(
      z.object({
        id: z.number(),
        question: z.string().min(8),
        options: z.array(z.string().min(1)).length(4),
        correctIndex: z.number().min(0).max(3),
        explanation: z
          .string()
          .min(8)
          .describe("Why this is correct and why other options are wrong."),
        sourceQuote: z.string().max(220).optional(),
        topic: z.string().max(80).optional(),
        topicSlug: z.string().max(64).optional(),
      }),
    )
    .min(8)
    .max(15),
  flashcards: z.array(FlashcardSchema).max(16).default([]),
});

export type GeneratedExamKit = z.infer<typeof ExamKitSchema>;
export type GeneratedFlashcards = z.infer<typeof FlashcardsOnlySchema>;
