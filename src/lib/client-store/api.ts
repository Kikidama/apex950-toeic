import { z } from "zod";
import {
  CreateSessionSchema,
  PatchQuestionSchema,
  SubmitAttemptSchema,
  type DifficultyLevel,
} from "@/lib/schemas";
import type { SerializedQuestion, SerializedQuestionGroup } from "@/lib/serializers";
import { computeNextSm2State, type Sm2Quality } from "@/lib/srs/sm2";
import {
  evaluateCategoryReadiness,
  selectAdaptiveCandidates,
  type CategoryReadiness,
} from "@/lib/toeic/adaptive";
import {
  computeMockExamAvailability,
  RESERVED_MOCK_SLOTS,
  type FullMockBlock,
  type MockExamAvailability,
  type ReservedMockSlot,
} from "@/lib/toeic/mock-exam";
import {
  estimateTotalScore,
  recalculateObservedDifficulty,
} from "@/lib/toeic/scoring";
import { getTargetProfile } from "@/lib/toeic/target-profile";
import { loadStaticBank, type StaticBank } from "./bank";
import {
  genLocalId,
  mergeGroup,
  mergeQuestion,
  readLocalState,
  updateLocalState,
  type LocalAppState,
  type LocalFlashcard,
  type LocalSession,
} from "./storage";

export type DiagnosticBlock =
  | { kind: "part2"; section: "LISTENING"; question: SerializedQuestion }
  | { kind: "listeningGroup"; section: "LISTENING"; group: SerializedQuestionGroup }
  | { kind: "part5"; section: "READING"; question: SerializedQuestion }
  | { kind: "readingGroup"; section: "READING"; group: SerializedQuestionGroup };

