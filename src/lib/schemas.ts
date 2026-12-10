import { z } from "zod";

export const OptionKeySchema = z.enum(["A", "B", "C", "D"]);
export type OptionKey = z.infer<typeof OptionKeySchema>;

export const DifficultyLevelSchema = z.union([
  z.literal(600),
  z.literal(750),
  z.literal(900),
  z.literal(950),
]);
export type DifficultyLevel = z.infer<typeof DifficultyLevelSchema>;

export const QuestionStatusSchema = z.enum(["ACTIVE", "DISABLED", "FLAGGED"]);
export type QuestionStatus = z.infer<typeof QuestionStatusSchema>;

export const QuestionOptionSchema = z.object({
  key: OptionKeySchema,
  text: z.string().min(1),
});
export type QuestionOption = z.infer<typeof QuestionOptionSchema>;

export const DistractorExplanationsSchema = z.record(OptionKeySchema, z.string().min(1));
export type DistractorExplanations = z.infer<typeof DistractorExplanationsSchema>;

export const SeedPart5QuestionSchema = z
  .object({
    externalId: z.string().min(3),
    part: z.literal(5),
    difficulty: DifficultyLevelSchema,
    category: z.string().min(2),
    trapType: z.string().optional().nullable(),
    grammarSlug: z.string().optional().nullable(),
    prompt: z.string().min(10).includes("_____"),
    options: z.array(QuestionOptionSchema).length(4),
    correctOption: OptionKeySchema,
    explanationFr: z.string().min(20),
    distractorExplanations: z.object({
      A: z.string().min(5),
      B: z.string().min(5),
      C: z.string().min(5),
      D: z.string().min(5),
    }),
    targetTimeSec: z.number().int().min(10).max(60).default(20),
  })
  .refine(
    (q) => {
      const keys = q.options.map((o) => o.key);
      return ["A", "B", "C", "D"].every((k) => keys.includes(k as OptionKey));
    },
    { message: "Part 5 questions must contain options A, B, C, and D." }
  );

export type SeedPart5Question = z.infer<typeof SeedPart5QuestionSchema>;

export const CreateSessionSchema = z.object({
  mode: z
    .enum([
      "PART_PRACTICE",
      "DIAGNOSTIC",
      "FULL_MOCK",
      "MODE_950",
      "SPEED_DRILL",
      "WEAKNESS_DRILL",
    ])
    .default("PART_PRACTICE"),
  title: z.string().min(1).max(120).optional(),
  parts: z.array(z.number().int().min(1).max(7)).min(1),
  strictExamMode: z.boolean().default(false),
  limit: z.number().int().min(1).max(200).default(15),
  difficulty: z.union([DifficultyLevelSchema, z.literal("ALL"), z.literal("900_PLUS")]).default("ALL"),
  category: z.string().optional(),
});

export const SubmitAttemptSchema = z.object({
  sessionId: z.string().min(1),
  questionId: z.string().min(1),
  selectedOption: OptionKeySchema.nullable(),
  timeSpentSec: z.number().int().min(0).max(3600),
  audioPlaysCount: z.number().int().min(0).default(0),
  flagged: z.boolean().default(false),
});

export const ReadingDocTypeSchema = z.enum([
  "EMAIL",
  "MEMO",
  "NOTICE",
  "ARTICLE",
  "INVOICE",
  "CHAT",
  "FORM",
  "SCHEDULE",
  "WEB_PAGE",
  "LETTER",
]);
export type ReadingDocType = z.infer<typeof ReadingDocTypeSchema>;

export const ReadingDocumentSchema = z.object({
  docType: ReadingDocTypeSchema,
  label: z.string().min(1), // ex: "Document 1 — Email"
  title: z.string().min(1),
  metadata: z.record(z.string(), z.string()).optional(), // From, To, Date, Subject, Invoice #, etc.
  body: z.string().min(20),
});
export type ReadingDocument = z.infer<typeof ReadingDocumentSchema>;

export const GroupQuestionItemSchema = z
  .object({
    externalId: z.string().min(3),
    orderInGroup: z.number().int().min(1).max(6),
    difficulty: DifficultyLevelSchema,
    category: z.string().min(2),
    trapType: z.string().optional().nullable(),
    grammarSlug: z.string().optional().nullable(),
    prompt: z.string().min(5),
    options: z.array(QuestionOptionSchema).length(4),
    correctOption: OptionKeySchema,
    explanationFr: z.string().min(15),
    distractorExplanations: z.object({
      A: z.string().min(5),
      B: z.string().min(5),
      C: z.string().min(5),
      D: z.string().min(5),
    }),
    targetTimeSec: z.number().int().min(15).max(120).default(45),
  })
  .refine(
    (q) => {
      const keys = q.options.map((o) => o.key);
      return ["A", "B", "C", "D"].every((k) => keys.includes(k as OptionKey));
    },
    { message: "Reading group questions must contain options A, B, C, and D." }
  );

export type GroupQuestionItem = z.infer<typeof GroupQuestionItemSchema>;

export const SeedReadingGroupSchema = z.object({
  externalGroupId: z.string().min(3),
  part: z.union([z.literal(6), z.literal(7)]),
  title: z.string().min(3),
  groupType: z.enum(["CLOZE_TEXT", "SINGLE_DOC", "DOUBLE_DOC", "TRIPLE_DOC"]),
  difficulty: DifficultyLevelSchema,
  targetTimeSec: z.number().int().min(60).max(600),
  documents: z.array(ReadingDocumentSchema).min(1).max(3),
  questions: z.array(GroupQuestionItemSchema).min(2).max(5),
});
export type SeedReadingGroup = z.infer<typeof SeedReadingGroupSchema>;

export const ListeningVisualSchema = z.object({
  title: z.string().min(2),
  visualType: z.enum(["TABLE", "SCHEDULE", "MAP_DIRECTORY", "RECEIPT", "CHART"]),
  subtitle: z.string().optional(),
  headers: z.array(z.string()).min(2),
  rows: z.array(z.array(z.string())).min(2),
  footnote: z.string().optional(),
});
export type ListeningVisual = z.infer<typeof ListeningVisualSchema>;

export const PatchQuestionSchema = z.object({
  action: z.enum(["edit", "report", "toggle_status"]).default("edit"),
  prompt: z.string().min(5).optional(),
  difficulty: DifficultyLevelSchema.optional(),
  category: z.string().min(2).optional(),
  trapType: z.string().nullable().optional(),
  options: z.array(QuestionOptionSchema).min(3).max(4).optional(),
  correctOption: OptionKeySchema.optional(),
  explanationFr: z.string().min(10).optional(),
  distractorExplanations: z.record(z.string(), z.string()).optional(),
  status: QuestionStatusSchema.optional(),
  reportReason: z.string().min(3).max(500).optional(),
});
