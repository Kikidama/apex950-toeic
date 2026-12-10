import type { DifficultyLevel } from "@/lib/schemas";

/**
 * Estimation conservatrice du score TOEIC (Listening /495, Reading /495, Total /990).
 *
 * IMPORTANT : ETS ne publie pas de table de conversion officielle unique (l'équating varie
 * selon chaque forme d'examen). Ces courbes sont volontairement CONSERVATRICES (légèrement
 * plus sévères que les grilles optimistes du web) et retournent systématiquement une
 * FOURCHETTE d'incertitude qui s'élargit pour les sessions partielles.
 */

export interface SectionEstimate {
  rawScore: number; // Sur 100 (réel ou extrapolé)
  answeredCount: number;
  central: number; // Estimation conservatrice (arrondie à 5 pts)
  min: number;
  max: number;
  isPartialEstimate: boolean;
}

export interface TotalScoreEstimate {
  listening: SectionEstimate | null;
  reading: SectionEstimate | null;
  totalCentral: number;
  totalMin: number;
  totalMax: number;
  isPartialEstimate: boolean;
  disclaimerFr: string;
}

function roundToFive(value: number): number {
  return Math.round(value / 5) * 5;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Points de contrôle conservateurs pour le Listening (/100 → /495).
 * Même si certaines grilles accordent 495 dès 90–93/100, on reste conservateur (495 à partir de 96/100).
 */
const LISTENING_ANCHORS: Array<[number, number]> = [
  [0, 5],
  [10, 20],
  [20, 55],
  [30, 100],
  [40, 150],
  [50, 205],
  [60, 260],
  [70, 320],
  [75, 350],
  [80, 380],
  [85, 415],
  [90, 450],
  [93, 470],
  [96, 495],
  [100, 495],
];

/**
 * Points de contrôle conservateurs pour le Reading (/100 → /495).
 * Le Reading est historiquement plus sévère au sommet : 495 uniquement à 99–100/100,
 * et chaque erreur au-delà de 90 coûte cher.
 */
const READING_ANCHORS: Array<[number, number]> = [
  [0, 5],
  [10, 15],
  [20, 40],
  [30, 80],
  [40, 125],
  [50, 175],
  [60, 230],
  [70, 290],
  [75, 320],
  [80, 355],
  [85, 390],
  [90, 425],
  [94, 455],
  [97, 475],
  [99, 495],
  [100, 495],
];

function interpolateAnchors(rawOutOf100: number, anchors: Array<[number, number]>): number {
  const raw = clamp(rawOutOf100, 0, 100);
  for (let i = 0; i < anchors.length - 1; i++) {
    const [x0, y0] = anchors[i];
    const [x1, y1] = anchors[i + 1];
    if (raw >= x0 && raw <= x1) {
      const ratio = (raw - x0) / (x1 - x0);
      return roundToFive(clamp(y0 + ratio * (y1 - y0), 5, 495));
    }
  }
  return 495;
}

/**
 * Marge d'incertitude par section (en points sur 495).
 * - Session complète (100 questions) : ±15 pts (variation normale entre formes ETS)
 * - 50–99 questions : ±25 pts
 * - 25–49 questions : ±35 pts
 * - < 25 questions : ±50 pts (extrapolation très indicative)
 */
function sectionHalfMargin(answeredCount: number): number {
  if (answeredCount >= 100) return 15;
  if (answeredCount >= 50) return 25;
  if (answeredCount >= 25) return 35;
  return 50;
}

/**
 * Pénalité conservatrice de lissage bayésien pour les petits échantillons :
 * évite qu'un 5/5 sur 5 questions faciles affiche "495/495".
 * On tire légèrement le taux brut vers une base neutre (0.65) lorsque n < 100.
 */
function conservativeAdjustedRate(correct: number, total: number): number {
  if (total <= 0) return 0;
  if (total >= 100) return correct / total;
  const priorWeight = Math.min(8, Math.max(2, Math.round((100 - total) / 15)));
  const priorMean = 0.68;
  return (correct + priorWeight * priorMean) / (total + priorWeight);
}

export function estimateSectionScore(
  section: "listening" | "reading",
  correctCount: number,
  answeredCount: number
): SectionEstimate {
  const safeTotal = Math.max(1, answeredCount);
  const safeCorrect = clamp(correctCount, 0, safeTotal);
  const isPartial = answeredCount < 100;

  const effectiveRate = isPartial
    ? conservativeAdjustedRate(safeCorrect, safeTotal)
    : safeCorrect / safeTotal;

  const rawOutOf100 = Math.round(effectiveRate * 100);
  const anchors = section === "listening" ? LISTENING_ANCHORS : READING_ANCHORS;
  const central = interpolateAnchors(rawOutOf100, anchors);
  const margin = sectionHalfMargin(answeredCount);

  return {
    rawScore: rawOutOf100,
    answeredCount,
    central,
    min: roundToFive(clamp(central - margin, 5, 495)),
    max: roundToFive(clamp(central + margin, 5, 495)),
    isPartialEstimate: isPartial,
  };
}

export function estimateTotalScore(params: {
  listeningCorrect?: number;
  listeningTotal?: number;
  readingCorrect?: number;
  readingTotal?: number;
}): TotalScoreEstimate {
  const hasListening = (params.listeningTotal ?? 0) > 0;
  const hasReading = (params.readingTotal ?? 0) > 0;

  const listening = hasListening
    ? estimateSectionScore("listening", params.listeningCorrect ?? 0, params.listeningTotal ?? 0)
    : null;
  const reading = hasReading
    ? estimateSectionScore("reading", params.readingCorrect ?? 0, params.readingTotal ?? 0)
    : null;

  let totalCentral = 10;
  let totalMin = 10;
  let totalMax = 10;
  let isPartialEstimate = true;

  if (listening && reading) {
    totalCentral = roundToFive(clamp(listening.central + reading.central, 10, 990));
    totalMin = roundToFive(clamp(listening.min + reading.min, 10, 990));
    totalMax = roundToFive(clamp(listening.max + reading.max, 10, 990));
    isPartialEstimate = listening.isPartialEstimate || reading.isPartialEstimate;
  } else if (reading) {
    // Extrapolation indicative sur la base du Reading seul (doublé de façon conservatrice)
    totalCentral = roundToFive(clamp(reading.central * 2, 10, 990));
    const margin = Math.max(40, (reading.max - reading.min));
    totalMin = roundToFive(clamp(totalCentral - margin, 10, 990));
    totalMax = roundToFive(clamp(totalCentral + margin, 10, 990));
    isPartialEstimate = true;
  } else if (listening) {
    totalCentral = roundToFive(clamp(listening.central * 2, 10, 990));
    const margin = Math.max(40, (listening.max - listening.min));
    totalMin = roundToFive(clamp(totalCentral - margin, 10, 990));
    totalMax = roundToFive(clamp(totalCentral + margin, 10, 990));
    isPartialEstimate = true;
  }

  const disclaimerFr = isPartialEstimate
    ? "Estimation indicative et conservatrice extrapolée d'une session partielle. ETS ne publie pas de table de conversion officielle ; seul un test blanc complet (200 q.) resserre la fourchette."
    : "Estimation conservatrice sur test complet (200 q.). ETS ne publie pas de table de conversion officielle ; la fourchette reflète la variation habituelle entre formes d'examen.";

  return {
    listening,
    reading,
    totalCentral,
    totalMin,
    totalMax,
    isPartialEstimate,
    disclaimerFr,
  };
}

/**
 * Recalcule la difficulté réelle d'une question d'après tes taux de réussite personnels.
 * - Aucun recalcul tant que `attemptCount < minAttempts` (défaut : 10 tentatives).
 * - Une bonne réponse ne fait JAMAIS descendre la difficulté d'une question.
 */
export function recalculateObservedDifficulty(params: {
  initialDifficulty: DifficultyLevel;
  previousObservedDifficulty?: DifficultyLevel | null;
  attemptCount: number;
  correctCount: number;
  lastAttemptCorrect: boolean;
  minAttempts?: number;
}): DifficultyLevel | null {
  const minAttempts = params.minAttempts ?? 10;
  if (params.attemptCount < minAttempts) {
    return null;
  }

  const accuracy = params.correctCount / params.attemptCount;
  let computed: DifficultyLevel;
  if (accuracy <= 0.4) {
    computed = 950;
  } else if (accuracy <= 0.62) {
    computed = 900;
  } else if (accuracy <= 0.82) {
    computed = 750;
  } else {
    computed = 600;
  }

  const currentFloor = params.previousObservedDifficulty ?? params.initialDifficulty;
  if (params.lastAttemptCorrect && computed < currentFloor) {
    return currentFloor;
  }

  return computed;
}

/**
 * Règle adaptative « Objectif 950 » :
 * Exige au moins `minAttempts` tentatives (défaut : 10) avant de monter en niveau difficile.
 */
export function computeAdaptiveLevel(params: {
  totalAttempts: number;
  recentAccuracy: number;
  threshold?: number;
  minAttempts?: number;
}): DifficultyLevel {
  const threshold = params.threshold ?? 0.85;
  const minAttempts = params.minAttempts ?? 10;

  if (params.totalAttempts < minAttempts) {
    return 750;
  }
  if (params.recentAccuracy >= 0.92 && params.totalAttempts >= minAttempts + 5) {
    return 950;
  }
  if (params.recentAccuracy >= threshold) {
    return 900;
  }
  if (params.recentAccuracy < 0.55) {
    return 600;
  }
  return 750;
}
