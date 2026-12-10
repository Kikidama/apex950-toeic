import type {
  DifficultyLevel,
  DistractorExplanations,
  OptionKey,
  QuestionOption,
  QuestionStatus,
} from "@/lib/schemas";
import type { SerializedQuestion, SerializedQuestionGroup } from "@/lib/serializers";
import type { StaticBank, StaticBankGroup, StaticBankQuestion } from "./bank";
import { clampTargetScore, getTargetProfile } from "@/lib/toeic/target-profile";

export const STORAGE_KEY = "apex950_toeic_state_v2";

export interface LocalUserProfile {
  targetScore: number;
  goalConfigured: boolean;
  adaptiveThreshold: number;
  adaptiveMinAttempts: number;
  diagnosticCompletedAt: string | null;
}

export interface LocalSession {
  id: string;
  mode: string;
  title: string;
  partsJson: string;
  strictExamMode: boolean;
  isPartialEstimate: boolean;
  startedAt: string;
  completedAt: string | null;
  durationSec: number;
  totalQuestions: number;
  correctCount: number;
  rawListening: number | null;
  rawReading: number | null;
  scaledListening: number | null;
  scaledReading: number | null;
  totalScore: number | null;
  totalScoreMin: number | null;
  totalScoreMax: number | null;
}

export interface LocalAttempt {
  id: string;
  sessionId: string;
  questionId: string;
  selectedOption: OptionKey | null;
  isCorrect: boolean;
  timeSpentSec: number;
  audioPlaysCount: number;
  flagged: boolean;
  createdAt: string;
}

export interface LocalCategoryPerformance {
  category: string;
  part: number;
  totalAttempts: number;
  correctAttempts: number;
  recentAccuracy: number;
  avgTimeSec: number;
  adaptiveLevel: number;
}

export interface LocalFlashcard {
  id: string;
  type: "ERROR_QUESTION" | "VOCABULARY" | "GRAMMAR";
  questionId: string | null;
  vocabWordId: string | null;
  front: string;
  back: string;
  explanationFr: string | null;
  audioText: string | null;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  nextReviewAt: string;
  lastReviewedAt: string | null;
  createdAt: string;
}

export interface LocalQuestionState {
  attemptCount: number;
  correctCount: number;
  observedAccuracy: number | null;
  observedDifficulty: DifficultyLevel | null;
  status?: QuestionStatus;
  reportedCount?: number;
  lastReportReason?: string | null;
  prompt?: string;
  difficulty?: DifficultyLevel;
  category?: string;
  trapType?: string | null;
  options?: QuestionOption[];
  correctOption?: OptionKey;
  explanationFr?: string;
  distractorExplanations?: DistractorExplanations;
}

export interface LocalAppState {
  version: 1;
  updatedAt: string;
  profile: LocalUserProfile;
  sessions: LocalSession[];
  attempts: LocalAttempt[];
  categoryStats: Record<string, LocalCategoryPerformance>;
  flashcards: LocalFlashcard[];
  questionState: Record<string, LocalQuestionState>;
}

export function createEmptyState(): LocalAppState {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    profile: {
      targetScore: 950,
      goalConfigured: false,
      adaptiveThreshold: 0.85,
      adaptiveMinAttempts: 10,
      diagnosticCompletedAt: null,
    },
    sessions: [],
    attempts: [],
    categoryStats: {},
    flashcards: [],
    questionState: {},
  };
}

const listeners = new Set<() => void>();

export function subscribeLocalState(fn: () => void): () => void {
  listeners.add(fn);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) fn();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(fn);
      window.removeEventListener("storage", onStorage);
    };
  }
  return () => {
    listeners.delete(fn);
  };
}

function notify() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  }
}

export function readLocalState(): LocalAppState {
  if (typeof window === "undefined") return createEmptyState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // Nettoie une éventuelle ancienne clé v1 pour garantir un départ à 0 propre
      try {
        window.localStorage.removeItem("apex950_toeic_state_v1");
      } catch {
        // ignore
      }
      return createEmptyState();
    }
    const parsed = JSON.parse(raw) as Partial<LocalAppState>;
    const base = createEmptyState();
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : base.updatedAt,
      profile: { ...base.profile, ...(parsed.profile ?? {}) },
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      categoryStats:
        parsed.categoryStats && typeof parsed.categoryStats === "object"
          ? parsed.categoryStats
          : {},
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
      questionState:
        parsed.questionState && typeof parsed.questionState === "object"
          ? parsed.questionState
          : {},
    };
  } catch {
    return createEmptyState();
  }
}

