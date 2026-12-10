"use client";
import { apiFetch } from "@/lib/client-store/api";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flag,
  Info,
  Keyboard,
  Pencil,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  XCircle,
} from "lucide-react";
import type { SerializedQuestion } from "@/lib/serializers";
import type { OptionKey } from "@/lib/schemas";
import {
  getCategoryLabel,
  getCategoryShortLabel,
  getTrapLabel,
  TOEIC_CATEGORIES,
} from "@/lib/toeic/categories";
import { ReportModal } from "./ReportModal";
import { QuestionEditorModal } from "./QuestionEditorModal";
import { useBankAndState } from "@/lib/client-store/useBankAndState";
import { getTargetProfile } from "@/lib/toeic/target-profile";

interface AttemptRecord {
  questionId: string;
  selectedOption: OptionKey | null;
  isCorrect: boolean;
  timeSpentSec: number;
  observedDifficulty: number | null;
  observedAccuracy: number;
  questionAttemptCount: number;
}

interface Part5ArenaProps {
  initialDifficulty?: string;
  initialLimit?: number;
  initialCategory?: string;
}

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

function difficultyBadgeClass(diff: number) {
  if (diff >= 950)
    return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30";
  if (diff >= 900)
    return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30";
  if (diff >= 750)
    return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30";
  return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30";
}

