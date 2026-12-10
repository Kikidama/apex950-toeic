import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Step (b) vocabulary and grammar banks integrity", () => {
  it("validates vocabulary.json across all 7 TOEIC business themes with unique words", () => {
    const filePath = path.join(process.cwd(), "data", "vocabulary.json");
    const words = JSON.parse(fs.readFileSync(filePath, "utf-8")) as Array<{
      word: string;
      theme: string;
      level: number;
      translationFr: string;
      exampleEn: string;
      exampleFr: string;
    }>;

    expect(words.length).toBeGreaterThanOrEqual(400);
    const uniqueWords = new Set(words.map((w) => w.word.toLowerCase()));
    expect(uniqueWords.size).toBe(words.length);

    const themes = new Set(words.map((w) => w.theme));
    for (const required of [
      "FINANCE",
      "HR",
      "TRAVEL",
      "MARKETING",
      "LOGISTICS",
      "CONTRACTS",
      "OPERATIONS",
    ]) {
      expect(themes.has(required)).toBe(true);
    }
  });

  it("validates grammar-sheets.json with rules and 950 traps", () => {
    const filePath = path.join(process.cwd(), "data", "grammar-sheets.json");
    const sheets = JSON.parse(fs.readFileSync(filePath, "utf-8")) as Array<{
      slug: string;
      title: string;
      category: string;
      rules: unknown[];
      traps950: string[];
    }>;

    expect(sheets.length).toBeGreaterThanOrEqual(8);
    const slugs = new Set(sheets.map((s) => s.slug));
    expect(slugs.size).toBe(sheets.length);

    for (const s of sheets) {
      expect(s.rules.length).toBeGreaterThanOrEqual(1);
      expect(s.traps950.length).toBeGreaterThanOrEqual(1);
    }
  });
});
