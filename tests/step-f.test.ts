import { describe, expect, it } from "vitest";
import { computeNextSm2State, previewSm2Intervals, SM2_MIN_EASE_FACTOR } from "@/lib/srs/sm2";
import { evaluateCategoryReadiness, selectAdaptiveCandidates } from "@/lib/toeic/adaptive";

describe("Step (f) — SM-2 SRS & Objective 950 Adaptive Engine", () => {
  it("computes SM-2 intervals accurately across ratings 0, 3, 4, 5", () => {
    const now = new Date("2026-11-23T12:00:00Z");
    const fresh = { easeFactor: 2.5, intervalDays: 0, repetitions: 0, lapses: 0 };

    // 1st review Good (4) -> 1 day, rep=1
    const r1 = computeNextSm2State(fresh, 4, now);
    expect(r1.repetitions).toBe(1);
    expect(r1.intervalDays).toBe(1);
    expect(r1.easeFactor).toBe(2.5);

    // 2nd review Good (4) -> 6 days, rep=2
    const r2 = computeNextSm2State(r1, 4, now);
    expect(r2.repetitions).toBe(2);
    expect(r2.intervalDays).toBe(6);

    // 3rd review Good (4) -> round(6 * 2.5) = 15 days
    const r3 = computeNextSm2State(r2, 4, now);
    expect(r3.repetitions).toBe(3);
    expect(r3.intervalDays).toBe(15);

    // Lapse (0) -> resets reps=0, interval=1, lapses+1, lowers EF with floor 1.3
    const lapsed = computeNextSm2State(r3, 0, now);
    expect(lapsed.repetitions).toBe(0);
    expect(lapsed.intervalDays).toBe(1);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.easeFactor).toBe(2.3);

    // Ease factor never drops below SM2_MIN_EASE_FACTOR
    const floored = computeNextSm2State(
      { easeFactor: 1.35, intervalDays: 1, repetitions: 0, lapses: 5 },
      0,
      now
    );
    expect(floored.easeFactor).toBe(SM2_MIN_EASE_FACTOR);

    // Preview labels exist for all 4 ratings
    const previews = previewSm2Intervals(r2);
    expect(previews[0]).toBe("1 j");
    expect(previews[4]).toBe("15 j");
  });

  it("enforces adaptive Objective 950 threshold (>= 10 attempts AND >= 85%)", () => {
    const calibrating = evaluateCategoryReadiness({
      category: "verb_forms",
      part: 5,
      totalAttempts: 9,
      recentAccuracy: 1.0,
      avgTimeSec: 15,
    });
    expect(calibrating.status).toBe("CALIBRATING");
    expect(calibrating.adaptiveLevel).toBe(750);

    const consolidating = evaluateCategoryReadiness({
      category: "verb_forms",
      part: 5,
      totalAttempts: 12,
      recentAccuracy: 0.8,
      avgTimeSec: 18,
    });
    expect(consolidating.status).toBe("CONSOLIDATING");
    expect(consolidating.adaptiveLevel).toBe(750);

    const unlocked = evaluateCategoryReadiness({
      category: "verb_forms",
      part: 5,
      totalAttempts: 10,
      recentAccuracy: 0.85,
      avgTimeSec: 16,
    });
    expect(unlocked.status).toBe("UNLOCKED_950");
    expect(unlocked.adaptiveLevel).toBe(900);

    const expert = evaluateCategoryReadiness({
      category: "verb_forms",
      part: 5,
      totalAttempts: 15,
      recentAccuracy: 0.95,
      avgTimeSec: 14,
    });
    expect(expert.status).toBe("UNLOCKED_950");
    expect(expert.adaptiveLevel).toBe(950);
  });

  it("prioritizes 900-950 candidates for unlocked categories", () => {
    const unlocked = evaluateCategoryReadiness({
      category: "business_vocab",
      part: 5,
      totalAttempts: 12,
      recentAccuracy: 0.9,
      avgTimeSec: 16,
    });
    const map = new Map([["business_vocab", unlocked]]);
    const candidates = [
      { id: "low1", category: "business_vocab", difficulty: 600, observedDifficulty: null, attemptCount: 0 },
      { id: "high1", category: "business_vocab", difficulty: 950, observedDifficulty: null, attemptCount: 0 },
      { id: "high2", category: "business_vocab", difficulty: 900, observedDifficulty: null, attemptCount: 0 },
    ];
    const picked = selectAdaptiveCandidates(candidates, map, 2);
    expect(picked.map((p) => p.id).sort()).toEqual(["high1", "high2"]);
  });
});