export function Part5Arena({
  initialDifficulty = "ALL",
  initialLimit = 15,
  initialCategory = "ALL",
}: Part5ArenaProps) {
  const { state: localState } = useBankAndState();
  const targetProfile = getTargetProfile(localState.profile.targetScore);
  const userTargetSec = targetProfile.part5TargetSec;

  // Configuration de session
  const [phase, setPhase] = useState<"setup" | "running" | "summary">("setup");
  const [limit, setLimit] = useState(initialLimit);
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [category, setCategory] = useState(initialCategory);
  const [speedMode, setSpeedMode] = useState(true);
  const [examSimulationMode, setExamSimulationMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // État de la session active
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<SerializedQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [draftSelections, setDraftSelections] = useState<Record<string, OptionKey>>({});
  const [attemptsByQ, setAttemptsByQ] = useState<Record<string, AttemptRecord>>({});
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const [elapsedByQ, setElapsedByQ] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [totalSessionSec, setTotalSessionSec] = useState(0);

  // Modales qualité
  const [showReportModal, setShowReportModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentQuestion = questions[currentIndex];
  const currentAttempt = currentQuestion ? attemptsByQ[currentQuestion.id] : undefined;
  const currentDraft = currentQuestion ? draftSelections[currentQuestion.id] ?? null : null;
  const currentElapsed = currentQuestion ? elapsedByQ[currentQuestion.id] ?? 0 : 0;
  const isCurrentSubmitted = Boolean(currentAttempt);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  // Chrono par question (en pause dès que la question est validée ou qu'une modale est ouverte)
  useEffect(() => {
    if (
      phase !== "running" ||
      !currentQuestion ||
      isCurrentSubmitted ||
      showEditModal ||
      showReportModal
    ) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    const qId = currentQuestion.id;
    timerRef.current = setInterval(() => {
      setElapsedByQ((prev) => ({ ...prev, [qId]: (prev[qId] ?? 0) + 1 }));
      setTotalSessionSec((prev) => prev + 1);
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [phase, currentQuestion, isCurrentSubmitted, showEditModal, showReportModal]);

  async function startSession() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: speedMode ? "SPEED_DRILL" : "PART_PRACTICE",
          strictExamMode: examSimulationMode,
          parts: [5],
          limit,
          difficulty:
            difficulty === "ALL" || difficulty === "900_PLUS"
              ? difficulty
              : Number(difficulty),
          category,
          title: `Part 5 · ${
            difficulty === "900_PLUS"
              ? "Pièges 900+"
              : difficulty === "ALL"
                ? "Mix niveaux"
                : `Niveau ${difficulty}`
          }${examSimulationMode ? " (Simulation)" : ""}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Impossible de démarrer la session.");
      }

      setSessionId(data.session.id);
      setQuestions(data.questions);
      setCurrentIndex(0);
      setDraftSelections({});
      setAttemptsByQ({});
      setFlaggedIds({});
      setElapsedByQ({});
      setTotalSessionSec(0);
      setPhase("running");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setLoading(false);
    }
  }

  const finishSession = useCallback(async () => {
    if (sessionId) {
      try {
        await apiFetch(`/api/sessions/${sessionId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ durationSec: totalSessionSec }),
        });
      } catch {
        // ignore network hiccup on local finish
      }
    }
    setPhase("summary");
  }, [sessionId, totalSessionSec]);

  const handleValidate = useCallback(async () => {
    if (
      !sessionId ||
      !currentQuestion ||
      !currentDraft ||
      isCurrentSubmitted ||
      submitting
    ) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch("/api/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          questionId: currentQuestion.id,
          selectedOption: currentDraft,
          timeSpentSec: currentElapsed,
          flagged: Boolean(flaggedIds[currentQuestion.id]),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Validation impossible.");
      }

      const record: AttemptRecord = {
        questionId: currentQuestion.id,
        selectedOption: currentDraft,
        isCorrect: data.isCorrect,
        timeSpentSec: currentElapsed,
        observedDifficulty: data.observedDifficulty ?? null,
        observedAccuracy: data.observedAccuracy ?? 0,
        questionAttemptCount: data.questionAttemptCount ?? 1,
      };

      const updatedAttempts = { ...attemptsByQ, [currentQuestion.id]: record };
      setAttemptsByQ(updatedAttempts);

      // En mode simulation (pas de correction avant la fin), avance directement à la prochaine non répondue
      if (examSimulationMode) {
        const nextUnansweredIdx = questions.findIndex(
          (q, idx) => idx > currentIndex && !updatedAttempts[q.id]
        );
        if (nextUnansweredIdx !== -1) {
          setCurrentIndex(nextUnansweredIdx);
        } else {
          const allDone = questions.every((q) => Boolean(updatedAttempts[q.id]));
          if (allDone) {
            await finishSession();
          } else {
            const firstUnanswered = questions.findIndex((q) => !updatedAttempts[q.id]);
            if (firstUnanswered !== -1) setCurrentIndex(firstUnanswered);
          }
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.");
    } finally {
      setSubmitting(false);
    }
  }, [
    sessionId,
    currentQuestion,
    currentDraft,
    isCurrentSubmitted,
    submitting,
    currentElapsed,
    flaggedIds,
    attemptsByQ,
    examSimulationMode,
    questions,
    currentIndex,
    finishSession,
    showToast,
  ]);

  const handleNext = useCallback(async () => {
    const nextUnanswered = questions.findIndex(
      (q, idx) => idx > currentIndex && !attemptsByQ[q.id]
    );
    if (nextUnanswered !== -1) {
      setCurrentIndex(nextUnanswered);
      return;
    }
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex(currentIndex + 1);
      return;
    }
    const anyUnanswered = questions.findIndex((q) => !attemptsByQ[q.id]);
    if (anyUnanswered !== -1) {
      setCurrentIndex(anyUnanswered);
      return;
    }
    await finishSession();
  }, [questions, currentIndex, attemptsByQ, finishSession]);

  const toggleFlag = useCallback(() => {
    if (!currentQuestion) return;
    setFlaggedIds((prev) => ({
      ...prev,
      [currentQuestion.id]: !prev[currentQuestion.id],
    }));
  }, [currentQuestion]);

  // Raccourcis clavier (A/B/C/D, 1-4, Entrée, F marquer, R signaler)
  useEffect(() => {
    if (phase !== "running" || !currentQuestion || showEditModal || showReportModal) return;

    function onKeyDown(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const key = e.key.toUpperCase();
      if (!isCurrentSubmitted) {
        if (key === "A" || key === "1")
          setDraftSelections((p) => ({ ...p, [currentQuestion.id]: "A" }));
        if (key === "B" || key === "2")
          setDraftSelections((p) => ({ ...p, [currentQuestion.id]: "B" }));
        if (key === "C" || key === "3")
          setDraftSelections((p) => ({ ...p, [currentQuestion.id]: "C" }));
        if (key === "D" || key === "4")
          setDraftSelections((p) => ({ ...p, [currentQuestion.id]: "D" }));
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (!isCurrentSubmitted && currentDraft) {
          void handleValidate();
        } else if (isCurrentSubmitted) {
          void handleNext();
        }
      }
      if (key === "F" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        toggleFlag();
      }
      if (key === "R" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShowReportModal(true);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    phase,
    currentQuestion,
    isCurrentSubmitted,
    currentDraft,
    showEditModal,
    showReportModal,
    handleValidate,
    handleNext,
    toggleFlag,
  ]);

  async function handleDisableCurrent() {
    if (!currentQuestion) return;
    const res = await apiFetch(`/api/questions/${currentQuestion.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_status", status: "DISABLED" }),
    });
    if (res.ok) {
      setQuestions((prev) =>
        prev.map((q) => (q.id === currentQuestion.id ? { ...q, status: "DISABLED" } : q))
      );
      showToast("Question désactivée : exclue des prochaines séries.");
    }
  }

  const answeredCount = Object.keys(attemptsByQ).length;
  const allAnswered = questions.length > 0 && answeredCount === questions.length;

  const summaryStats = useMemo(() => {
    const records = questions
      .map((q) => ({ question: q, attempt: attemptsByQ[q.id] }))
      .filter((x): x is { question: SerializedQuestion; attempt: AttemptRecord } =>
        Boolean(x.attempt)
      );
    const total = records.length;
    const correct = records.filter((r) => r.attempt.isCorrect).length;
    const avgTime =
      total > 0
        ? Math.round(records.reduce((s, r) => s + r.attempt.timeSpentSec, 0) / total)
        : 0;
    const underTarget = records.filter(
      (r) => r.attempt.timeSpentSec <= userTargetSec
    ).length;

    const byCat = new Map<string, { total: number; correct: number }>();
    for (const r of records) {
      const prev = byCat.get(r.question.category) ?? { total: 0, correct: 0 };
      byCat.set(r.question.category, {
        total: prev.total + 1,
        correct: prev.correct + (r.attempt.isCorrect ? 1 : 0),
      });
    }
    return {
      records,
      total,
      correct,
      accuracyPct: total > 0 ? Math.round((correct / total) * 100) : 0,
      avgTime,
      underTarget,
      byCat: Array.from(byCat.entries()),
    };
  }, [questions, attemptsByQ, userTargetSec]);

  function renderPrompt(question: SerializedQuestion) {
    const parts = question.prompt.split("_____");
    const chosenText = question.options.find((o) => o.key === currentDraft)?.text;
    const correctText = question.options.find((o) => o.key === question.correctOption)?.text;
    const showCorrectionNow = isCurrentSubmitted && !examSimulationMode;

    return (
      <p className="text-lg sm:text-xl leading-relaxed font-medium text-slate-900 dark:text-slate-100">
        {parts[0]}
        <span
          className={`inline-block mx-1 rounded-lg px-3 py-0.5 font-bold border-2 transition ${
            showCorrectionNow
              ? "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-500/60 dark:bg-emerald-500/15 dark:text-emerald-300"
              : chosenText
                ? "border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-500/20 dark:text-blue-200"
                : "border-dashed border-blue-400 bg-blue-50/50 text-blue-600 dark:border-blue-500/50 dark:bg-blue-500/10 dark:text-blue-300"
          }`}
        >
          {showCorrectionNow ? correctText : chosenText ?? "________"}
        </span>
        {parts.slice(1).join("_____")}
      </p>
    );
  }

  // ==================== PHASE 1 : CONFIGURATION ====================
  if (phase === "setup") {
    return (
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="mx-auto max-w-4xl flex items-center justify-between">
            <Link
              href="/practice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Catalogue Entraînement</span>
            </Link>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
              Apex950 · Part 5
            </span>
          </div>
        </header>

        <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300 mb-2">
                <Sparkles className="h-3.5 w-3.5" />
                Reading · Part 5 (Phrases à compléter)
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Configurer ta série Part 5
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Interface fidèle à la feuille de réponse avec bulles A/B/C/D, grille de navigation et chrono cible ≤ {userTargetSec} s (Objectif {targetProfile.targetScore}).
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Nombre de questions
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[10, 15, 30, 36].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setLimit(n)}
                      className={`rounded-xl border py-2.5 text-sm font-bold transition ${
                        limit === n
                          ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Niveau de difficulté
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">Tous niveaux (600 → 950)</option>
                  <option value="600">Fondamentaux (600)</option>
                  <option value="750">Intermédiaire+ (750)</option>
                  <option value="900">Avancé (900)</option>
                  <option value="900_PLUS">Excellence (900+ / 950)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Catégorie grammaticale / lexicale
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">Toutes les catégories Part 5</option>
                  {Object.values(TOEIC_CATEGORIES)
                    .filter((c) => c.parts.includes(5))
                    .filter(
                      (c, idx, arr) =>
                        arr.findIndex((x) => x.labelFr === c.labelFr) === idx
                    )
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.labelFr}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 cursor-pointer dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-start gap-2.5">
                  <Timer className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Chrono vitesse (≤ {userTargetSec} s)
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Alerte visuelle au-delà de {userTargetSec} s par question (Objectif {targetProfile.targetScore}).
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={speedMode}
                  onChange={(e) => setSpeedMode(e.target.checked)}
                  className="h-4 w-4 mt-1 accent-blue-600"
                />
              </label>

              <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 cursor-pointer dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-start gap-2.5">
                  <Flag className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Correction à la fin uniquement
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Simule les conditions examen (sans indice immédiat).
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={examSimulationMode}
                  onChange={(e) => setExamSimulationMode(e.target.checked)}
                  className="h-4 w-4 mt-1 accent-blue-600"
                />
              </label>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Keyboard className="h-4 w-4" />
                <span>
                  <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                    A–D
                  </kbd>{" "}
                  choisir ·{" "}
                  <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                    Entrée
                  </kbd>{" "}
                  valider ·{" "}
                  <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                    F
                  </kbd>{" "}
                  marquer
                </span>
              </div>
              <button
                type="button"
                onClick={startSession}
                disabled={loading}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition disabled:opacity-50"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>{loading ? "Préparation..." : "Démarrer la série"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== PHASE 3 : RÉSULTATS (SANS SCORE /990) ====================
  if (phase === "summary") {
    return (
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="mx-auto max-w-5xl flex items-center justify-between">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Tableau de bord</span>
            </Link>
            <button
              type="button"
              onClick={() => setPhase("setup")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Nouvelle série Part 5</span>
            </button>
          </div>
        </header>

        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 space-y-6">
          {/* Bandeau Résultats : % de réussite Part 5 (jamais de /990 sur une seule partie) */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
                  Résultats · Reading Part 5
                </span>
                <h1 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
                  {summaryStats.correct} / {summaryStats.total} bonnes réponses
                </h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Temps moyen : <strong className="font-mono">{summaryStats.avgTime} s/question</strong> ·{" "}
                  {summaryStats.underTarget}/{summaryStats.total} sous la cible des {userTargetSec} s
                </p>
              </div>

              <div className="rounded-2xl border border-blue-200 bg-blue-50/70 px-6 py-4 text-center dark:border-blue-500/30 dark:bg-blue-500/10">
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                  Réussite Part 5
                </div>
                <div className="mt-0.5 font-mono text-3xl font-extrabold text-blue-700 dark:text-blue-200">
                  {summaryStats.accuracyPct} %
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              <Info className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span>
                Aucun score /990 n&apos;est extrapolé à partir d&apos;une seule partie. La fourchette estimée /990 s&apos;affiche uniquement après un <strong>test diagnostic</strong> ou un <strong>test blanc complet</strong>.
              </span>
            </div>

            {/* Détail par catégorie */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {summaryStats.byCat.map(([cat, stat]) => {
                const pct = Math.round((stat.correct / stat.total) * 100);
                return (
                  <div
                    key={cat}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
                      {getCategoryShortLabel(cat)}
                    </div>
                    <div
                      className={`mt-1 font-mono text-sm font-bold ${
                        pct >= 85
                          ? "text-emerald-600 dark:text-emerald-400"
                          : pct >= 60
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {stat.correct}/{stat.total} ({pct} %)
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Liste des questions avec correction dépliable */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Correction détaillée question par question
            </h2>
            <div className="space-y-2.5">
              {summaryStats.records.map(({ question, attempt }, idx) => (
                <details
                  key={question.id}
                  open={!attempt.isCorrect}
                  className={`group rounded-2xl border p-4 transition ${
                    attempt.isCorrect
                      ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40"
                      : "border-rose-200 bg-rose-50/40 dark:border-rose-500/30 dark:bg-rose-950/15"
                  }`}
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {attempt.isCorrect ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                      )}
                      <span className="font-mono text-xs text-slate-400">Q{idx + 1}</span>
                      <span className="truncate">{question.prompt}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono text-xs">
                      <span
                        className={
                          attempt.isCorrect
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-rose-700 dark:text-rose-400"
                        }
                      >
                        {attempt.isCorrect
                          ? `${attempt.selectedOption} · ${attempt.timeSpentSec}s`
                          : `Ta rép. ${attempt.selectedOption ?? "—"} · Bonne : ${question.correctOption}`}
                      </span>
                      <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
                    </div>
                  </summary>

                  <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5 text-xs sm:text-sm">
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      <strong>Explication :</strong> {question.explanationFr}
                    </p>
                    <div className="grid gap-1.5">
                      {OPTION_KEYS.map((key) => {
                        const opt = question.options.find((o) => o.key === key);
                        const isRight = key === question.correctOption;
                        const isWrongPick = key === attempt.selectedOption && !isRight;
                        return (
                          <div
                            key={key}
                            className={`rounded-xl border px-3 py-2 text-xs ${
                              isRight
                                ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                                : isWrongPick
                                  ? "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200"
                                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400"
                            }`}
                          >
                            <span className="font-mono font-bold mr-1.5">{key})</span>
                            <span className="font-semibold mr-1.5">{opt?.text} —</span>
                            <span>{question.distractorExplanations[key]}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== PHASE 2 : ÉCRAN D'EXERCICE FORMAT EXAMEN ====================
  if (!currentQuestion) return null;

  const targetSec = userTargetSec;
  const isFlagged = Boolean(flaggedIds[currentQuestion.id]);
  const showImmediateCorrection = isCurrentSubmitted && !examSimulationMode;
  const trapLabel = getTrapLabel(currentQuestion.trapType);

  const timerClass =
    currentElapsed >= targetSec
      ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
      : currentElapsed >= targetSec - 5
        ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
        : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300";

  return (
    <div className="min-h-screen flex flex-col">
      {/* En-tête examen fixe */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md px-4 sm:px-6 py-3 dark:border-slate-800 dark:bg-[#0f172a]/95">
        <div className="mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/practice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quitter</span>
            </Link>
            <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block" />
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
                  Part 5
                </span>
                <span className="font-bold text-sm text-slate-900 dark:text-white hidden sm:inline">
                  Phrases à compléter
                </span>
                {examSimulationMode && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Simulation
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Question <strong className="font-mono">{currentIndex + 1}</strong> sur{" "}
                <strong className="font-mono">{questions.length}</strong> ·{" "}
                {getCategoryShortLabel(currentQuestion.category)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {speedMode && (
              <div
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-bold ${timerClass}`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>
                  {String(Math.floor(currentElapsed / 60)).padStart(2, "0")}:
                  {String(currentElapsed % 60).padStart(2, "0")}
                </span>
                <span className="font-normal opacity-75">/ {targetSec}s</span>
              </div>
            )}

            <button
              type="button"
              onClick={toggleFlag}
              title="Marquer cette question (raccourci F)"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                isFlagged
                  ? "border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-500/60 dark:bg-amber-500/20 dark:text-amber-200"
                  : "border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isFlagged ? "Marquée" : "Marquer"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Corps centré + Grille de navigation latérale */}
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Zone question centrée (8 colonnes) */}
        <div className="lg:col-span-8 space-y-5">
          {toast && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200">
              {toast}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-6">
            {/* Métadonnées + outils qualité */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold text-slate-500 dark:text-slate-400">
                  {currentQuestion.externalId ?? `Q${currentIndex + 1}`}
                </span>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  {getCategoryShortLabel(currentQuestion.category)}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono font-bold ${difficultyBadgeClass(
                    currentQuestion.effectiveDifficulty
                  )}`}
                >
                  Niv. {currentQuestion.effectiveDifficulty}
                  {currentQuestion.observedDifficulty !== null ? " (réel)" : ""}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <button
                  type="button"
                  onClick={() => setShowReportModal(true)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-500/15 dark:hover:text-amber-300 transition"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Signaler</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowEditModal(true)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-blue-500/15 dark:hover:text-blue-300 transition"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Modifier</span>
                </button>
                <button
                  type="button"
                  onClick={handleDisableCurrent}
                  disabled={currentQuestion.status === "DISABLED"}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/15 dark:hover:text-rose-300 transition disabled:opacity-40"
                >
                  <Ban className="h-3.5 w-3.5" />
                  <span>{currentQuestion.status === "DISABLED" ? "Désactivée" : "Désactiver"}</span>
                </button>
              </div>
            </div>

            {/* Énoncé */}
            {renderPrompt(currentQuestion)}

            {/* Bulles A/B/C/D façon feuille de réponse */}
            <div className="space-y-2.5">
              {currentQuestion.options.map((opt) => {
                const isSelected =
                  (isCurrentSubmitted ? currentAttempt?.selectedOption : currentDraft) ===
                  opt.key;
                const isCorrectOpt = opt.key === currentQuestion.correctOption;

                let rowCls =
                  "border-slate-200 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/40 text-slate-800 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-blue-500/60 dark:text-slate-200";
                let bubbleCls =
                  "border-slate-300 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-300";

                if (showImmediateCorrection && isCorrectOpt) {
                  rowCls =
                    "border-emerald-400 bg-emerald-50 text-emerald-950 dark:border-emerald-500/60 dark:bg-emerald-500/15 dark:text-emerald-100";
                  bubbleCls = "border-emerald-600 bg-emerald-600 text-white";
                } else if (showImmediateCorrection && isSelected && !isCorrectOpt) {
                  rowCls =
                    "border-rose-400 bg-rose-50 text-rose-950 dark:border-rose-500/60 dark:bg-rose-500/15 dark:text-rose-100";
                  bubbleCls = "border-rose-600 bg-rose-600 text-white";
                } else if (isSelected) {
                  rowCls =
                    "border-blue-600 bg-blue-50/80 text-blue-950 ring-1 ring-blue-500/30 dark:border-blue-500 dark:bg-blue-500/15 dark:text-blue-100";
                  bubbleCls = "border-blue-600 bg-blue-600 text-white";
                }

                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={isCurrentSubmitted}
                    onClick={() =>
                      setDraftSelections((prev) => ({
                        ...prev,
                        [currentQuestion.id]: opt.key,
                      }))
                    }
                    className={`w-full flex items-center gap-4 rounded-2xl border px-4 py-3.5 text-left transition ${rowCls}`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 font-mono text-sm font-bold transition ${bubbleCls}`}
                    >
                      {opt.key}
                    </span>
                    <span className="font-semibold text-sm sm:text-base">{opt.text}</span>
                  </button>
                );
              })}
            </div>

            {/* Barre d'actions */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
                <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                  A–D
                </kbd>{" "}
                choisir ·{" "}
                <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 dark:border-slate-700 dark:bg-slate-800">
                  Entrée
                </kbd>{" "}
                {isCurrentSubmitted ? "suivante" : "valider"}
              </p>

              <div className="ml-auto flex items-center gap-2">
                {!isCurrentSubmitted ? (
                  <button
                    type="button"
                    disabled={!currentDraft || submitting}
                    onClick={handleValidate}
                    className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition disabled:opacity-40"
                  >
                    {submitting ? "Validation..." : "Valider la réponse"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition"
                  >
                    <span>{allAnswered ? "Voir mes résultats" : "Question suivante"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Correction immédiate (uniquement hors mode simulation) */}
          {showImmediateCorrection && currentAttempt && (
            <div
              className={`rounded-2xl border p-6 space-y-4 shadow-xs ${
                currentAttempt.isCorrect
                  ? "border-emerald-200 bg-white dark:border-emerald-500/40 dark:bg-emerald-950/15"
                  : "border-rose-200 bg-white dark:border-rose-500/40 dark:bg-rose-950/15"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {currentAttempt.isCorrect ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                  )}
                  <h2 className="font-bold text-slate-900 dark:text-white">
                    {currentAttempt.isCorrect
                      ? `Bonne réponse ! (${currentAttempt.timeSpentSec} s)`
                      : `Mauvaise réponse — La bonne option était ${currentQuestion.correctOption} (${currentAttempt.timeSpentSec} s)`}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {trapLabel && (
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                      Piège : {trapLabel}
                    </span>
                  )}
                  {currentAttempt.observedDifficulty !== null && (
                    <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      Difficulté réelle : {currentAttempt.observedDifficulty}
                    </span>
                  )}
                  {!currentAttempt.isCorrect && (
                    <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
                      Ajoutée aux révisions SRS
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Pourquoi {currentQuestion.correctOption} est correcte ·{" "}
                    {getCategoryLabel(currentQuestion.category)}
                  </p>
                  {currentQuestion.grammarSlug && (
                    <Link
                      href={`/grammar/${currentQuestion.grammarSlug}`}
                      target="_blank"
                      className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Voir la fiche de grammaire →
                    </Link>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {currentQuestion.explanationFr}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Analyse option par option
                </p>
                <div className="grid gap-2">
                  {OPTION_KEYS.map((key) => {
                    const opt = currentQuestion.options.find((o) => o.key === key);
                    const isRight = key === currentQuestion.correctOption;
                    const isWrongPick = key === currentAttempt.selectedOption && !isRight;
                    return (
                      <div
                        key={key}
                        className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm ${
                          isRight
                            ? "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-100"
                            : isWrongPick
                              ? "border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-100"
                              : "border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300"
                        }`}
                      >
                        <span className="font-mono font-bold mr-2">{key})</span>
                        <span className="font-semibold mr-2">{opt?.text} —</span>
                        <span>{currentQuestion.distractorExplanations[key]}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Grille de navigation des questions (4 colonnes) */}
        <aside className="lg:col-span-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Navigation des questions
            </h3>
            <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
              {answeredCount} / {questions.length}
            </span>
          </div>

          <div className="grid grid-cols-6 gap-2">
            {questions.map((q, idx) => {
              const isCurrent = idx === currentIndex;
              const isDone = Boolean(attemptsByQ[q.id]);
              const isQFlagged = Boolean(flaggedIds[q.id]);

              let cls =
                "border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400";
              if (isCurrent && isQFlagged) {
                cls =
                  "border-2 border-blue-600 bg-amber-400 text-slate-950 ring-2 ring-blue-500/30";
              } else if (isCurrent) {
                cls =
                  "border-2 border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-500/20 dark:text-blue-200";
              } else if (isQFlagged) {
                cls =
                  "border-amber-400 bg-amber-400 text-slate-950 dark:border-amber-500 dark:bg-amber-500 dark:text-slate-950";
              } else if (isDone) {
                cls = "border-blue-600 bg-blue-600 text-white";
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-9 rounded-xl border font-mono text-xs font-bold transition ${cls}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {/* Légende */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-blue-600 inline-block" /> Répondu
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-amber-400 inline-block" /> Marqué
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border-2 border-blue-600 bg-blue-50 inline-block" />{" "}
              En cours
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-slate-300 bg-slate-100 inline-block" />{" "}
              Non répondu
            </div>
          </div>

          {answeredCount > 0 && (
            <button
              type="button"
              onClick={finishSession}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 transition dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Terminer et voir le bilan ({answeredCount}/{questions.length})
            </button>
          )}
        </aside>
      </div>

      {/* Modales */}
      {showReportModal && (
        <ReportModal
          questionId={currentQuestion.id}
          onClose={() => setShowReportModal(false)}
          onReported={() => {
            setQuestions((prev) =>
              prev.map((q) =>
                q.id === currentQuestion.id
                  ? { ...q, status: "FLAGGED", reportedCount: q.reportedCount + 1 }
                  : q
              )
            );
            showToast("Erreur signalée : question marquée à vérifier dans Banque & Qualité.");
          }}
        />
      )}

      {showEditModal && (
        <QuestionEditorModal
          question={currentQuestion}
          onClose={() => setShowEditModal(false)}
          onSaved={(updated) => {
            setQuestions((prev) =>
              prev.map((q) => (q.id === updated.id ? updated : q))
            );
            showToast("Question mise à jour dans la base locale.");
          }}
        />
      )}
    </div>
  );
}