function jsonRes(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function parseBody(init?: RequestInit): unknown {
  if (!init?.body) return {};
  if (typeof init.body === "string") {
    try {
      return JSON.parse(init.body);
    } catch {
      return {};
    }
  }
  return {};
}

export function getAvailabilityFromState(
  bank: StaticBank,
  state: LocalAppState
): MockExamAvailability {
  const attemptedIds = new Set(state.attempts.map((a) => a.questionId));
  const merged = bank.questions.map((q) => {
    const qSt = state.questionState[q.id];
    return {
      id: q.id,
      part: q.part,
      reservedMockSlot: q.reservedMockSlot,
      status: qSt?.status ?? q.status,
      isVerified: q.isVerified,
    };
  });
  return computeMockExamAvailability(merged, attemptedIds);
}

function makeNewSession(partial: {
  mode: string;
  title: string;
  parts: number[];
  strictExamMode: boolean;
  isPartialEstimate: boolean;
  totalQuestions: number;
}): LocalSession {
  return {
    id: genLocalId("sess"),
    mode: partial.mode,
    title: partial.title,
    partsJson: JSON.stringify(partial.parts),
    strictExamMode: partial.strictExamMode,
    isPartialEstimate: partial.isPartialEstimate,
    startedAt: new Date().toISOString(),
    completedAt: null,
    durationSec: 0,
    totalQuestions: partial.totalQuestions,
    correctCount: 0,
    rawListening: null,
    rawReading: null,
    scaledListening: null,
    scaledReading: null,
    totalScore: null,
    totalScoreMin: null,
    totalScoreMax: null,
  };
}

const CreateReadingSessionSchema = z.object({
  part: z.union([z.literal(6), z.literal(7)]),
  groupType: z
    .enum(["ALL", "CLOZE_TEXT", "SINGLE_DOC", "DOUBLE_DOC", "TRIPLE_DOC"])
    .default("ALL"),
  difficulty: z
    .union([
      z.literal("ALL"),
      z.literal("900_PLUS"),
      z.literal(600),
      z.literal(750),
      z.literal(900),
      z.literal(950),
    ])
    .default("ALL"),
  maxGroups: z.number().int().min(1).max(20).default(4),
  strictExamMode: z.boolean().default(false),
});

const CreateListeningSessionSchema = z.object({
  part: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  difficulty: z
    .union([
      z.literal("ALL"),
      z.literal("900_PLUS"),
      z.literal(600),
      z.literal(750),
      z.literal(900),
      z.literal(950),
    ])
    .default("ALL"),
  accent: z.enum(["ALL", "US", "UK", "AU", "CA"]).default("ALL"),
  limit: z.number().int().min(1).max(36).default(10),
  strictExamMode: z.boolean().default(false),
});

const LaunchDrillSchema = z.object({
  drillType: z.enum(["ADAPTIVE_950", "SPEED_DRILL", "WEAKNESS_DRILL"]),
  limit: z.number().int().min(5).max(20).default(10),
  secondsPerQuestion: z.number().int().min(10).max(45).default(20),
});

const AddSrsSchema = z.union([
  z.object({ vocabWordId: z.string().min(1) }),
  z.object({ grammarSlug: z.string().min(1) }),
  z.object({
    type: z.enum(["ERROR_QUESTION", "VOCABULARY", "GRAMMAR"]),
    front: z.string().min(2),
    back: z.string().min(1),
    explanationFr: z.string().optional(),
  }),
]);

const ReviewSchema = z.object({
  quality: z.union([z.literal(0), z.literal(3), z.literal(4), z.literal(5)]),
});

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    const method = (init?.method ?? "GET").toUpperCase();
    const urlObj = new URL(input, "http://local.apex950");
    const pathname = urlObj.pathname;
    const searchParams = urlObj.searchParams;
    const bank = await loadStaticBank();

    // ==================== /api/questions ====================
    if (pathname === "/api/questions" && method === "GET") {
      const state = readLocalState();
      const partParam = searchParams.get("part");
      const difficultyParam = searchParams.get("difficulty");
      const categoryParam = searchParams.get("category");
      const statusParam = searchParams.get("status");
      const poolParam = searchParams.get("pool") ?? "ALL";
      const includeDisabled = searchParams.get("includeDisabled") === "true";
      const verifiedParam = searchParams.get("verified");
      const search = searchParams.get("search")?.trim().toLowerCase();
      const pageRaw = Number(searchParams.get("page") ?? "1");
      const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
      const sizeRaw = Number(
        searchParams.get("pageSize") ?? searchParams.get("limit") ?? "50"
      );
      const pageSize =
        Number.isFinite(sizeRaw) && sizeRaw >= 1
          ? Math.min(Math.floor(sizeRaw), 100)
          : 50;

      const allMerged = bank.questions.map((q) => mergeQuestion(q, state));
      const basePartList =
        partParam && partParam !== "ALL"
          ? allMerged.filter((q) => q.part === Number(partParam))
          : allMerged;

      const countsByStatus: Record<string, number> = {};
      let verifiedTotal = 0;
      let trainingTotal = 0;
      let reservedTotal = 0;
      for (const q of basePartList) {
        countsByStatus[q.status] = (countsByStatus[q.status] ?? 0) + 1;
        if (q.status !== "DISABLED") {
          if (q.isVerified) verifiedTotal++;
          if (q.reservedMockSlot === null) trainingTotal++;
          else reservedTotal++;
        }
      }

      const filtered = basePartList.filter((q) => {
        if (poolParam === "TRAINING" && q.reservedMockSlot !== null) return false;
        if (poolParam === "RESERVED" && q.reservedMockSlot === null) return false;
        if (
          (poolParam === "MOCK_1" || poolParam === "MOCK_2" || poolParam === "MOCK_3") &&
          q.reservedMockSlot !== Number(poolParam.replace("MOCK_", ""))
        ) {
          return false;
        }
        if (statusParam && statusParam !== "ALL") {
          if (q.status !== statusParam) return false;
        } else if (!includeDisabled && q.status === "DISABLED") {
          return false;
        }
        if (difficultyParam && difficultyParam !== "ALL") {
          if (difficultyParam === "900_PLUS") {
            if (q.effectiveDifficulty < 900) return false;
          } else {
            const d = Number(difficultyParam);
            if (!Number.isNaN(d) && q.difficulty !== d) return false;
          }
        }
        if (categoryParam && categoryParam !== "ALL" && q.category !== categoryParam) {
          return false;
        }
        if (verifiedParam === "true" && !q.isVerified) return false;
        if (verifiedParam === "false" && q.isVerified) return false;
        if (search) {
          const hay = `${q.prompt} ${q.externalId ?? ""}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

      filtered.sort((a, b) => {
        if (a.status !== b.status) return a.status.localeCompare(b.status);
        if (a.reportedCount !== b.reportedCount) return b.reportedCount - a.reportedCount;
        if (a.part !== b.part) return a.part - b.part;
        return (a.externalId ?? a.id).localeCompare(b.externalId ?? b.id);
      });

      const totalFiltered = filtered.length;
      const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
      const safePage = Math.min(page, totalPages);
      const slice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

      return jsonRes({
        questions: slice,
        total: slice.length,
        totalFiltered,
        page: safePage,
        pageSize,
        totalPages,
        bankTotal: basePartList.length,
        verifiedTotal,
        trainingTotal,
        reservedTotal,
        countsByStatus,
      });
    }

    // ==================== /api/questions/:id ====================
    const qMatch = pathname.match(/^\/api\/questions\/([^/]+)$/);
    if (qMatch) {
      const id = decodeURIComponent(qMatch[1]);
      const base = bank.questionById.get(id);
      if (!base) return jsonRes({ error: "Question introuvable." }, 404);

      if (method === "GET") {
        return jsonRes({ question: mergeQuestion(base, readLocalState()) });
      }
      if (method === "PATCH") {
        const parsed = PatchQuestionSchema.parse(parseBody(init));
        const nextState = updateLocalState((draft) => {
          const cur = draft.questionState[id] ?? {
            attemptCount: 0,
            correctCount: 0,
            observedAccuracy: null,
            observedDifficulty: null,
          };
          if (parsed.action === "report") {
            cur.status = "FLAGGED";
            cur.reportedCount = (cur.reportedCount ?? 0) + 1;
            cur.lastReportReason =
              parsed.reportReason ?? "Erreur signalée localement par l'utilisateur";
          } else if (parsed.action === "toggle_status") {
            cur.status =
              parsed.status ??
              ((cur.status ?? base.status) === "DISABLED" ? "ACTIVE" : "DISABLED");
          } else {
            if (parsed.prompt !== undefined) cur.prompt = parsed.prompt;
            if (parsed.difficulty !== undefined) cur.difficulty = parsed.difficulty;
            if (parsed.category !== undefined) cur.category = parsed.category;
            if (parsed.trapType !== undefined) cur.trapType = parsed.trapType;
            if (parsed.options !== undefined) cur.options = parsed.options;
            if (parsed.correctOption !== undefined) cur.correctOption = parsed.correctOption;
            if (parsed.explanationFr !== undefined) cur.explanationFr = parsed.explanationFr;
            if (parsed.distractorExplanations !== undefined) {
              cur.distractorExplanations = parsed.distractorExplanations;
            }
            cur.status = parsed.status ?? "ACTIVE";
          }
          draft.questionState[id] = cur;
        });
        return jsonRes({ question: mergeQuestion(base, nextState) });
      }
    }

    // ==================== /api/sessions ====================
    if (pathname === "/api/sessions" && method === "GET") {
      const state = readLocalState();
      const sessions = [...state.sessions]
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, 20);
      return jsonRes({ sessions });
    }

    if (pathname === "/api/sessions" && method === "POST") {
      const parsed = CreateSessionSchema.parse(parseBody(init));
      const state = readLocalState();
      const partSet = new Set(parsed.parts);

      const candidates = bank.questions
        .map((q) => mergeQuestion(q, state))
        .filter((q) => {
          if (!partSet.has(q.part)) return false;
          if (q.status !== "ACTIVE") return false;
          if (q.reservedMockSlot !== null) return false;
          if (parsed.difficulty === "900_PLUS") {
            if (q.effectiveDifficulty < 900) return false;
          } else if (parsed.difficulty !== "ALL") {
            if (q.difficulty !== parsed.difficulty) return false;
          }
          if (parsed.category && parsed.category !== "ALL" && q.category !== parsed.category) {
            return false;
          }
          return true;
        });

      if (candidates.length === 0) {
        return jsonRes(
          { error: "Aucune question active ne correspond à ces filtres." },
          404
        );
      }

      const byLeastSeen = [...candidates].sort((a, b) => a.attemptCount - b.attemptCount);
      const pool = byLeastSeen.slice(0, Math.min(byLeastSeen.length, parsed.limit * 2));
      const selected = shuffle(pool).slice(0, Math.min(parsed.limit, candidates.length));

      const isFullExam = parsed.mode === "FULL_MOCK" && selected.length >= 200;
      const session = makeNewSession({
        mode: parsed.mode,
        title:
          parsed.title ??
          `Entraînement Part ${parsed.parts.join(", ")} (${selected.length} q.)`,
        parts: parsed.parts,
        strictExamMode: parsed.strictExamMode,
        isPartialEstimate: !isFullExam,
        totalQuestions: selected.length,
      });

      updateLocalState((draft) => {
        draft.sessions.push(session);
      });

      return jsonRes({ session, questions: selected }, 201);
    }

    // ==================== /api/sessions/:id ====================
    const sessMatch = pathname.match(/^\/api\/sessions\/([^/]+)$/);
    if (sessMatch) {
      const id = decodeURIComponent(sessMatch[1]);
      const state = readLocalState();
      const session = state.sessions.find((s) => s.id === id);
      if (!session) return jsonRes({ error: "Session introuvable." }, 404);

      const sessAttempts = state.attempts
        .filter((a) => a.sessionId === id)
        .map((a) => ({
          ...a,
          part: bank.questionById.get(a.questionId)?.part ?? 5,
        }));

      const listeningAttempts = sessAttempts.filter((a) => a.part <= 4);
      const readingAttempts = sessAttempts.filter((a) => a.part >= 5);
      const eligibleForScaledScore =
        session.mode === "DIAGNOSTIC" || session.mode === "FULL_MOCK";

      const estimate = eligibleForScaledScore
        ? estimateTotalScore({
            listeningCorrect: listeningAttempts.filter((a) => a.isCorrect).length,
            listeningTotal: listeningAttempts.length,
            readingCorrect: readingAttempts.filter((a) => a.isCorrect).length,
            readingTotal: readingAttempts.length,
          })
        : null;

      if (method === "GET") {
        return jsonRes({ session, estimate });
      }

      if (method === "PATCH") {
        const body = parseBody(init) as { durationSec?: number };
        const totalCorrect = sessAttempts.filter((a) => a.isCorrect).length;
        const computedDuration =
          typeof body.durationSec === "number"
            ? Math.max(0, Math.round(body.durationSec))
            : sessAttempts.reduce((sum, a) => sum + a.timeSpentSec, 0);

        let updatedSession: LocalSession = session;
        updateLocalState((draft) => {
          const idx = draft.sessions.findIndex((s) => s.id === id);
          if (idx === -1) return;
          const nowIso = new Date().toISOString();
          updatedSession = {
            ...draft.sessions[idx],
            completedAt: nowIso,
            durationSec: computedDuration,
            totalQuestions: sessAttempts.length || draft.sessions[idx].totalQuestions,
            correctCount: totalCorrect,
            rawListening: estimate?.listening?.rawScore ?? null,
            rawReading: estimate?.reading?.rawScore ?? null,
            scaledListening: estimate?.listening?.central ?? null,
            scaledReading: estimate?.reading?.central ?? null,
            totalScore: estimate?.totalCentral ?? null,
            totalScoreMin: estimate?.totalMin ?? null,
            totalScoreMax: estimate?.totalMax ?? null,
            isPartialEstimate: estimate ? estimate.isPartialEstimate : true,
          };
          draft.sessions[idx] = updatedSession;
          if (
            updatedSession.mode === "DIAGNOSTIC" ||
            updatedSession.mode === "DIAGNOSTIC_PART5"
          ) {
            draft.profile.diagnosticCompletedAt = nowIso;
          }
        });

        return jsonRes({ session: updatedSession, estimate });
      }
    }

    // ==================== /api/reading-sessions ====================
    if (pathname === "/api/reading-sessions" && method === "POST") {
      const parsed = CreateReadingSessionSchema.parse(parseBody(init));
      const state = readLocalState();

      const matchingGroups = bank.groups
        .filter((g) => {
          if (g.part !== parsed.part) return false;
          if (g.reservedMockSlot !== null) return false;
          if (parsed.groupType !== "ALL" && g.groupType !== parsed.groupType) return false;
          if (parsed.difficulty === "900_PLUS" && g.difficulty < 900) return false;
          if (
            parsed.difficulty !== "ALL" &&
            parsed.difficulty !== "900_PLUS" &&
            g.difficulty !== parsed.difficulty
          ) {
            return false;
          }
          return true;
        })
        .map((g) => mergeGroup(g, bank, state, true))
        .filter((g) => g.questions.length > 0);

      if (matchingGroups.length === 0) {
        return jsonRes(
          { error: "Aucun passage actif ne correspond à ces filtres." },
          404
        );
      }

      const selected = shuffle(matchingGroups).slice(
        0,
        Math.min(parsed.maxGroups, matchingGroups.length)
      );
      const totalQuestions = selected.reduce((sum, g) => sum + g.questions.length, 0);

      const session = makeNewSession({
        mode: "PART_PRACTICE",
        title: `Part ${parsed.part} · ${selected.length} passage${
          selected.length > 1 ? "s" : ""
        } (${totalQuestions} q.)${parsed.strictExamMode ? " (Simulation)" : ""}`,
        parts: [parsed.part],
        strictExamMode: parsed.strictExamMode,
        isPartialEstimate: true,
        totalQuestions,
      });

      updateLocalState((draft) => {
        draft.sessions.push(session);
      });

      return jsonRes({ session, groups: selected }, 201);
    }

    // ==================== /api/listening-sessions ====================
    if (pathname === "/api/listening-sessions" && method === "POST") {
      const parsed = CreateListeningSessionSchema.parse(parseBody(init));
      const state = readLocalState();

      if (parsed.part === 1 || parsed.part === 2) {
        const items = bank.questions
          .map((q) => mergeQuestion(q, state))
          .filter((q) => {
            if (q.part !== parsed.part) return false;
            if (q.status !== "ACTIVE") return false;
            if (q.reservedMockSlot !== null) return false;
            if (parsed.difficulty === "900_PLUS" && q.difficulty < 900) return false;
            if (
              parsed.difficulty !== "ALL" &&
              parsed.difficulty !== "900_PLUS" &&
              q.difficulty !== parsed.difficulty
            ) {
              return false;
            }
            if (parsed.accent !== "ALL" && q.accent !== parsed.accent) return false;
            return true;
          });

        if (items.length === 0) {
          return jsonRes(
            { error: `Aucune question Part ${parsed.part} active pour ces filtres.` },
            404
          );
        }

        const selected = shuffle(items).slice(0, Math.min(parsed.limit, items.length));
        const session = makeNewSession({
          mode: "PART_PRACTICE",
          title: `Part ${parsed.part} · ${
            parsed.part === 1 ? "Photographies" : "Question-Réponse"
          } (${selected.length} q.)${
            parsed.strictExamMode ? " (Conditions examen)" : ""
          }`,
          parts: [parsed.part],
          strictExamMode: parsed.strictExamMode,
          isPartialEstimate: true,
          totalQuestions: selected.length,
        });

        updateLocalState((draft) => {
          draft.sessions.push(session);
        });

        return jsonRes({ session, questions: selected }, 201);
      }

      const matchingGroups = bank.groups
        .filter((g) => {
          if (g.part !== parsed.part) return false;
          if (g.reservedMockSlot !== null) return false;
          if (parsed.difficulty === "900_PLUS" && g.difficulty < 900) return false;
          if (
            parsed.difficulty !== "ALL" &&
            parsed.difficulty !== "900_PLUS" &&
            g.difficulty !== parsed.difficulty
          ) {
            return false;
          }
          if (parsed.accent !== "ALL" && g.accent !== parsed.accent) return false;
          return true;
        })
        .map((g) => mergeGroup(g, bank, state, true))
        .filter((g) => g.questions.length > 0);

      if (matchingGroups.length === 0) {
        return jsonRes(
          { error: `Aucun passage Part ${parsed.part} actif pour ces filtres.` },
          404
        );
      }

      const selected = shuffle(matchingGroups).slice(
        0,
        Math.min(parsed.limit, matchingGroups.length)
      );
      const totalQuestions = selected.reduce((sum, g) => sum + g.questions.length, 0);

      const session = makeNewSession({
        mode: "PART_PRACTICE",
        title: `Part ${parsed.part} · ${selected.length} audio${
          selected.length > 1 ? "s" : ""
        } (${totalQuestions} q.)${parsed.strictExamMode ? " (Conditions examen)" : ""}`,
        parts: [parsed.part],
        strictExamMode: parsed.strictExamMode,
        isPartialEstimate: true,
        totalQuestions,
      });

      updateLocalState((draft) => {
        draft.sessions.push(session);
      });

      return jsonRes({ session, groups: selected }, 201);
    }

    // ==================== /api/diagnostic ====================
    if (pathname === "/api/diagnostic" && method === "POST") {
      const state = readLocalState();
      const trainingQs = bank.questions
        .map((q) => mergeQuestion(q, state))
        .filter((q) => q.status === "ACTIVE" && q.isVerified && q.reservedMockSlot === null);
      const trainingGroups = bank.groups
        .filter((g) => g.reservedMockSlot === null)
        .map((g) => mergeGroup(g, bank, state, true));

      const blocks: DiagnosticBlock[] = [];

      for (const q of shuffle(trainingQs.filter((q) => q.part === 2)).slice(0, 8)) {
        blocks.push({ kind: "part2", section: "LISTENING", question: q });
      }
      for (const g of shuffle(
        trainingGroups.filter((g) => g.part === 3 && g.questions.length === 3)
      ).slice(0, 2)) {
        blocks.push({ kind: "listeningGroup", section: "LISTENING", group: g });
      }
      for (const g of shuffle(
        trainingGroups.filter((g) => g.part === 4 && g.questions.length === 3)
      ).slice(0, 2)) {
        blocks.push({ kind: "listeningGroup", section: "LISTENING", group: g });
      }
      for (const q of shuffle(trainingQs.filter((q) => q.part === 5)).slice(0, 7)) {
        blocks.push({ kind: "part5", section: "READING", question: q });
      }
      for (const g of shuffle(
        trainingGroups.filter((g) => g.part === 6 && g.questions.length === 4)
      ).slice(0, 1)) {
        blocks.push({ kind: "readingGroup", section: "READING", group: g });
      }
      const p7Single = shuffle(
        trainingGroups.filter(
          (g) => g.part === 7 && g.groupType === "SINGLE_DOC" && g.questions.length === 4
        )
      ).slice(0, 1);
      const p7Multi = shuffle(
        trainingGroups.filter(
          (g) =>
            g.part === 7 &&
            (g.groupType === "DOUBLE_DOC" || g.groupType === "TRIPLE_DOC") &&
            g.questions.length === 5
        )
      ).slice(0, 1);
      for (const g of [...p7Single, ...p7Multi]) {
        blocks.push({ kind: "readingGroup", section: "READING", group: g });
      }

      const totalQuestions = blocks.reduce(
        (sum, b) => sum + (b.kind === "part2" || b.kind === "part5" ? 1 : b.group.questions.length),
        0
      );
      const listeningCount = blocks
        .filter((b) => b.section === "LISTENING")
        .reduce(
          (s, b) =>
            s + (b.kind === "part2" ? 1 : b.kind === "listeningGroup" ? b.group.questions.length : 0),
          0
        );
      const readingCount = totalQuestions - listeningCount;
      const isMultiPart = listeningCount > 0 && readingCount > 0;

      const session = makeNewSession({
        mode: isMultiPart ? "DIAGNOSTIC" : "DIAGNOSTIC_PART5",
        title: isMultiPart
          ? `Diagnostic complet (${listeningCount} L + ${readingCount} R)`
          : `Diagnostic Part 5 (${totalQuestions} q.)`,
        parts: isMultiPart ? [2, 3, 4, 5, 6, 7] : [5],
        strictExamMode: true,
        isPartialEstimate: true,
        totalQuestions,
      });

      updateLocalState((draft) => {
        draft.sessions.push(session);
      });

      return jsonRes(
        {
          session,
          blocks,
          listeningCount,
          readingCount,
          totalQuestions,
          readingTimeLimitSec: 15 * 60,
        },
        201
      );
    }

    // ==================== /api/mock-exam/availability ====================
    if (pathname === "/api/mock-exam/availability" && method === "GET") {
      return jsonRes(getAvailabilityFromState(bank, readLocalState()));
    }

    // ==================== /api/mock-exam ====================
    if (pathname === "/api/mock-exam" && method === "POST") {
      const body = parseBody(init) as { slot?: number };
      const state = readLocalState();
      const requestedSlot =
        typeof body?.slot === "number" &&
        (RESERVED_MOCK_SLOTS as readonly number[]).includes(body.slot)
          ? (body.slot as ReservedMockSlot)
          : null;

      const availability = getAvailabilityFromState(bank, state);
      const chosenSlot = requestedSlot ?? availability.nextAvailableSlot;
      const chosenSlotMeta = availability.slots.find((s) => s.slot === chosenSlot);

      if (
        !availability.canStart ||
        !chosenSlot ||
        !chosenSlotMeta ||
        chosenSlotMeta.status !== "AVAILABLE"
      ) {
        return jsonRes(
          {
            error:
              "Impossible de démarrer : aucun test blanc réservé non vu n'est disponible. Tes 3 tests blancs fixes ont déjà été passés dans ce navigateur.",
            availability,
          },
          409
        );
      }

      const sortFlat = (a: SerializedQuestion, b: SerializedQuestion) =>
        a.difficulty !== b.difficulty
          ? a.difficulty - b.difficulty
          : (a.externalId ?? a.id).localeCompare(b.externalId ?? b.id);

      const slotQuestions = bank.questions
        .filter((q) => q.reservedMockSlot === chosenSlot && q.isVerified)
        .map((q) => mergeQuestion(q, state))
        .filter((q) => q.status === "ACTIVE");

      const slotGroups = bank.groups
        .filter((g) => g.reservedMockSlot === chosenSlot)
        .map((g) => mergeGroup(g, bank, state, true))
        .filter((g) => g.questions.length > 0);

      const p1 = slotQuestions.filter((q) => q.part === 1).sort(sortFlat);
      const p2 = slotQuestions.filter((q) => q.part === 2).sort(sortFlat);
      const p5 = slotQuestions.filter((q) => q.part === 5).sort(sortFlat);
      const p3 = slotGroups
        .filter((g) => g.part === 3)
        .sort((a, b) => a.difficulty - b.difficulty);
      const p4 = slotGroups
        .filter((g) => g.part === 4)
        .sort((a, b) => a.difficulty - b.difficulty);
      const p6 = slotGroups
        .filter((g) => g.part === 6)
        .sort((a, b) => a.difficulty - b.difficulty);
      const rankP7 = (t: string) => (t === "SINGLE_DOC" ? 0 : t === "DOUBLE_DOC" ? 1 : 2);
      const p7 = slotGroups
        .filter((g) => g.part === 7)
        .sort((a, b) => rankP7(a.groupType) - rankP7(b.groupType));

      const blocks: FullMockBlock[] = [];
      let qNum = 1;

      for (const q of p1) {
        blocks.push({ kind: "part1", section: "LISTENING", part: 1, startNumber: qNum, question: q });
        qNum += 1;
      }
      for (const q of p2) {
        blocks.push({ kind: "part2", section: "LISTENING", part: 2, startNumber: qNum, question: q });
        qNum += 1;
      }
      for (const g of p3) {
        blocks.push({ kind: "listeningGroup", section: "LISTENING", part: 3, startNumber: qNum, group: g });
        qNum += g.questions.length;
      }
      for (const g of p4) {
        blocks.push({ kind: "listeningGroup", section: "LISTENING", part: 4, startNumber: qNum, group: g });
        qNum += g.questions.length;
      }
      for (const q of p5) {
        blocks.push({ kind: "part5", section: "READING", part: 5, startNumber: qNum, question: q });
        qNum += 1;
      }
      for (const g of p6) {
        blocks.push({ kind: "readingGroup", section: "READING", part: 6, startNumber: qNum, group: g });
        qNum += g.questions.length;
      }
      for (const g of p7) {
        blocks.push({ kind: "readingGroup", section: "READING", part: 7, startNumber: qNum, group: g });
        qNum += g.questions.length;
      }

      const totalQuestions = qNum - 1;
      if (totalQuestions !== 200) {
        return jsonRes(
          {
            error: `Le test blanc réservé #${chosenSlot} contient ${totalQuestions} questions au lieu de 200.`,
            availability,
          },
          409
        );
      }

      const session = makeNewSession({
        mode: "FULL_MOCK",
        title: `Test blanc réservé #${chosenSlot} (200 q. · 2 h)`,
        parts: [1, 2, 3, 4, 5, 6, 7],
        strictExamMode: true,
        isPartialEstimate: false,
        totalQuestions: 200,
      });

      updateLocalState((draft) => {
        draft.sessions.push(session);
      });

      return jsonRes(
        {
          session,
          reservedSlot: chosenSlot,
          blocks,
          listeningCount: 100,
          readingCount: 100,
          readingDurationSec: 75 * 60,
          remainingReservedMocksAfterStart: Math.max(0, availability.remainingReservedMocks - 1),
        },
        201
      );
    }

    // ==================== /api/attempts ====================
    if (pathname === "/api/attempts" && method === "POST") {
      const parsed = SubmitAttemptSchema.parse(parseBody(init));
      const base = bank.questionById.get(parsed.questionId);
      if (!base) return jsonRes({ error: "Question introuvable." }, 404);

      let responsePayload: Record<string, unknown> = {};

      updateLocalState((draft) => {
        const mergedQ = mergeQuestion(base, draft);
        const isCorrect = parsed.selectedOption === mergedQ.correctOption;
        const nowIso = new Date().toISOString();

        const attempt = {
          id: genLocalId("att"),
          sessionId: parsed.sessionId,
          questionId: parsed.questionId,
          selectedOption: parsed.selectedOption ?? null,
          isCorrect,
          timeSpentSec: parsed.timeSpentSec,
          audioPlaysCount: parsed.audioPlaysCount,
          flagged: parsed.flagged,
          createdAt: nowIso,
        };
        draft.attempts.push(attempt);

        const prevQSt = draft.questionState[base.id] ?? {
          attemptCount: 0,
          correctCount: 0,
          observedAccuracy: null,
          observedDifficulty: null,
        };
        const nextAttemptCount = prevQSt.attemptCount + 1;
        const nextCorrectCount = prevQSt.correctCount + (isCorrect ? 1 : 0);
        const nextObservedAccuracy = nextCorrectCount / nextAttemptCount;
        const nextObservedDifficulty = recalculateObservedDifficulty({
          initialDifficulty: mergedQ.difficulty as DifficultyLevel,
          previousObservedDifficulty: prevQSt.observedDifficulty,
          attemptCount: nextAttemptCount,
          correctCount: nextCorrectCount,
          lastAttemptCorrect: isCorrect,
          minAttempts: 10,
        });

        draft.questionState[base.id] = {
          ...prevQSt,
          attemptCount: nextAttemptCount,
          correctCount: nextCorrectCount,
          observedAccuracy: nextObservedAccuracy,
          observedDifficulty: nextObservedDifficulty,
        };

        // Category stats
        const cat = mergedQ.category;
        const recentCatAttempts = draft.attempts
          .filter((a) => {
            const q = bank.questionById.get(a.questionId);
            const c = draft.questionState[a.questionId]?.category ?? q?.category;
            return c === cat;
          })
          .slice(-15);

        const existingStat = draft.categoryStats[cat];
        const totalCatAttempts = (existingStat?.totalAttempts ?? 0) + 1;
        const totalCatCorrect = (existingStat?.correctAttempts ?? 0) + (isCorrect ? 1 : 0);
        const recentAccuracy =
          recentCatAttempts.length > 0
            ? recentCatAttempts.filter((a) => a.isCorrect).length / recentCatAttempts.length
            : isCorrect
              ? 1
              : 0;
        const avgTimeSec =
          recentCatAttempts.length > 0
            ? recentCatAttempts.reduce((s, a) => s + a.timeSpentSec, 0) /
              recentCatAttempts.length
            : parsed.timeSpentSec;

        const tp = getTargetProfile(draft.profile.targetScore);
        const readiness = evaluateCategoryReadiness(
          {
            category: cat,
            part: mergedQ.part,
            totalAttempts: totalCatAttempts,
            recentAccuracy,
            avgTimeSec,
          },
          {
            minAttempts: draft.profile.adaptiveMinAttempts,
            threshold: tp.adaptiveThreshold,
            targetScore: tp.targetScore,
          }
        );
        const adaptiveLevel = readiness.adaptiveLevel;

        const categoryPerf = {
          category: cat,
          part: mergedQ.part,
          totalAttempts: totalCatAttempts,
          correctAttempts: totalCatCorrect,
          recentAccuracy,
          avgTimeSec,
          adaptiveLevel,
        };
        draft.categoryStats[cat] = categoryPerf;

        // Auto-add SM-2 flashcard on mistake
        if (!isCorrect) {
          const exists = draft.flashcards.some(
            (c) => c.questionId === base.id && c.type === "ERROR_QUESTION"
          );
          if (!exists) {
            const correctOpt = mergedQ.options.find((o) => o.key === mergedQ.correctOption);
            draft.flashcards.push({
              id: genLocalId("srs"),
              type: "ERROR_QUESTION",
              questionId: base.id,
              vocabWordId: null,
              front: mergedQ.prompt,
              back: `${mergedQ.correctOption}) ${correctOpt?.text ?? ""}`,
              explanationFr: mergedQ.explanationFr,
              audioText: null,
              easeFactor: 2.5,
              intervalDays: 0,
              repetitions: 0,
              lapses: 0,
              nextReviewAt: nowIso,
              lastReviewedAt: null,
              createdAt: nowIso,
            });
          }
        }

        responsePayload = {
          attempt,
          isCorrect,
          correctOption: mergedQ.correctOption,
          explanationFr: mergedQ.explanationFr,
          distractorExplanations: mergedQ.distractorExplanations,
          observedDifficulty: nextObservedDifficulty,
          observedAccuracy: nextObservedAccuracy,
          questionAttemptCount: nextAttemptCount,
          categoryPerformance: categoryPerf,
        };
      });

      return jsonRes(responsePayload);
    }

    // ==================== /api/srs ====================
    if (pathname === "/api/srs" && method === "GET") {
      const state = readLocalState();
      const typeFilter = searchParams.get("type") ?? "ALL";
      const nowMs = Date.now();

      const byType = {
        ERROR_QUESTION: { total: 0, due: 0 },
        VOCABULARY: { total: 0, due: 0 },
        GRAMMAR: { total: 0, due: 0 },
      };

      let dueTotal = 0;
      let mastered = 0;
      let totalLapses = 0;

      for (const c of state.flashcards) {
        const isDue = Date.parse(c.nextReviewAt) <= nowMs;
        if (isDue) dueTotal++;
        if (c.intervalDays >= 14) mastered++;
        totalLapses += c.lapses;
        if (c.type in byType) {
          byType[c.type].total++;
          if (isDue) byType[c.type].due++;
        }
      }

      const filtered =
        typeFilter !== "ALL" && ["ERROR_QUESTION", "VOCABULARY", "GRAMMAR"].includes(typeFilter)
          ? state.flashcards.filter((c) => c.type === typeFilter)
          : state.flashcards;

      const dueCards = filtered
        .filter((c) => Date.parse(c.nextReviewAt) <= nowMs)
        .sort((a, b) => a.nextReviewAt.localeCompare(b.nextReviewAt))
        .slice(0, 100);

      const upcomingCards = filtered
        .filter((c) => Date.parse(c.nextReviewAt) > nowMs)
        .sort((a, b) => a.nextReviewAt.localeCompare(b.nextReviewAt))
        .slice(0, 30);

      return jsonRes({
        total: state.flashcards.length,
        due: dueTotal,
        mastered,
        totalLapses,
        byType,
        dueCards,
        upcomingCards,
      });
    }

    if (pathname === "/api/srs" && method === "POST") {
      const parsed = AddSrsSchema.parse(parseBody(init));
      const nowIso = new Date().toISOString();

      if ("vocabWordId" in parsed) {
        const state = readLocalState();
        const existing = state.flashcards.find(
          (c) => c.vocabWordId === parsed.vocabWordId && c.type === "VOCABULARY"
        );
        if (existing) return jsonRes({ card: existing, alreadyExists: true });

        const word = bank.vocabById.get(parsed.vocabWordId);
        if (!word) return jsonRes({ error: "Mot introuvable." }, 404);

        const card: LocalFlashcard = {
          id: genLocalId("srs"),
          type: "VOCABULARY",
          questionId: null,
          vocabWordId: word.id,
          front: `${word.word} (${word.partOfSpeech})`,
          back: word.translationFr,
          explanationFr: `${word.exampleEn} — ${word.exampleFr}${
            word.toeicTipFr ? ` | Astuce : ${word.toeicTipFr}` : ""
          }`,
          audioText: word.word,
          easeFactor: 2.5,
          intervalDays: 0,
          repetitions: 0,
          lapses: 0,
          nextReviewAt: nowIso,
          lastReviewedAt: null,
          createdAt: nowIso,
        };
        updateLocalState((draft) => {
          draft.flashcards.push(card);
        });
        return jsonRes({ card, alreadyExists: false }, 201);
      }

      if ("grammarSlug" in parsed) {
        const sheet = bank.grammarBySlug.get(parsed.grammarSlug);
        if (!sheet) return jsonRes({ error: "Fiche de grammaire introuvable." }, 404);

        const front = `Grammaire · ${sheet.title}`;
        const state = readLocalState();
        const existing = state.flashcards.find(
          (c) => c.type === "GRAMMAR" && c.front === front
        );
        if (existing) return jsonRes({ card: existing, alreadyExists: true });

        const card: LocalFlashcard = {
          id: genLocalId("srs"),
          type: "GRAMMAR",
          questionId: null,
          vocabWordId: null,
          front,
          back: sheet.summaryFr,
          explanationFr:
            sheet.traps950.length > 0
              ? `Pièges 950 : ${sheet.traps950.join(" • ")}`
              : sheet.summaryFr,
          audioText: null,
          easeFactor: 2.5,
          intervalDays: 0,
          repetitions: 0,
          lapses: 0,
          nextReviewAt: nowIso,
          lastReviewedAt: null,
          createdAt: nowIso,
        };
        updateLocalState((draft) => {
          draft.flashcards.push(card);
        });
        return jsonRes({ card, alreadyExists: false }, 201);
      }

      const card: LocalFlashcard = {
        id: genLocalId("srs"),
        type: parsed.type,
        questionId: null,
        vocabWordId: null,
        front: parsed.front,
        back: parsed.back,
        explanationFr: parsed.explanationFr ?? null,
        audioText: null,
        easeFactor: 2.5,
        intervalDays: 0,
        repetitions: 0,
        lapses: 0,
        nextReviewAt: nowIso,
        lastReviewedAt: null,
        createdAt: nowIso,
      };
      updateLocalState((draft) => {
        draft.flashcards.push(card);
      });
      return jsonRes({ card, alreadyExists: false }, 201);
    }

    // ==================== /api/srs/:cardId/review ====================
    const srsReviewMatch = pathname.match(/^\/api\/srs\/([^/]+)\/review$/);
    if (srsReviewMatch) {
      const cardId = decodeURIComponent(srsReviewMatch[1]);

      if (method === "DELETE") {
        updateLocalState((draft) => {
          draft.flashcards = draft.flashcards.filter((c) => c.id !== cardId);
        });
        return jsonRes({ deleted: true });
      }

      if (method === "POST") {
        const { quality } = ReviewSchema.parse(parseBody(init));
        let updatedCard: LocalFlashcard | null = null;
        updateLocalState((draft) => {
          const idx = draft.flashcards.findIndex((c) => c.id === cardId);
          if (idx === -1) return;
          const card = draft.flashcards[idx];
          const now = new Date();
          const next = computeNextSm2State(
            {
              easeFactor: card.easeFactor,
              intervalDays: card.intervalDays,
              repetitions: card.repetitions,
              lapses: card.lapses,
            },
            quality as Sm2Quality,
            now
          );
          updatedCard = {
            ...card,
            easeFactor: next.easeFactor,
            intervalDays: next.intervalDays,
            repetitions: next.repetitions,
            lapses: next.lapses,
            nextReviewAt: next.nextReviewAt.toISOString(),
            lastReviewedAt: now.toISOString(),
          };
          draft.flashcards[idx] = updatedCard;
        });

        if (!updatedCard) return jsonRes({ error: "Carte SRS introuvable." }, 404);
        return jsonRes({ card: updatedCard });
      }
    }

    // ==================== /api/mode-950 ====================
    if (pathname === "/api/mode-950" && method === "GET") {
      const state = readLocalState();
      const targetProfile = getTargetProfile(state.profile.targetScore);
      const minAttempts = state.profile.adaptiveMinAttempts;
      const threshold = targetProfile.adaptiveThreshold;

      const catList = Object.values(state.categoryStats).sort((a, b) =>
        b.totalAttempts !== a.totalAttempts
          ? b.totalAttempts - a.totalAttempts
          : a.recentAccuracy - b.recentAccuracy
      );

      const readiness = catList.map((c) =>
        evaluateCategoryReadiness(
          {
            category: c.category,
            part: c.part,
            totalAttempts: c.totalAttempts,
            recentAccuracy: c.recentAccuracy,
            avgTimeSec: c.avgTimeSec,
          },
          { minAttempts, threshold, targetScore: targetProfile.targetScore }
        )
      );

      const trainingP5List = bank.questions
        .map((q) => mergeQuestion(q, state))
        .filter(
          (q) =>
            q.part === 5 &&
            q.reservedMockSlot === null &&
            q.status === "ACTIVE" &&
            q.isVerified
        );

      const trainingTargetBand = trainingP5List.filter(
        (q) =>
          q.difficulty >= targetProfile.unlockedDiffMin &&
          q.difficulty <= targetProfile.unlockedDiffMax
      ).length;

      const mockAvailability = getAvailabilityFromState(bank, state);
      const recentDrills = state.sessions
        .filter(
          (s) =>
            ["MODE_950", "SPEED_DRILL", "WEAKNESS_DRILL"].includes(s.mode) &&
            s.completedAt !== null
        )
        .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))
        .slice(0, 8);

      return jsonRes({
        config: { minAttempts, threshold },
        targetProfile,
        readiness,
        unlockedCount: readiness.filter((r) => r.status === "UNLOCKED_950").length,
        weaknessCount: readiness.filter(
          (r) => r.totalAttempts >= 5 && r.recentAccuracy < threshold
        ).length,
        trainingPart5: trainingP5List.length,
        training900Plus: trainingP5List.filter((q) => q.difficulty >= 900).length,
        trainingTargetBand,
        remainingReservedMocks: mockAvailability.remainingReservedMocks,
        trainingAvailableTotal: mockAvailability.trainingAvailableTotal,
        recentDrills,
      });
    }

    if (pathname === "/api/mode-950" && method === "POST") {
      const parsed = LaunchDrillSchema.parse(parseBody(init));
      const state = readLocalState();
      const targetProfile = getTargetProfile(state.profile.targetScore);
      const candidates = bank.questions
        .map((q) => mergeQuestion(q, state))
        .filter(
          (q) =>
            q.part === 5 &&
            q.reservedMockSlot === null &&
            q.status === "ACTIVE" &&
            q.isVerified
        );

      if (candidates.length === 0) {
        return jsonRes(
          { error: "Aucune question d'entraînement Part 5 disponible." },
          404
        );
      }

      const minAttempts = state.profile.adaptiveMinAttempts;
      const threshold = targetProfile.adaptiveThreshold;
      const readinessMap = new Map<string, CategoryReadiness>();
      for (const c of Object.values(state.categoryStats)) {
        readinessMap.set(
          c.category,
          evaluateCategoryReadiness(
            {
              category: c.category,
              part: c.part,
              totalAttempts: c.totalAttempts,
              recentAccuracy: c.recentAccuracy,
              avgTimeSec: c.avgTimeSec,
            },
            { minAttempts, threshold, targetScore: targetProfile.targetScore }
          )
        );
      }

      let selected = candidates;
      let sessionMode: "MODE_950" | "SPEED_DRILL" | "WEAKNESS_DRILL" = "MODE_950";
      let title = "";

      if (parsed.drillType === "SPEED_DRILL") {
        sessionMode = "SPEED_DRILL";
        // Privilégie un mix réaliste aligné sur l'objectif cible (évite de saturer en 950 pour un objectif 650)
        const aligned = candidates.filter(
          (q) => q.effectiveDifficulty <= targetProfile.unlockedDiffMax
        );
        const basePool = aligned.length >= parsed.limit ? aligned : candidates;
        const sorted = [...basePool].sort((a, b) => a.attemptCount - b.attemptCount);
        const pool = shuffle(sorted.slice(0, Math.min(sorted.length, parsed.limit * 2)));
        selected = pool.slice(0, Math.min(parsed.limit, pool.length));
        title = `Drill Vitesse Part 5 (${selected.length} q. · ${parsed.secondsPerQuestion} s/q)`;
      } else if (parsed.drillType === "WEAKNESS_DRILL") {
        sessionMode = "WEAKNESS_DRILL";
        const weakCats = new Set(
          Array.from(readinessMap.values())
            .filter((r) => r.totalAttempts >= 5 && r.recentAccuracy < threshold)
            .map((r) => r.category)
        );
        const weakPool =
          weakCats.size > 0
            ? candidates.filter((q) => weakCats.has(q.category))
            : candidates.filter(
                (q) =>
                  q.effectiveDifficulty >= targetProfile.unlockedDiffMin &&
                  q.effectiveDifficulty <= targetProfile.unlockedDiffMax
              );
        const source = weakPool.length >= 5 ? weakPool : candidates;
        selected = selectAdaptiveCandidates(
          source,
          readinessMap,
          parsed.limit,
          true,
          targetProfile.targetScore
        );
        title =
          weakCats.size > 0
            ? `Drill Faiblesses ciblées (${selected.length} q.)`
            : `Drill Pièges ${targetProfile.tierRangeLabel} (${selected.length} q.)`;
      } else {
        sessionMode = "MODE_950";
        selected = selectAdaptiveCandidates(
          candidates,
          readinessMap,
          parsed.limit,
          true,
          targetProfile.targetScore
        );
        title = `Parcours adaptatif Objectif ${targetProfile.targetScore} (${selected.length} q.)`;
      }

      const session = makeNewSession({
        mode: sessionMode,
        title,
        parts: [5],
        strictExamMode: false,
        isPartialEstimate: true,
        totalQuestions: selected.length,
      });

      updateLocalState((draft) => {
        draft.sessions.push(session);
      });

      return jsonRes(
        {
          session,
          drillType: parsed.drillType,
          secondsPerQuestion: parsed.secondsPerQuestion,
          questions: selected,
        },
        201
      );
    }

    // ==================== /api/vocabulary ====================
    if (pathname === "/api/vocabulary" && method === "GET") {
      const state = readLocalState();
      const theme = searchParams.get("theme");
      const level = searchParams.get("level");
      const search = searchParams.get("search")?.trim().toLowerCase();

      const srsSet = new Set(
        state.flashcards
          .map((c) => c.vocabWordId)
          .filter((id): id is string => Boolean(id))
      );

      const words = bank.vocabulary
        .filter((w) => {
          if (theme && theme !== "ALL" && w.theme !== theme) return false;
          if (level && level !== "ALL" && w.level !== Number(level)) return false;
          if (search) {
            const hay = `${w.word} ${w.translationFr} ${w.exampleEn}`.toLowerCase();
            if (!hay.includes(search)) return false;
          }
          return true;
        })
        .map((w) => ({
          ...w,
          inSrs: srsSet.has(w.id),
        }));

      return jsonRes({ words });
    }

    // ==================== /api/grammar ====================
    if (pathname === "/api/grammar" && method === "GET") {
      return jsonRes({ sheets: bank.grammar });
    }

    return jsonRes({ error: `Route locale inconnue : ${method} ${pathname}` }, 404);
  } catch (error) {
    console.error("apiFetch error:", error);
    return jsonRes(
      { error: error instanceof Error ? error.message : "Erreur interne locale." },
      400
    );
  }
}
