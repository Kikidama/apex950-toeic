import { describe, expect, it } from "vitest";
import {
  computeAdaptiveLevel,
  estimateSectionScore,
  estimateTotalScore,
  recalculateObservedDifficulty,
} from "@/lib/toeic/scoring";

describe("TOEIC conservative scoring engine", () => {
  it("estimates full Reading & Listening conservatively with a range", () => {
    const full = estimateTotalScore({
      listeningCorrect: 90,
      listeningTotal: 100,
      readingCorrect: 90,
      readingTotal: 100,
    });

    expect(full.isPartialEstimate).toBe(false);
    expect(full.listening?.central).toBe(450);
    expect(full.reading?.central).toBe(425);
    expect(full.totalCentral).toBe(875);
    expect(full.totalMin).toBeLessThan(full.totalCentral);
    expect(full.totalMax).toBeGreaterThan(full.totalCentral);
    expect(full.disclaimerFr).toContain("ETS ne publie pas");
  });

  it("marks partial sessions as indicative and avoids overclaiming on tiny samples", () => {
    const tinyPerfect = estimateSectionScore("reading", 5, 5);
    expect(tinyPerfect.isPartialEstimate).toBe(true);
    // Bayesian conservative smoothing prevents 5/5 from immediately claiming 495/495
    expect(tinyPerfect.central).toBeLessThan(450);
    expect(tinyPerfect.max - tinyPerfect.min).toBeGreaterThanOrEqual(80);

    const partialTotal = estimateTotalScore({ readingCorrect: 12, readingTotal: 15 });
    expect(partialTotal.isPartialEstimate).toBe(true);
    expect(partialTotal.listening).toBeNull();
    expect(partialTotal.disclaimerFr).toContain("indicative");
  });

  it("caps scores inside valid TOEIC bounds [10, 990]", () => {
    const zero = estimateTotalScore({
      listeningCorrect: 0,
      listeningTotal: 100,
      readingCorrect: 0,
      readingTotal: 100,
    });
    expect(zero.totalMin).toBeGreaterThanOrEqual(10);

    const perfect = estimateTotalScore({
      listeningCorrect: 100,
      listeningTotal: 100,
      readingCorrect: 100,
      readingTotal: 100,
    });
    expect(perfect.totalCentral).toBe(990);
    expect(perfect.totalMax).toBeLessThanOrEqual(990);
  });

  it("does not recalculate observed difficulty before 10 attempts and never lowers on a correct answer", () => {
    // Below 10 attempts: returns null (no premature drop from 900 to 750 after 1 right answer!)
    expect(
      recalculateObservedDifficulty({
        initialDifficulty: 900,
        attemptCount: 1,
        correctCount: 1,
        lastAttemptCorrect: true,
      })
    ).toBeNull();

    expect(
      recalculateObservedDifficulty({
        initialDifficulty: 900,
        attemptCount: 9,
        correctCount: 9,
        lastAttemptCorrect: true,
      })
    ).toBeNull();

    // At 10 attempts with repeated misses: escalates to 950
    expect(
      recalculateObservedDifficulty({
        initialDifficulty: 600,
        attemptCount: 10,
        correctCount: 2,
        lastAttemptCorrect: false,
      })
    ).toBe(950);

    // At 10 attempts with 10/10 on a 900 question: last attempt was correct, so NEVER drops below 900
    expect(
      recalculateObservedDifficulty({
        initialDifficulty: 900,
        previousObservedDifficulty: null,
        attemptCount: 10,
        correctCount: 10,
        lastAttemptCorrect: true,
      })
    ).toBe(900);
  });

  it("enforces at least 10 attempts before promoting a category to difficult (900+)", () => {
    // Even 100% accuracy on 9 attempts stays at 750
    expect(
      computeAdaptiveLevel({ totalAttempts: 9, recentAccuracy: 1.0, minAttempts: 10 })
    ).toBe(750);

    // At 10 attempts with >= 85%, promotes to 900
    expect(
      computeAdaptiveLevel({ totalAttempts: 10, recentAccuracy: 0.85, minAttempts: 10 })
    ).toBe(900);

    // At 15+ attempts with >= 92%, promotes to 950
    expect(
      computeAdaptiveLevel({ totalAttempts: 15, recentAccuracy: 0.93, minAttempts: 10 })
    ).toBe(950);
  });
});
