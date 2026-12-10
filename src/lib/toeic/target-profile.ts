import type { DifficultyLevel } from "@/lib/schemas";

export interface TargetProfile {
  targetScore: number;
  cefr: "B1" | "B2" | "C1";
  tierName: string;
  tierRangeLabel: string;
  sidebarBadge: string;
  /** Seuil de précision récente (0..1) pour débloquer le palier cible */
  adaptiveThreshold: number;
  adaptiveThresholdPct: number;
  /** Plage de difficulté visée quand la catégorie a atteint le seuil */
  unlockedDiffMin: DifficultyLevel;
  unlockedDiffMax: DifficultyLevel;
  /** Plage de difficulté visée pendant la consolidation */
  consolidatingDiffMin: DifficultyLevel;
  consolidatingDiffMax: DifficultyLevel;
  /** Difficulté par défaut suggérée pour les drills rapides depuis le tableau de bord */
  recommendedPracticeDifficulty: "600" | "750" | "900" | "900_PLUS";
  recommendedPracticeLabel: string;
  /** Rythme conseillé en secondes par question */
  part5TargetSec: number;
  part5TotalMinutes: number;
  part7TargetSec: number;
  /** Niveau vocabulaire recommandé dans /vocabulary (700, 850, 950) */
  recommendedVocabLevel: 700 | 850 | 950;
  recommendedVocabLabel: string;
}

/** Correspondance CECR officielle ETS TOEIC L&R : B1 (550–780), B2 (785–940), C1 (945–990) */
export function getCefrForScore(score: number): "B1" | "B2" | "C1" {
  if (score >= 945) return "C1";
  if (score >= 785) return "B2";
  return "B1";
}

export const TARGET_SCORE_PRESETS: Array<{
  score: number;
  cefr: "B1" | "B2" | "C1";
  shortLabel: string;
}> = [
  { score: 600, cefr: getCefrForScore(600), shortLabel: "Bases pro" },
  { score: 700, cefr: getCefrForScore(700), shortLabel: "Intermédiaire+" },
  { score: 750, cefr: getCefrForScore(750), shortLabel: "Opérationnel" },
  { score: 800, cefr: getCefrForScore(800), shortLabel: "Diplôme / Ingé" },
  { score: 850, cefr: getCefrForScore(850), shortLabel: "Avancé" },
  { score: 900, cefr: getCefrForScore(900), shortLabel: "Très avancé" },
  { score: 950, cefr: getCefrForScore(950), shortLabel: "Excellence C1" },
];

export function clampTargetScore(raw: number): number {
  if (!Number.isFinite(raw)) return 950;
  const clamped = Math.max(500, Math.min(990, raw));
  return Math.round(clamped / 5) * 5;
}

export function getTargetProfile(rawScore: number): TargetProfile {
  const targetScore = clampTargetScore(rawScore);
  const cefr = getCefrForScore(targetScore);

  if (targetScore >= 900) {
    return {
      targetScore,
      cefr,
      tierName: "Excellence",
      tierRangeLabel: "900–950",
      sidebarBadge: "900+",
      adaptiveThreshold: 0.85,
      adaptiveThresholdPct: 85,
      unlockedDiffMin: 900,
      unlockedDiffMax: 950,
      consolidatingDiffMin: 750,
      consolidatingDiffMax: 900,
      recommendedPracticeDifficulty: "900_PLUS",
      recommendedPracticeLabel: "Tester les pièges niveau 900+",
      part5TargetSec: 20,
      part5TotalMinutes: 10,
      part7TargetSec: 60,
      recommendedVocabLevel: 950,
      recommendedVocabLabel: "Expert (950)",
    };
  }

  if (targetScore >= 800) {
    return {
      targetScore,
      cefr,
      tierName: "Avancé",
      tierRangeLabel: "900",
      sidebarBadge: "800+",
      adaptiveThreshold: 0.8,
      adaptiveThresholdPct: 80,
      unlockedDiffMin: 900,
      unlockedDiffMax: 900,
      consolidatingDiffMin: 600,
      consolidatingDiffMax: 750,
      recommendedPracticeDifficulty: "900",
      recommendedPracticeLabel: "S'entraîner au palier 900",
      part5TargetSec: 22,
      part5TotalMinutes: 11,
      part7TargetSec: 65,
      recommendedVocabLevel: 850,
      recommendedVocabLabel: "Avancé (850)",
    };
  }

  if (targetScore >= 680) {
    return {
      targetScore,
      cefr,
      tierName: "Opérationnel",
      tierRangeLabel: "750",
      sidebarBadge: "700+",
      adaptiveThreshold: 0.75,
      adaptiveThresholdPct: 75,
      unlockedDiffMin: 750,
      unlockedDiffMax: 750,
      consolidatingDiffMin: 600,
      consolidatingDiffMax: 600,
      recommendedPracticeDifficulty: "750",
      recommendedPracticeLabel: "S'entraîner au palier 750",
      part5TargetSec: 25,
      part5TotalMinutes: 13,
      part7TargetSec: 70,
      recommendedVocabLevel: 700,
      recommendedVocabLabel: "Essentiel (700)",
    };
  }

  return {
    targetScore,
    cefr,
    tierName: "Fondamentaux",
    tierRangeLabel: "600–750",
    sidebarBadge: "600+",
    adaptiveThreshold: 0.7,
    adaptiveThresholdPct: 70,
    unlockedDiffMin: 750,
    unlockedDiffMax: 750,
    consolidatingDiffMin: 600,
    consolidatingDiffMax: 600,
    recommendedPracticeDifficulty: "600",
    recommendedPracticeLabel: "Consolider les bases niveau 600",
    part5TargetSec: 30,
    part5TotalMinutes: 15,
    part7TargetSec: 75,
    recommendedVocabLevel: 700,
    recommendedVocabLabel: "Essentiel (700)",
  };
}
