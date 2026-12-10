export type Sm2Quality = 0 | 3 | 4 | 5;

export interface Sm2CardState {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
}

export interface Sm2NextState extends Sm2CardState {
  nextReviewAt: Date;
}

export const SM2_MIN_EASE_FACTOR = 1.3;

/**
 * Implémentation pure et déterministe de l'algorithme SM-2 :
 * - 0 (À revoir / Oublié) : reset répétitions à 0, intervalle = 1 j, lapses + 1, EF baisse de 0.20 (min 1.3)
 * - 3 (Difficile) : progression prudente (1 j → 3 j → round(intervalle * 1.2)), EF - 0.14
 * - 4 (Bien) : courbe SM-2 standard (1 j → 6 j → round(intervalle * EF))
 * - 5 (Facile) : progression accélérée (2 j → 6 j → round(intervalle * EF * 1.3)), EF + 0.10
 */
export function computeNextSm2State(
  card: Sm2CardState,
  quality: Sm2Quality,
  now: Date = new Date()
): Sm2NextState {
  const prevEf = Math.max(SM2_MIN_EASE_FACTOR, card.easeFactor || 2.5);
  const prevInterval = Math.max(0, card.intervalDays || 0);
  const prevReps = Math.max(0, card.repetitions || 0);
  const prevLapses = Math.max(0, card.lapses || 0);

  let easeFactor = prevEf;
  let intervalDays = 1;
  let repetitions = prevReps;
  let lapses = prevLapses;

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
    lapses = prevLapses + 1;
    easeFactor = Math.max(SM2_MIN_EASE_FACTOR, Number((prevEf - 0.2).toFixed(2)));
  } else {
    repetitions = prevReps + 1;
    if (quality === 3) {
      easeFactor = Math.max(SM2_MIN_EASE_FACTOR, Number((prevEf - 0.14).toFixed(2)));
      if (repetitions === 1) intervalDays = 1;
      else if (repetitions === 2) intervalDays = 3;
      else intervalDays = Math.max(prevInterval + 1, Math.round(prevInterval * 1.2));
    } else if (quality === 4) {
      // Formule SM-2 pour q = 4 : EF' = EF + (0.1 - 1 * (0.08 + 1 * 0.02)) = EF
      easeFactor = Number(prevEf.toFixed(2));
      if (repetitions === 1) intervalDays = 1;
      else if (repetitions === 2) intervalDays = 6;
      else intervalDays = Math.max(prevInterval + 1, Math.round(prevInterval * easeFactor));
    } else {
      // q = 5 (Facile)
      easeFactor = Number((prevEf + 0.1).toFixed(2));
      if (repetitions === 1) intervalDays = 2;
      else if (repetitions === 2) intervalDays = 6;
      else intervalDays = Math.max(prevInterval + 2, Math.round(prevInterval * easeFactor * 1.3));
    }
  }

  const nextReviewAt = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);
  return {
    easeFactor,
    intervalDays,
    repetitions,
    lapses,
    nextReviewAt,
  };
}

export function formatIntervalFr(days: number): string {
  if (days <= 1) return "1 j";
  if (days < 30) return `${days} j`;
  const months = Math.round(days / 30);
  return `${months} mois`;
}

export function previewSm2Intervals(card: Sm2CardState): Record<Sm2Quality, string> {
  return {
    0: formatIntervalFr(computeNextSm2State(card, 0).intervalDays),
    3: formatIntervalFr(computeNextSm2State(card, 3).intervalDays),
    4: formatIntervalFr(computeNextSm2State(card, 4).intervalDays),
    5: formatIntervalFr(computeNextSm2State(card, 5).intervalDays),
  };
}
