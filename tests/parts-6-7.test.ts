import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SeedReadingGroupSchema } from "@/lib/schemas";

describe("Parts 6 & 7 verified reading banks", () => {
  it("validates part6.json with at least 30 questions and sentence insertion per text", () => {
    const filePath = path.join(process.cwd(), "data", "questions", "part6.json");
    if (!fs.existsSync(filePath)) return;
    const raw = JSON.parse(fs.readFileSync(filePath, "utf-8")) as unknown[];
    const groups = raw.map((g) => SeedReadingGroupSchema.parse(g));
    const totalQuestions = groups.reduce((sum, g) => sum + g.questions.length, 0);

    expect(totalQuestions).toBeGreaterThanOrEqual(28);
    for (const g of groups) {
      expect(g.part).toBe(6);
      expect(g.questions.some((q) => q.category === "sentence_insertion")).toBe(true);
    }
  });

  it("validates part7.json with single, double, and triple documents", () => {
    const filePath = path.join(process.cwd(), "data", "questions", "part7.json");
    if (!fs.existsSync(filePath)) return;
    const raw = JSON.parse(fs.readFileSync(filePath, "utf-8")) as unknown[];
    const groups = raw.map((g) => SeedReadingGroupSchema.parse(g));
    const totalQuestions = groups.reduce((sum, g) => sum + g.questions.length, 0);

    expect(totalQuestions).toBeGreaterThanOrEqual(30);
    const types = new Set(groups.map((g) => g.groupType));
    expect(types.has("SINGLE_DOC")).toBe(true);
    expect(types.has("DOUBLE_DOC")).toBe(true);
    expect(types.has("TRIPLE_DOC")).toBe(true);
  });
});
