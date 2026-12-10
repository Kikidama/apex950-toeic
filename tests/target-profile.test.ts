import { describe, expect, it } from "vitest";
import { clampTargetScore, getTargetProfile } from "@/lib/toeic/target-profile";
import { evaluateCategoryReadiness, selectAdaptiveCandidates } from "@/lib/toeic/adaptive";

describe("Dynamic TOEIC target-score profile & adaptive scaling", () => {
  it("clamps and rounds target score to valid TOEIC multiples of 5 between 500 and 990", () => {
    expect(clampTargetScore(300)).toBe(500);
    expect(clampTargetScore(1050)).toBe(990);
    expect(clampTargetScore(783)).toBe(785);
    expect(clampTargetScore(850)).toBe(850);
  });

  it("adapts thresholds, difficulty bands, pace, and vocab level across goal tiers", () => {
    const p600 = getTargetProfile(600);
    expect(p600.adaptiveThreshold).toBe(0.7);
    expect(p600.part5TargetSec).toBe(30);
    expect(p600.recommendedVocabLevel).toBe(700);
    expect(p600.unlockedDiffMax).toBe(750);

    const p750 = getTargetProfile(750);
    expect(p750.adaptiveThreshold).toBe(0.75);
    expect(p750.part5TargetSec).toBe(25);
    expect(p750.recommendedVocabLevel).toBe(700);

    const p850 = getTargetProfile(850);
    expect(p850.adaptiveThreshold).toBe(0.8);
    expect(p850.part5TargetSec).toBe(22);
    expect(p850.recommendedVocabLevel).toBe(850);
    expect(p850.unlockedDiffMin).toBe(900);

    const p950 = getTargetProfile(950);
    expect(p950.adaptiveThreshold).toBe(0.85);
    expect(p950.part5TargetSec).toBe(20);
    expect(p950.recommendedVocabLevel).toBe(950);
    expect(p950.unlockedDiffMax).toBe(950);
  });

  it("unlocks category readiness at the lower threshold for 650 vs requiring 85% for 950", () => {
    const base = {
      category: "verb_forms",
      part: 5,
      totalAttempts: 12,
      recentAccuracy: 0.78,
      avgTimeSec: 22,
    };

    const at650 = evaluateCategoryReadiness(base, { targetScore: 650 });
    expect(at650.status).toBe("UNLOCKED_950");
    expect(at650.adaptiveLevel).toBe(750);

    const at950 = evaluateCategoryReadiness(base, { targetScore: 950 });
    expect(at950.status).toBe("CONSOLIDATING");
  });

  it("selects difficulty-appropriate candidates when target is 600, 750 vs 950", () => {
    const candidates = [
      { id: "q600", category: "verb_forms", difficulty: 600, observedDifficulty: null, attemptCount: 0 },
      { id: "q750", category: "verb_forms", difficulty: 750, observedDifficulty: null, attemptCount: 0 },
      { id: "q900", category: "verb_forms", difficulty: 900, observedDifficulty: null, attemptCount: 0 },
      { id: "q950", category: "verb_forms", difficulty: 950, observedDifficulty: null, attemptCount: 0 },
    ];
    const emptyMap = new Map();

    const pick600 = selectAdaptiveCandidates(candidates, emptyMap, 1, true, 600);
    expect(pick600[0].difficulty).toBeLessThanOrEqual(750);

    const pick750 = selectAdaptiveCandidates(candidates, emptyMap, 1, true, 750);
    expect(pick750[0].difficulty).toBe(750);

    const pick950 = selectAdaptiveCandidates(candidates, emptyMap, 1, true, 950);
    expect(pick950[0].difficulty).toBeGreaterThanOrEqual(900);
  });
});