export function writeLocalState(next: LocalAppState): void {
  if (typeof window === "undefined") return;
  const payload: LocalAppState = {
    ...next,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  notify();
}

export function updateLocalState(updater: (draft: LocalAppState) => void): LocalAppState {
  const current = readLocalState();
  updater(current);
  writeLocalState(current);
  return current;
}

export function exportProgressBlob(): { filename: string; content: string } {
  const state = readLocalState();
  const stamp = new Date().toISOString().slice(0, 10);
  return {
    filename: `apex950-progression-${stamp}.json`,
    content: JSON.stringify(state, null, 2),
  };
}

export function importProgressJson(rawText: string): {
  sessionsCount: number;
  attemptsCount: number;
  flashcardsCount: number;
} {
  const parsed = JSON.parse(rawText) as Partial<LocalAppState>;
  if (!parsed || typeof parsed !== "object" || parsed.version !== 1) {
    throw new Error("Fichier de sauvegarde invalide (format Apex950 v1 attendu).");
  }
  const base = createEmptyState();
  const merged: LocalAppState = {
    version: 1,
    updatedAt: new Date().toISOString(),
    profile: {
      ...base.profile,
      ...(parsed.profile ?? {}),
      goalConfigured: true,
    },
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
    categoryStats:
      parsed.categoryStats && typeof parsed.categoryStats === "object"
        ? parsed.categoryStats
        : {},
    flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
    questionState:
      parsed.questionState && typeof parsed.questionState === "object"
        ? parsed.questionState
        : {},
  };
  writeLocalState(merged);
  return {
    sessionsCount: merged.sessions.length,
    attemptsCount: merged.attempts.length,
    flashcardsCount: merged.flashcards.length,
  };
}

export function resetLocalProgress(): void {
  writeLocalState(createEmptyState());
}

export function setLocalTargetScore(rawTargetScore: number): LocalAppState {
  const tp = getTargetProfile(clampTargetScore(rawTargetScore));
  return updateLocalState((draft) => {
    draft.profile.targetScore = tp.targetScore;
    draft.profile.goalConfigured = true;
    draft.profile.adaptiveThreshold = tp.adaptiveThreshold;
    // Recalcule immédiatement le palier adaptatif de chaque catégorie existante
    for (const [cat, stat] of Object.entries(draft.categoryStats)) {
      const minAttempts = draft.profile.adaptiveMinAttempts ?? 10;
      if (stat.totalAttempts < minAttempts) {
        stat.adaptiveLevel = tp.consolidatingDiffMin;
      } else if (stat.recentAccuracy >= tp.adaptiveThreshold) {
        stat.adaptiveLevel =
          tp.unlockedDiffMax >= 950 && stat.recentAccuracy >= 0.93
            ? 950
            : tp.unlockedDiffMin;
      } else {
        stat.adaptiveLevel =
          stat.recentAccuracy < Math.max(0.5, tp.adaptiveThreshold - 0.2)
            ? 600
            : tp.consolidatingDiffMin;
      }
      draft.categoryStats[cat] = stat;
    }
  });
}

export function genLocalId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function mergeQuestion(
  base: StaticBankQuestion,
  state: LocalAppState
): SerializedQuestion {
  const qSt = state.questionState[base.id];
  const initialDiff = (qSt?.difficulty ?? base.difficulty) as DifficultyLevel;
  const observedDiff = qSt?.observedDifficulty ?? null;

  return {
    id: base.id,
    externalId: base.externalId,
    part: base.part,
    orderInGroup: base.orderInGroup,
    groupId: base.groupId,
    difficulty: initialDiff,
    observedDifficulty: observedDiff,
    effectiveDifficulty: observedDiff ?? initialDiff,
    attemptCount: qSt?.attemptCount ?? 0,
    correctCount: qSt?.correctCount ?? 0,
    observedAccuracy: qSt?.observedAccuracy ?? null,
    category: qSt?.category ?? base.category,
    trapType: qSt?.trapType !== undefined ? qSt.trapType : base.trapType,
    grammarSlug: base.grammarSlug,
    prompt: qSt?.prompt ?? base.prompt,
    imageUrl: base.imageUrl,
    imageAltFr: base.imageAltFr,
    accent: base.accent,
    audioScript: base.audioScript,
    audioCachePath: base.audioCachePath,
    options: qSt?.options ?? base.options,
    correctOption: qSt?.correctOption ?? base.correctOption,
    explanationFr: qSt?.explanationFr ?? base.explanationFr,
    distractorExplanations: qSt?.distractorExplanations ?? base.distractorExplanations,
    status: qSt?.status ?? base.status,
    isVerified: base.isVerified,
    verifiedByModel: base.verifiedByModel,
    reportedCount: qSt?.reportedCount ?? 0,
    lastReportReason: qSt?.lastReportReason ?? null,
    targetTimeSec: base.targetTimeSec,
    source: base.source,
    reservedMockSlot: base.reservedMockSlot,
  };
}

export function mergeGroup(
  group: StaticBankGroup,
  bank: StaticBank,
  state: LocalAppState,
  onlyActive = true
): SerializedQuestionGroup {
  const questions = group.questionIds
    .map((id) => bank.questionById.get(id))
    .filter((q): q is StaticBankQuestion => Boolean(q))
    .map((q) => mergeQuestion(q, state))
    .filter((q) => (!onlyActive ? true : q.status === "ACTIVE"))
    .sort((a, b) => (a.orderInGroup ?? 0) - (b.orderInGroup ?? 0));

  return {
    id: group.id,
    part: group.part,
    title: group.title,
    groupType: group.groupType,
    difficulty: group.difficulty,
    accent: group.accent,
    audioScript: group.audioScript,
    audioCachePath: group.audioCachePath,
    visual: group.visual,
    targetTimeSec: group.targetTimeSec,
    documents: group.documents,
    reservedMockSlot: group.reservedMockSlot,
    questions,
  };
}
