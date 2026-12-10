import type {
  DifficultyLevel,
  DistractorExplanations,
  ListeningVisual,
  OptionKey,
  QuestionOption,
  ReadingDocument,
} from "@/lib/schemas";
import type { AccentCode, AudioSegment } from "@/lib/tts/types";
import { withBasePath } from "@/lib/base-path";

export interface StaticBankQuestion {
  id: string;
  externalId: string | null;
  part: number;
  orderInGroup: number | null;
  groupId: string | null;
  difficulty: DifficultyLevel;
  category: string;
  trapType: string | null;
  grammarSlug: string | null;
  prompt: string;
  imageUrl: string | null;
  imageAltFr: string | null;
  accent: AccentCode | null;
  audioScript: AudioSegment[] | null;
  audioCachePath: string | null;
  options: QuestionOption[];
  correctOption: OptionKey;
  explanationFr: string;
  distractorExplanations: DistractorExplanations;
  status: "ACTIVE";
  isVerified: boolean;
  verifiedByModel: string | null;
  targetTimeSec: number;
  source: string;
  reservedMockSlot: number | null;
}

export interface StaticBankGroup {
  id: string;
  part: number;
  title: string;
  groupType: string;
  difficulty: DifficultyLevel;
  accent: AccentCode | null;
  audioScript: AudioSegment[] | null;
  audioCachePath: string | null;
  visual: ListeningVisual | null;
  targetTimeSec: number;
  documents: ReadingDocument[];
  reservedMockSlot: number | null;
  questionIds: string[];
}

export interface StaticVocabWord {
  id: string;
  word: string;
  partOfSpeech: string;
  theme: string;
  level: number;
  translationFr: string;
  definitionEn: string;
  exampleEn: string;
  exampleFr: string;
  toeicTipFr: string | null;
}

export interface StaticGrammarRule {
  heading: string;
  rule: string;
  examples: Array<{ en: string; fr: string; highlight: string }>;
}

export interface StaticGrammarSheet {
  id: string;
  slug: string;
  title: string;
  category: string;
  partFocus: string;
  summaryFr: string;
  rules: StaticGrammarRule[];
  traps950: string[];
}

export interface StaticBank {
  questions: StaticBankQuestion[];
  groups: StaticBankGroup[];
  vocabulary: StaticVocabWord[];
  grammar: StaticGrammarSheet[];
  questionById: Map<string, StaticBankQuestion>;
  groupById: Map<string, StaticBankGroup>;
  vocabById: Map<string, StaticVocabWord>;
  grammarBySlug: Map<string, StaticGrammarSheet>;
}

let cachedPromise: Promise<StaticBank> | null = null;

async function fetchJson<T>(relPath: string): Promise<T> {
  const url = withBasePath(relPath) ?? relPath;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Impossible de charger ${url} (${res.status})`);
  }
  return (await res.json()) as T;
}

export function loadStaticBank(): Promise<StaticBank> {
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    const [rawQuestions, rawGroups, vocabulary, grammar] = await Promise.all([
      fetchJson<StaticBankQuestion[]>("/bank/questions.json"),
      fetchJson<StaticBankGroup[]>("/bank/groups.json"),
      fetchJson<StaticVocabWord[]>("/bank/vocabulary.json"),
      fetchJson<StaticGrammarSheet[]>("/bank/grammar.json"),
    ]);

    const questions = rawQuestions.map((q) => ({
      ...q,
      imageUrl: withBasePath(q.imageUrl),
      audioCachePath: withBasePath(q.audioCachePath),
    }));

    const groups = rawGroups.map((g) => ({
      ...g,
      audioCachePath: withBasePath(g.audioCachePath),
    }));

    return {
      questions,
      groups,
      vocabulary,
      grammar,
      questionById: new Map(questions.map((q) => [q.id, q])),
      groupById: new Map(groups.map((g) => [g.id, g])),
      vocabById: new Map(vocabulary.map((w) => [w.id, w])),
      grammarBySlug: new Map(grammar.map((s) => [s.slug, s])),
    };
  })().catch((err) => {
    cachedPromise = null;
    throw err;
  });

  return cachedPromise;
}
