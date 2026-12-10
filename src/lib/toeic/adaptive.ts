import type { DifficultyLevel } from "@/lib/schemas";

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
}

export function evaluateCategoryReadiness(
  input: {
    category: string;
    part: number;
    totalAttempts: number;
    recentAccuracy: number;
    avgTimeSec: number;
  },
  config: { minAttempts?: number; threshold?: number } = {}
): CategoryReadiness {
  const minAttempts = config.minAttempts ?? 10;
  const threshold = config.threshold ?? 0.85;

  if (input.totalAttempts < minAttempts) {
    return {
      ...input,
      adaptiveLevel: 750,
      status: "CALIBRATING",
      attemptsRemainingToQualify: minAttempts - input.totalAttempts,
      targetDifficultyMin: 750,
    };
  }

  if (input.recentAccuracy >= threshold) {
    const level: DifficultyLevel = input.recentAccuracy >= 0.93 ? 950 : 900;
    return {
      ...input,
      adaptiveLevel: level,
      status: "UNLOCKED_950",
      attemptsRemainingToQualify: 0,
      targetDifficultyMin: 900,
    };
  }

  return {
    ...input,
    adaptiveLevel: input.recentAccuracy < 0.65 ? 600 : 750,
    status: "CONSOLIDATING",
    attemptsRemainingToQualify: 0,
    targetDifficultyMin: input.recentAccuracy < 0.65 ? 600 : 750,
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
 * adaptées au palier de chaque catégorie.
 */
export function selectAdaptiveCandidates<T extends AdaptiveCandidate>(
  candidates: T[],
  readinessByCategory: Map<string, CategoryReadiness>,
  limit: number,
  preferHighLevelWhenEmpty = true
): T[] {
  const scored = candidates.map((q) => {
    const effDiff = q.observedDifficulty ?? q.difficulty;
    const cat = readinessByCategory.get(q.category);
    let fitScore = 0;

    if (cat?.status === "UNLOCKED_950") {
      fitScore = effDiff >= 900 ? 100 : 20;
    } else if (cat?.status === "CONSOLIDATING") {
      fitScore = effDiff >= 750 && effDiff <= 900 ? 95 : 40;
    } else if (cat?.status === "CALIBRATING") {
      fitScore = effDiff >= 750 ? 85 : 60;
    } else {
      // Aucune historique encore sur la catégorie
      fitScore = preferHighLevelWhenEmpty ? (effDiff >= 900 ? 90 : 50) : 70;
    }

    // Favorise les questions jamais ou peu vues
    const freshnessBonus = Math.max(0, 30 - q.attemptCount * 8);
    // Léger bruit déterministe/aléatoire pour la variété
    const jitter = Math.random() * 12;

    return { q, score: fitScore + freshnessBonus + jitter };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.min(limit, scored.length)).map((s) => s.q);
}
