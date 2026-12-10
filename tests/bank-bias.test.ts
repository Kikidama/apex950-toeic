import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface RawOption {
  key: "A" | "B" | "C" | "D";
  text: string;
}

interface FlatQuestion {
  externalId: string;
  part: number;
  reservedMockSlot: number | null;
  options: RawOption[];
  correctOption: "A" | "B" | "C" | "D";
}

function loadAllBankQuestions(): FlatQuestion[] {
  const dir = path.join(process.cwd(), "data", "questions");
  const all: FlatQuestion[] = [];

  // Part 1 & Part 2 (flat arrays)
  for (const part of [1, 2] as const) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, `part${part}.json`), "utf-8")) as Array<{
      externalId: string;
      reservedMockSlot?: number | null;
      options: RawOption[];
      correctOption: "A" | "B" | "C" | "D";
    }>;
    for (const q of raw) {
      all.push({
        externalId: q.externalId,
        part,
        reservedMockSlot: q.reservedMockSlot ?? null,
        options: q.options,
        correctOption: q.correctOption,
      });
    }
  }

  // Part 5 (main + samples)
  for (const fname of ["part5.json", "part5-samples-10.json"]) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, fname), "utf-8")) as Array<{
      externalId: string;
      reservedMockSlot?: number | null;
      options: RawOption[];
      correctOption: "A" | "B" | "C" | "D";
    }>;
    for (const q of raw) {
      all.push({
        externalId: q.externalId,
        part: 5,
        reservedMockSlot: q.reservedMockSlot ?? null,
        options: q.options,
        correctOption: q.correctOption,
      });
    }
  }

  // Parts 3, 4, 6, 7 (grouped arrays)
  for (const part of [3, 4, 6, 7] as const) {
    const groups = JSON.parse(
      fs.readFileSync(path.join(dir, `part${part}.json`), "utf-8")
    ) as Array<{
      reservedMockSlot?: number | null;
      questions: Array<{
        externalId: string;
        reservedMockSlot?: number | null;
        options: RawOption[];
        correctOption: "A" | "B" | "C" | "D";
      }>;
    }>;
    for (const g of groups) {
      for (const q of g.questions) {
        all.push({
          externalId: q.externalId,
          part,
          reservedMockSlot: q.reservedMockSlot ?? g.reservedMockSlot ?? null,
          options: q.options,
          correctOption: q.correctOption,
        });
      }
    }
  }

  return all;
}

function letterPercentages(items: FlatQuestion[], letters: Array<"A" | "B" | "C" | "D">) {
  const counts: Record<string, number> = Object.fromEntries(letters.map((l) => [l, 0]));
  for (const q of items) {
    counts[q.correctOption] = (counts[q.correctOption] ?? 0) + 1;
  }
  const total = Math.max(1, items.length);
  return Object.fromEntries(
    letters.map((l) => [l, (counts[l] / total) * 100])
  ) as Record<string, number>;
}

function longestRate(items: FlatQuestion[]) {
  let strictlyLongest = 0;
  let tiedOrLongest = 0;
  for (const q of items) {
    const lengths = q.options.map((o) => ({ key: o.key, len: o.text.trim().length }));
    const correctLen = lengths.find((l) => l.key === q.correctOption)?.len ?? 0;
    const maxLen = Math.max(...lengths.map((l) => l.len));
    const maxCount = lengths.filter((l) => l.len === maxLen).length;
    if (correctLen === maxLen) {
      tiedOrLongest++;
      if (maxCount === 1) strictlyLongest++;
    }
  }
  const total = Math.max(1, items.length);
  return {
    strictPct: (strictlyLongest / total) * 100,
    maxPct: (tiedOrLongest / total) * 100,
  };
}

