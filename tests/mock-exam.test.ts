import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  computePossibleMocks,
  FULL_MOCK_REQUIREMENTS,
  selectPart7GroupsForExactTarget,
} from "@/lib/toeic/mock-exam";

describe("Full Mock Exam (200 q.) & Part 1 integrity", () => {
  it("matches official TOEIC 200-question blueprint (100 Listening + 100 Reading)", () => {
    const listening =
      FULL_MOCK_REQUIREMENTS.part1Questions +
      FULL_MOCK_REQUIREMENTS.part2Questions +
      FULL_MOCK_REQUIREMENTS.part3Groups * 3 +
      FULL_MOCK_REQUIREMENTS.part4Groups * 3;
    const reading =
      FULL_MOCK_REQUIREMENTS.part5Questions +
      FULL_MOCK_REQUIREMENTS.part6Groups * 4 +
      FULL_MOCK_REQUIREMENTS.part7Questions;
    expect(listening).toBe(100);
    expect(reading).toBe(100);
    expect(listening + reading).toBe(200);
  });

  it("computes remaining duplicate-free mock counts accurately", () => {
    expect(computePossibleMocks(18, 6)).toBe(3);
    expect(computePossibleMocks(17, 6)).toBe(2);
    expect(computePossibleMocks(5, 6)).toBe(0);
    expect(computePossibleMocks(79, 25)).toBe(3);
    expect(computePossibleMocks(162, 54)).toBe(3);
  });

  it("selects an exact 54-question Part 7 subset and refuses when insufficient", () => {
    const insufficient = [
      { id: "g1", groupType: "SINGLE_DOC", questions: [1, 2, 3, 4] },
      { id: "g2", groupType: "DOUBLE_DOC", questions: [1, 2, 3, 4, 5] },
    ];
    expect(selectPart7GroupsForExactTarget(insufficient, 54)).toBeNull();

    const fullPool = [
      ...Array.from({ length: 8 }, (_, i) => ({
        id: `s-${i}`,
        groupType: "SINGLE_DOC",
        questions: [1, 2, 3, 4], // 8 × 4 = 32
      })),
      ...Array.from({ length: 3 }, (_, i) => ({
        id: `d-${i}`,
        groupType: "DOUBLE_DOC",
        questions: [1, 2, 3, 4, 5], // 3 × 5 = 15
      })),
      ...Array.from({ length: 3 }, (_, i) => ({
        id: `t-${i}`,
        groupType: "TRIPLE_DOC",
        questions: [1, 2, 3, 4, 5], // 3 × 5 = 15
      })),
    ];
    const picked = selectPart7GroupsForExactTarget(fullPool, 54);
    expect(picked).not.toBeNull();
    expect(picked!.totalQuestions).toBe(54);
    // Singles should come before doubles/triples
    expect(picked!.groups[0].groupType).toBe("SINGLE_DOC");
  });

  it("validates part1.json when generated", () => {
    const p1Path = path.join(process.cwd(), "data", "questions", "part1.json");
    if (!fs.existsSync(p1Path)) return;
    const p1 = JSON.parse(fs.readFileSync(p1Path, "utf-8")) as Array<{
      imageUrl: string;
      options: unknown[];
      audioScript: Array<{ accent: string }>;
    }>;
    expect(p1.length).toBeGreaterThanOrEqual(18);
    for (const q of p1) {
      expect(q.options.length).toBe(4);
      expect(q.imageUrl).toMatch(/^\/images\/part1\//);
      expect(new Set(q.audioScript.map((s) => s.accent)).size).toBeGreaterThanOrEqual(2);
    }
  });
});
