import type { SerializedQuestion, SerializedQuestionGroup } from "@/lib/serializers";

export const FULL_MOCK_REQUIREMENTS = {
  part1Questions: 6,
  part2Questions: 25,
  part3Groups: 13, // 13 × 3 = 39 q.
  part4Groups: 10, // 10 × 3 = 30 q.
  part5Questions: 30,
  part6Groups: 4, // 4 × 4 = 16 q.
  part7Questions: 54,
} as const;

export const RESERVED_MOCK_SLOTS = [1, 2, 3] as const;
export type ReservedMockSlot = (typeof RESERVED_MOCK_SLOTS)[number];

export interface ReservedMockSlotStatus {
  slot: ReservedMockSlot;
  label: string;
  totalQuestions: number;
  unseenQuestions: number;
  status: "AVAILABLE" | "COMPLETED" | "INCOMPLETE";
}

export interface PartMockStock {
  part: number;
  section: "LISTENING" | "READING";
  label: string;
  requiredPerMock: number;
  reservedUnseen: number;
  trainingAvailable: number;
  totalVerified: number;
  possibleMocks: number;
  missingForNextMock: number;
  unseenAvailable: number;
  unitLabel: string;
}

export interface MockExamAvailability {
  canStart: boolean;
  remainingReservedMocks: number;
  totalReservedMocks: number;
  remainingFullMocks: number;
  nextAvailableSlot: ReservedMockSlot | null;
  slots: ReservedMockSlotStatus[];
  trainingAvailableTotal: number;
  reservedQuestionsTotal: number;
  totalQuestionsPerMock: number;
  parts: PartMockStock[];
  missingParts: PartMockStock[];
}

export function computePossibleMocks(unseenAvailable: number, requiredPerMock: number): number {
  if (requiredPerMock <= 0) return 0;
  return Math.floor(unseenAvailable / requiredPerMock);
}

export function selectPart7GroupsForExactTarget<T extends { groupType: string; questions: unknown[] }>(
  unseenGroups: T[],
  targetQuestions = FULL_MOCK_REQUIREMENTS.part7Questions
): { groups: T[]; totalQuestions: number } | null {
  const totalAvail = unseenGroups.reduce((s, g) => s + g.questions.length, 0);
  if (totalAvail < targetQuestions) return null;

  const triples = unseenGroups.filter((g) => g.groupType === "TRIPLE_DOC");
  const doubles = unseenGroups.filter((g) => g.groupType === "DOUBLE_DOC");
  const singles = unseenGroups.filter((g) => g.groupType === "SINGLE_DOC");
  const others = unseenGroups.filter(
    (g) => !["TRIPLE_DOC", "DOUBLE_DOC", "SINGLE_DOC"].includes(g.groupType)
  );

  const ordered = [
    ...triples.slice(0, 3),
    ...doubles.slice(0, 2),
    ...singles,
    ...triples.slice(3),
    ...doubles.slice(2),
    ...others,
  ];

  const n = ordered.length;
  const dp: Array<number[] | null> = Array(targetQuestions + 1).fill(null);
  dp[0] = [];
  for (let i = 0; i < n; i++) {
    const sz = ordered[i].questions.length;
    if (sz <= 0 || sz > targetQuestions) continue;
    for (let s = targetQuestions; s >= sz; s--) {
      if (dp[s] === null && dp[s - sz] !== null) {
        dp[s] = [...dp[s - sz]!, i];
      }
    }
    if (dp[targetQuestions] !== null) break;
  }

  const rank = (t: string) => (t === "SINGLE_DOC" ? 0 : t === "DOUBLE_DOC" ? 1 : 2);
  if (dp[targetQuestions] !== null) {
    const picked = dp[targetQuestions]!.map((idx) => ordered[idx]);
    picked.sort((a, b) => rank(a.groupType) - rank(b.groupType));
    return {
      groups: picked,
      totalQuestions: picked.reduce((s, g) => s + g.questions.length, 0),
    };
  }

  const picked: T[] = [];
  let sum = 0;
  for (const g of ordered) {
    picked.push(g);
    sum += g.questions.length;
    if (sum >= targetQuestions) break;
  }
  picked.sort((a, b) => rank(a.groupType) - rank(b.groupType));
  return { groups: picked, totalQuestions: sum };
}

