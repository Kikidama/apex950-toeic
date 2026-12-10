import type {
  DifficultyLevel,
  DistractorExplanations,
  ListeningVisual,
  OptionKey,
  QuestionOption,
  QuestionStatus,
  ReadingDocument,
} from "@/lib/schemas";
import type { AccentCode, AudioSegment } from "@/lib/tts/types";

export interface SerializedQuestion {
  id: string;
  externalId: string | null;
  part: number;
  orderInGroup: number | null;
  groupId: string | null;
  difficulty: DifficultyLevel;
  observedDifficulty: DifficultyLevel | null;
  effectiveDifficulty: DifficultyLevel;
  attemptCount: number;
  correctCount: number;
  observedAccuracy: number | null;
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
  status: QuestionStatus;
  isVerified: boolean;
  verifiedByModel: string | null;
  reportedCount: number;
  lastReportReason: string | null;
  targetTimeSec: number;
  source: string;
  reservedMockSlot: number | null;
}

export interface SerializedQuestionGroup {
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
  reservedMockSlot?: number | null;
  questions: SerializedQuestion[];
}