describe("Audit anti-biais de la banque TOEIC (équilibre des lettres + biais de longueur)", () => {
  const all = loadAllBankQuestions();

  it("équilibre les lettres A/B/C/D (~25 %) dans chaque partie à 4 choix (Parts 1, 3, 4, 5, 6, 7)", () => {
    for (const part of [1, 3, 4, 5, 6, 7] as const) {
      const subset = all.filter((q) => q.part === part);
      expect(subset.length).toBeGreaterThan(0);
      const pcts = letterPercentages(subset, ["A", "B", "C", "D"]);
      for (const letter of ["A", "B", "C", "D"] as const) {
        expect(
          pcts[letter],
          `Part ${part} lettre ${letter} = ${pcts[letter].toFixed(1)}% (attendu 20–30 %)`
        ).toBeGreaterThanOrEqual(20);
        expect(
          pcts[letter],
          `Part ${part} lettre ${letter} = ${pcts[letter].toFixed(1)}% (attendu 20–30 %)`
        ).toBeLessThanOrEqual(30);
      }
    }
  });

  it("équilibre les lettres A/B/C (~33 %) en Part 2", () => {
    const subset = all.filter((q) => q.part === 2);
    expect(subset.length).toBeGreaterThan(0);
    const pcts = letterPercentages(subset, ["A", "B", "C"]);
    for (const letter of ["A", "B", "C"] as const) {
      expect(
        pcts[letter],
        `Part 2 lettre ${letter} = ${pcts[letter].toFixed(1)}% (attendu 28–38 %)`
      ).toBeGreaterThanOrEqual(28);
      expect(
        pcts[letter],
        `Part 2 lettre ${letter} = ${pcts[letter].toFixed(1)}% (attendu 28–38 %)`
      ).toBeLessThanOrEqual(38);
    }
  });

  it("équilibre les bonnes réponses à l'intérieur de chacun des 3 tests blancs réservés (#1, #2, #3)", () => {
    for (const slot of [1, 2, 3] as const) {
      const mockItems = all.filter((q) => q.reservedMockSlot === slot);
      expect(mockItems.length, `Test blanc #${slot} doit contenir 200 questions`).toBe(200);

      // 175 questions à 4 choix (Parts 1, 3, 4, 5, 6, 7)
      const fourOpt = mockItems.filter((q) => q.part !== 2);
      expect(fourOpt.length).toBe(175);
      const pcts4 = letterPercentages(fourOpt, ["A", "B", "C", "D"]);
      for (const letter of ["A", "B", "C", "D"] as const) {
        expect(
          pcts4[letter],
          `Test blanc #${slot} (4 choix) lettre ${letter} = ${pcts4[letter].toFixed(1)}%`
        ).toBeGreaterThanOrEqual(22);
        expect(
          pcts4[letter],
          `Test blanc #${slot} (4 choix) lettre ${letter} = ${pcts4[letter].toFixed(1)}%`
        ).toBeLessThanOrEqual(28);
      }

      // 25 questions Part 2 (3 choix)
      const p2 = mockItems.filter((q) => q.part === 2);
      expect(p2.length).toBe(25);
      const pcts2 = letterPercentages(p2, ["A", "B", "C"]);
      for (const letter of ["A", "B", "C"] as const) {
        expect(
          pcts2[letter],
          `Test blanc #${slot} (Part 2) lettre ${letter} = ${pcts2[letter].toFixed(1)}%`
        ).toBeGreaterThanOrEqual(28);
        expect(
          pcts2[letter],
          `Test blanc #${slot} (Part 2) lettre ${letter} = ${pcts2[letter].toFixed(1)}%`
        ).toBeLessThanOrEqual(40);
      }
    }
  });

  it("limite le biais de longueur (bonne réponse = option la plus longue ≤ 30 %) sur chaque partie", () => {
    for (const part of [1, 2, 3, 4, 5, 6, 7] as const) {
      const subset = all.filter((q) => q.part === part);
      const { strictPct, maxPct } = longestRate(subset);
      expect(
        strictPct,
        `Part ${part} strictement la plus longue = ${strictPct.toFixed(1)}% (cible ≤ 30 %)`
      ).toBeLessThanOrEqual(30);
      if (part === 1 || part === 2 || part === 3 || part === 4 || part === 7) {
        expect(
          maxPct,
          `Part ${part} ≥ longueur max = ${maxPct.toFixed(1)}% (cible ≤ 30 %)`
        ).toBeLessThanOrEqual(30);
      }
    }
  });
});