export function computeMockExamAvailability(
  questions: Array<{
    id: string;
    part: number;
    reservedMockSlot: number | null;
    status: string;
    isVerified: boolean;
  }>,
  attemptedQuestionIds: Set<string>
): MockExamAvailability {
  const allActiveVerified = questions.filter((q) => q.status === "ACTIVE" && q.isVerified);

  const slots: ReservedMockSlotStatus[] = RESERVED_MOCK_SLOTS.map((slot) => {
    const slotQs = allActiveVerified.filter((q) => q.reservedMockSlot === slot);
    const unseen = slotQs.filter((q) => !attemptedQuestionIds.has(q.id)).length;
    let status: ReservedMockSlotStatus["status"] = "INCOMPLETE";
    if (slotQs.length === 200 && unseen === 200) status = "AVAILABLE";
    else if (slotQs.length === 200 && unseen < 200) status = "COMPLETED";

    return {
      slot,
      label: `Test blanc réservé #${slot}`,
      totalQuestions: slotQs.length,
      unseenQuestions: unseen,
      status,
    };
  });

  const availableSlots = slots.filter((s) => s.status === "AVAILABLE");
  const remainingReservedMocks = availableSlots.length;
  const nextAvailableSlot = availableSlots[0]?.slot ?? null;

  const meta: Array<{ part: number; section: "LISTENING" | "READING"; label: string; req: number }> = [
    { part: 1, section: "LISTENING", label: "Part 1 · Photographies", req: FULL_MOCK_REQUIREMENTS.part1Questions },
    { part: 2, section: "LISTENING", label: "Part 2 · Question-Réponse", req: FULL_MOCK_REQUIREMENTS.part2Questions },
    { part: 3, section: "LISTENING", label: "Part 3 · Conversations (×3 q.)", req: FULL_MOCK_REQUIREMENTS.part3Groups * 3 },
    { part: 4, section: "LISTENING", label: "Part 4 · Monologues (×3 q.)", req: FULL_MOCK_REQUIREMENTS.part4Groups * 3 },
    { part: 5, section: "READING", label: "Part 5 · Phrases à compléter", req: FULL_MOCK_REQUIREMENTS.part5Questions },
    { part: 6, section: "READING", label: "Part 6 · Textes à compléter (×4 q.)", req: FULL_MOCK_REQUIREMENTS.part6Groups * 4 },
    { part: 7, section: "READING", label: "Part 7 · Compréhension écrite", req: FULL_MOCK_REQUIREMENTS.part7Questions },
  ];

  const parts: PartMockStock[] = meta.map((m) => {
    const partAll = allActiveVerified.filter((q) => q.part === m.part);
    const reservedUnseen = partAll.filter(
      (q) => q.reservedMockSlot !== null && !attemptedQuestionIds.has(q.id)
    ).length;
    const trainingAvailable = partAll.filter((q) => q.reservedMockSlot === null).length;
    const possibleMocks = computePossibleMocks(reservedUnseen, m.req);
    return {
      part: m.part,
      section: m.section,
      label: m.label,
      requiredPerMock: m.req,
      reservedUnseen,
      unseenAvailable: reservedUnseen,
      trainingAvailable,
      totalVerified: partAll.length,
      possibleMocks,
      missingForNextMock: Math.max(0, m.req - reservedUnseen),
      unitLabel: "questions",
    };
  });

  const trainingAvailableTotal = allActiveVerified.filter((q) => q.reservedMockSlot === null).length;
  const reservedQuestionsTotal = allActiveVerified.filter((q) => q.reservedMockSlot !== null).length;
  const missingParts = parts.filter((p) => p.missingForNextMock > 0);

  return {
    canStart: remainingReservedMocks >= 1,
    remainingReservedMocks,
    totalReservedMocks: RESERVED_MOCK_SLOTS.length,
    remainingFullMocks: remainingReservedMocks,
    nextAvailableSlot,
    slots,
    trainingAvailableTotal,
    reservedQuestionsTotal,
    totalQuestionsPerMock: 200,
    parts,
    missingParts,
  };
}

export type FullMockBlock =
  | {
      kind: "part1";
      section: "LISTENING";
      part: 1;
      startNumber: number;
      question: SerializedQuestion;
    }
  | {
      kind: "part2";
      section: "LISTENING";
      part: 2;
      startNumber: number;
      question: SerializedQuestion;
    }
  | {
      kind: "listeningGroup";
      section: "LISTENING";
      part: 3 | 4;
      startNumber: number;
      group: SerializedQuestionGroup;
    }
  | {
      kind: "part5";
      section: "READING";
      part: 5;
      startNumber: number;
      question: SerializedQuestion;
    }
  | {
      kind: "readingGroup";
      section: "READING";
      part: 6 | 7;
      startNumber: number;
      group: SerializedQuestionGroup;
    };
