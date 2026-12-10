import type { DifficultyLevel } from "@/lib/schemas";
import { getTargetProfile } from "./target-profile";

export type AdaptiveStatus = "CALIBRATING" | "CONSOLIDATING" | "UNLOCKED_950";

export interface CategoryReadiness {
  category: string;
  part: number;
  totalAttempts: number;
  recentAccuracy: number; // 0..1
  avgTimeSec: number;
  adaptiveLevel: DifficultyLevel;
  status: AdaptiveStatus;
  attemptsRemainingToQualify: number;
  targetDifficultyMin: DifficultyLevel;
  targetDifficultyMax: DifficultyLevel;
}

export function evaluateCategoryReadiness(
  input: {
    category: string;
    part: number;
    totalAttempts: number;
    recentAccuracy: number;
    avgTimeSec: number;
  },
  config: { minAttempts?: number; threshold?: number; targetScore?: number } = {}
): CategoryReadiness {
  const profile = getTargetProfile(config.targetScore ?? 950);
  const minAttempts = config.minAttempts ?? 10;
  const threshold = config.threshold ?? profile.adaptiveThreshold;

  if (input.totalAttempts < minAttempts) {
    return {
      ...input,
      adaptiveLevel: profile.consolidatingDiffMin,
      status: "CALIBRATING",
      attemptsRemainingToQualify: minAttempts - input.totalAttempts,
      targetDifficultyMin: profile.consolidatingDiffMin,
      targetDifficultyMax: profile.consolidatingDiffMax,
    };
  }

  if (input.recentAccuracy >= threshold) {
    const level: DifficultyLevel =
      profile.unlockedDiffMax >= 950 && input.recentAccuracy >= 0.93
        ? 950
        : profile.unlockedDiffMin;
    return {
      ...input,
      adaptiveLevel: level,
      status: "UNLOCKED_950",
      attemptsRemainingToQualify: 0,
      targetDifficultyMin: profile.unlockedDiffMin,
      targetDifficultyMax: profile.unlockedDiffMax,
    };
  }

  const fallbackLevel: DifficultyLevel =
    input.recentAccuracy < Math.max(0.5, threshold - 0.2)
      ? 600
      : profile.consolidatingDiffMin;

  return {
    ...input,
    adaptiveLevel: fallbackLevel,
    status: "CONSOLIDATING",
    attemptsRemainingToQualify: 0,
    targetDifficultyMin: fallbackLevel,
    targetDifficultyMax: profile.consolidatingDiffMax,
  };
}

export interface AdaptiveCandidate {
  id: string;
  category: string;
  difficulty: number;
  observedDifficulty: number | null;
  attemptCount: number;
}

/**
 * Sélectionne les meilleures questions d'entraînement (hors tests blancs réservés)
 * adaptées au palier de chaque catégorie et à l'objectif cible de l'utilisateur.
 */
export function selectAdaptiveCandidates<T extends AdaptiveCandidate>(
  candidates: T[],
  readinessByCategory: Map<string, CategoryReadiness>,
  limit: number,
  preferHighLevelWhenEmpty = true,
  targetScore = 950
): T[] {
  const profile = getTargetProfile(targetScore);

  const scored = candidates.map((q) => {
    const effDiff = q.observedDifficulty ?? q.difficulty;
    const cat = readinessByCategory.get(q.category);
    let fitScore = 0;

    if (cat?.status === "UNLOCKED_950") {
      fitScore =
        effDiff >= cat.targetDifficultyMin && effDiff <= cat.targetDifficultyMax
          ? 100
          : effDiff >= cat.targetDifficultyMin
            ? 85
            : 25;
    } else if (cat?.status === "CONSOLIDATING") {
      fitScore =
        effDiff >= cat.targetDifficultyMin && effDiff <= cat.targetDifficultyMax
          ? 95
          : 40;
    } else if (cat?.status === "CALIBRATING") {
      fitScore =
        effDiff >= cat.targetDifficultyMin && effDiff <= cat.targetDifficultyMax
          ? 85
          : 55;
    } else {
      // Aucun historique encore sur la catégorie : aligné sur l'objectif cible
      const minPref = preferHighLevelWhenEmpty
        ? profile.unlockedDiffMin
        : profile.consolidatingDiffMin;
      const maxPref = profile.unlockedDiffMax;
      fitScore = effDiff >= minPref && effDiff <= maxPref ? 90 : effDiff <= maxPref ? 65 : 35;
    }

    const freshnessBonus = Math.max(0, 30 - q.attemptCount * 8);
    const jitter = Math.random() * 12;

    return { q, score: fitScore + freshnessBonus + jitter };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.min(limit, scored.length)).map((s) => s.q);
}
