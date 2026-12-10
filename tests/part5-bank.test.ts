import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SeedPart5QuestionSchema } from "@/lib/schemas";

const CANONICAL_PART5_CATEGORIES = new Set([
  "word_families",
  "verb_forms",
  "pronouns",
  "prep_vs_conj",
  "business_vocab",
  "comparatives_quantifiers",
]);

describe("Part 5 audited & verified question bank integrity", () => {
  const mainPath = path.join(process.cwd(), "data", "questions", "part5.json");
  const samplesPath = path.join(process.cwd(), "data", "questions", "part5-samples-10.json");

  const mainRaw = JSON.parse(fs.readFileSync(mainPath, "utf-8")) as unknown[];
  const samplesRaw = JSON.parse(fs.readFileSync(samplesPath, "utf-8")) as unknown[];
  const combined = [...mainRaw, ...samplesRaw];

  it("contains at least 30 active verified Part 5 questions across bank files", () => {
    expect(combined.length).toBeGreaterThanOrEqual(30);
  });

  it("validates every question against the strict Zod schema with canonical categories and unique IDs", () => {
    const ids = new Set<string>();
    const prompts = new Set<string>();

    for (const item of combined) {
      const parsed = SeedPart5QuestionSchema.parse(item);
      expect(CANONICAL_PART5_CATEGORIES.has(parsed.category)).toBe(true);
      expect(ids.has(parsed.externalId)).toBe(false);
      expect(prompts.has(parsed.prompt)).toBe(false);
      ids.add(parsed.externalId);
      prompts.add(parsed.prompt);
    }
  });

  it("includes high-level 900/950 items for Objective 950 training", () => {
    const parsed = combined.map((item) => SeedPart5QuestionSchema.parse(item));
    const highLevel = parsed.filter((q) => q.difficulty >= 900);
    expect(highLevel.length).toBeGreaterThanOrEqual(8);
  });
});
