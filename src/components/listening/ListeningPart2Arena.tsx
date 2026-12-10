"use client";
import { apiFetch } from "@/lib/client-store/api";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Headphones,
  Info,
  Lock,
  Play,
  RotateCcw,
  Volume2,
  XCircle,
} from "lucide-react";
import type { SerializedQuestion } from "@/lib/serializers";
import type { OptionKey } from "@/lib/schemas";
import { getCategoryLabel, getCategoryShortLabel, getTrapLabel } from "@/lib/toeic/categories";
import { AudioPlayer } from "./AudioPlayer";
import { ReportModal } from "@/components/quiz/ReportModal";

interface AttemptRecord {
  questionId: string;
  selectedOption: OptionKey | null;
  isCorrect: boolean;
  timeSpentSec: number;
  audioPlaysCount: number;
}

const PART2_KEYS: Array<"A" | "B" | "C"> = ["A", "B", "C"];

export function ListeningPart2Arena() {
  const [phase, setPhase] = useState<"setup" | "running" | "summary">("setup");
  const [limit, setLimit] = useState(12);
  const [difficulty, setDifficulty] = useState("ALL");
  const [accent, setAccent] = useState("ALL");
  const [strictExamMode, setStrictExamMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<SerializedQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<"A" | "B" | "C" | null>(null);
  const [attemptsByQ, setAttemptsByQ] = useState<Record<string, AttemptRecord>>({});
  const [elapsedSec, setElapsedSec] = useState(0);
  const [totalSessionSec, setTotalSessionSec] = useState(0);
  const [playsForCurrent, setPlaysForCurrent] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentQuestion = questions[currentIndex];
  const currentAttempt = currentQuestion ? attemptsByQ[currentQuestion.id] : undefined;
  const isSubmitted = Boolean(currentAttempt);

  useEffect(() => {
    if (phase !== "running" || !currentQuestion || isSubmitted || showReportModal) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setElapsedSec((p) => p + 1);
      setTotalSessionSec((p) => p + 1);
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [phase, currentQuestion, isSubmitted, showReportModal]);

  async function startSession() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/listening-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          part: 2,
          limit,
          difficulty:
            difficulty === "ALL" || difficulty === "900_PLUS"
              ? difficulty
              : Number(difficulty),
          accent,
          strictExamMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Impossible de démarrer Part 2.");

      setSessionId(data.session.id);
      setQuestions(data.questions);
      setCurrentIndex(0);
      setSelectedOption(null);
      setAttemptsByQ({});
      setElapsedSec(0);
      setTotalSessionSec(0);
      setPlaysForCurrent(0);
      setPhase("running");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setLoading(false);
    }
  }

  const finishSession = useCallback(async () => {
    if (sessionId) {
      await apiFetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ durationSec: totalSessionSec }),
      }).catch(() => {});
    }
    setPhase("summary");
  }, [sessionId, totalSessionSec]);

  const handleValidate = useCallback(async () => {
    if (!sessionId || !currentQuestion || !selectedOption || isSubmitted || submitting) return;
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          questionId: currentQuestion.id,
          selectedOption,
          timeSpentSec: elapsedSec,
          audioPlaysCount: playsForCurrent,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Validation impossible.");

      const updated: Record<string, AttemptRecord> = {
        ...attemptsByQ,
        [currentQuestion.id]: {
          questionId: currentQuestion.id,
          selectedOption,
          isCorrect: data.isCorrect,
          timeSpentSec: elapsedSec,
          audioPlaysCount: playsForCurrent,
        },
      };
      setAttemptsByQ(updated);

      if (strictExamMode) {
        if (currentIndex + 1 < questions.length) {
          setCurrentIndex((i) => i + 1);
          setSelectedOption(null);
          setElapsedSec(0);
          setPlaysForCurrent(0);
        } else {
          await finishSession();
        }
      }
    } finally {
      setSubmitting(false);
    }
  }, [
    sessionId,
    currentQuestion,
    selectedOption,
    isSubmitted,
    submitting,
    elapsedSec,
    playsForCurrent,
    attemptsByQ,
    strictExamMode,
    currentIndex,
    questions.length,
    finishSession,
  ]);

  const handleNext = useCallback(async () => {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setSelectedOption(null);
      setElapsedSec(0);
      setPlaysForCurrent(0);
    } else {
      await finishSession();
    }
  }, [currentIndex, questions.length, finishSession]);

  useEffect(() => {
    if (phase !== "running" || !currentQuestion || showReportModal) return;
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toUpperCase();
      if (!isSubmitted) {
        if (k === "A" || k === "1") setSelectedOption("A");
        if (k === "B" || k === "2") setSelectedOption("B");
        if (k === "C" || k === "3") setSelectedOption("C");
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (!isSubmitted && selectedOption) void handleValidate();
        else if (isSubmitted) void handleNext();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, currentQuestion, isSubmitted, selectedOption, showReportModal, handleValidate, handleNext]);

  const summary = useMemo(() => {
    const recs = questions
      .map((q) => ({ question: q, attempt: attemptsByQ[q.id] }))
      .filter((x): x is { question: SerializedQuestion; attempt: AttemptRecord } => Boolean(x.attempt));
    const total = recs.length;
    const correct = recs.filter((r) => r.attempt.isCorrect).length;
    const byCat = new Map<string, { total: number; correct: number }>();
    for (const r of recs) {
      const prev = byCat.get(r.question.category) ?? { total: 0, correct: 0 };
      byCat.set(r.question.category, {
        total: prev.total + 1,
        correct: prev.correct + (r.attempt.isCorrect ? 1 : 0),
      });
    }
    return {
      recs,
      total,
      correct,
      accuracyPct: total > 0 ? Math.round((correct / total) * 100) : 0,
      byCat: Array.from(byCat.entries()),
    };
  }, [questions, attemptsByQ]);

  if (phase === "setup") {
    return (
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="mx-auto max-w-4xl flex items-center justify-between">
            <Link
              href="/practice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Catalogue Entraînement</span>
            </Link>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
              Apex950 · Listening Part 2
            </span>
          </div>
        </header>

        <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300 mb-2">
                <Headphones className="h-3.5 w-3.5" />
                Listening · Part 2 (Question-Réponse · 3 choix A / B / C)
              </span>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Entraînement Part 2 (Audio uniquement)
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Comme au vrai TOEIC, les 3 propositions A, B, C ne sont <strong>jamais affichées avant réponse</strong>. Pièges sonores, homophones et réponses indirectes 900/950 avec voix neurales US, UK, AUS et CAN.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Questions
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[10, 15, 25].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setLimit(n)}
                      className={`rounded-xl border py-2 text-sm font-bold transition ${
                        limit === n
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Niveau
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">Tous niveaux</option>
                  <option value="600">600</option>
                  <option value="750">750</option>
                  <option value="900_PLUS">900+ / Réponses indirectes</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Accent
                </label>
                <select
                  value={accent}
                  onChange={(e) => setAccent(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">Tous (US / UK / AU / CA)</option>
                  <option value="US">Américain (US)</option>
                  <option value="UK">Britannique (UK)</option>
                  <option value="AU">Australien (AUS)</option>
                  <option value="CA">Canadien (CAN)</option>
                </select>
              </div>
            </div>

            <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 cursor-pointer dark:border-slate-800 dark:bg-slate-900/60">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Conditions examen (1 seule écoute · sans retour arrière · correction à la fin)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  En entraînement, la transcription et l&apos;analyse des pièges s&apos;affichent après chaque validation.
                </p>
              </div>
              <input
                type="checkbox"
                checked={strictExamMode}
                onChange={(e) => setStrictExamMode(e.target.checked)}
                className="h-4 w-4 mt-1 accent-blue-600"
              />
            </label>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={startSession}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{loading ? "Préparation..." : "Démarrer la Part 2"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "summary") {
    return (
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="mx-auto max-w-5xl flex items-center justify-between">
            <Link
              href="/practice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Catalogue Entraînement</span>
            </Link>
            <button
              type="button"
              onClick={() => setPhase("setup")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Nouvelle série Part 2</span>
            </button>
          </div>
        </header>

        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 space-y-6">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 border border-sky-200">
                  Résultats · Listening Part 2
                </span>
                <h1 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
                  {summary.correct} / {summary.total} bonnes réponses
                </h1>
              </div>
              <div className="rounded-2xl border border-blue-200 bg-blue-50/70 px-6 py-4 text-center">
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                  Réussite Part 2
                </div>
                <div className="font-mono text-3xl font-extrabold text-blue-700">
                  {summary.accuracyPct} %
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
              <span>Pas de score /990 sur une seule partie. Utilise le diagnostic complet (40 q.) pour obtenir ta fourchette /990.</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {summary.byCat.map(([cat, st]) => (
                <div key={cat} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="text-xs text-slate-500">{getCategoryShortLabel(cat)}</div>
                  <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                    {st.correct}/{st.total} ({Math.round((st.correct / st.total) * 100)} %)
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-2.5">
            <h2 className="font-bold text-slate-900 dark:text-white mb-2">
              Transcriptions & corrections détaillées
            </h2>
            {summary.recs.map(({ question, attempt }, idx) => (
              <details
                key={question.id}
                open={!attempt.isCorrect}
                className={`group rounded-2xl border p-4 ${
                  attempt.isCorrect
                    ? "border-slate-200 dark:border-slate-800"
                    : "border-rose-200 bg-rose-50/35 dark:border-rose-500/30 dark:bg-rose-950/15"
                }`}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold">
                  <div className="flex items-center gap-2 min-w-0">
                    {attempt.isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                    )}
                    <span className="font-mono text-xs text-slate-400">
                      Q{idx + 1} · {question.accent}
                    </span>
                    <span className="truncate">{question.prompt}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs shrink-0">
                    <span className={attempt.isCorrect ? "text-emerald-700" : "text-rose-700"}>
                      {attempt.isCorrect ? attempt.selectedOption : `${attempt.selectedOption} → ${question.correctOption}`}
                    </span>
                    <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
                  </div>
                </summary>
                <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
                  <p className="text-slate-700 dark:text-slate-300">{question.explanationFr}</p>
                  <div className="grid gap-1.5">
                    {PART2_KEYS.map((k) => {
                      const opt = question.options.find((o) => o.key === k);
                      return (
                        <div
                          key={k}
                          className={`rounded-lg px-3 py-1.5 border ${
                            k === question.correctOption
                              ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                              : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400"
                          }`}
                        >
                          <strong>{k}) {opt?.text}</strong> — {question.distractorExplanations[k]}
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
    );
  }

  if (!currentQuestion) return null;
  const showCorrection = isSubmitted && !strictExamMode;
  const trapLabel = getTrapLabel(currentQuestion.trapType);
  const segments = currentQuestion.audioScript ?? [
    { gender: "female" as const, accent: currentQuestion.accent ?? "US", text: currentQuestion.prompt },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md px-4 sm:px-6 py-3 dark:border-slate-800 dark:bg-[#0f172a]/95">
        <div className="mx-auto max-w-5xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/practice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quitter</span>
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-700 border border-sky-200">
                  Part 2
                </span>
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  Question {currentIndex + 1} sur {questions.length}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Options audio uniquement · Niv. {currentQuestion.difficulty}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-500 hover:border-amber-300 hover:text-amber-700 dark:border-slate-700"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Signaler</span>
          </button>
        </div>
      </header>

      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 space-y-5">
        {/* Lecteur audio */}
        <AudioPlayer
          segments={segments}
          cachedUrl={currentQuestion.audioCachePath}
          cachePrefix={currentQuestion.externalId ?? currentQuestion.id.slice(0, 8)}
          accent={currentQuestion.accent}
          strictOnePlay={strictExamMode}
          canRevealTranscript={showCorrection}
          autoResetKey={currentQuestion.id}
          onPlayCountChange={setPlaysForCurrent}
        />

        {/* Zone réponse : 3 bulles A/B/C SANS texte avant validation */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
              <Volume2 className="h-4 w-4 text-blue-600" />
              Écoute la question et les 3 propositions (A, B, C), puis coche la bonne bulle
            </span>
            {strictExamMode && (
              <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                <Lock className="h-3 w-3" />
                Audio seul
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            {PART2_KEYS.map((key) => {
              const isSelected =
                (isSubmitted ? currentAttempt?.selectedOption : selectedOption) === key;
              const isRight = key === currentQuestion.correctOption;

              let cls =
                "border-slate-200 bg-slate-50 hover:border-blue-400 text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200";
              if (showCorrection && isRight) {
                cls = "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100";
              } else if (showCorrection && isSelected && !isRight) {
                cls = "border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-500/20 dark:text-rose-100";
              } else if (isSelected) {
                cls = "border-blue-600 bg-blue-600 text-white shadow-sm";
              }

              return (
                <button
                  key={key}
                  type="button"
                  disabled={isSubmitted}
                  onClick={() => setSelectedOption(key)}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 py-5 font-mono transition ${cls}`}
                >
                  <span className="text-2xl font-extrabold">{key}</span>
                  <span className="text-[11px] font-sans opacity-80">
                    Proposition {key}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex justify-end">
            {!isSubmitted ? (
              <button
                type="button"
                disabled={!selectedOption || submitting}
                onClick={handleValidate}
                className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
              >
                {submitting ? "Validation..." : "Valider (Entrée)"}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <span>
                  {currentIndex + 1 < questions.length ? "Question suivante" : "Voir mes résultats"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Correction immédiate (mode entraînement uniquement) */}
        {showCorrection && currentAttempt && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {currentAttempt.isCorrect ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : (
                  <XCircle className="h-5 w-5 text-rose-600" />
                )}
                <span className="font-bold text-slate-900 dark:text-white">
                  {currentAttempt.isCorrect
                    ? "Bonne réponse !"
                    : `Mauvaise réponse — La bonne option était ${currentQuestion.correctOption}`}
                </span>
              </div>
              {trapLabel && (
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-200">
                  Piège : {trapLabel}
                </span>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm dark:border-slate-800 dark:bg-slate-900/60">
              <p className="font-bold text-slate-900 dark:text-white mb-1">
                Question entendue : « {currentQuestion.prompt} »
              </p>
              <p className="text-slate-700 dark:text-slate-300">
                <strong>{getCategoryLabel(currentQuestion.category)} :</strong>{" "}
                {currentQuestion.explanationFr}
              </p>
            </div>

            <div className="space-y-2 text-xs sm:text-sm">
              {PART2_KEYS.map((k) => {
                const opt = currentQuestion.options.find((o) => o.key === k);
                const isRight = k === currentQuestion.correctOption;
                return (
                  <div
                    key={k}
                    className={`rounded-xl border px-3.5 py-2.5 ${
                      isRight
                        ? "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-100"
                        : "border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300"
                    }`}
                  >
                    <strong className="font-mono mr-1.5">{k})</strong>
                    <span className="font-semibold mr-1.5">{opt?.text} —</span>
                    <span>{currentQuestion.distractorExplanations[k]}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Progression sans retour arrière en mode examen */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827] flex flex-wrap gap-1.5">
          {questions.map((q, idx) => {
            const done = Boolean(attemptsByQ[q.id]);
            const cur = idx === currentIndex;
            const canClick = !strictExamMode;
            return (
              <button
                key={q.id}
                type="button"
                disabled={!canClick}
                onClick={() => {
                  if (!canClick) return;
                  setCurrentIndex(idx);
                  setSelectedOption(null);
                  setElapsedSec(0);
                }}
                className={`h-8 w-8 rounded-lg border font-mono text-xs font-bold transition ${
                  cur
                    ? "border-2 border-blue-600 bg-blue-50 text-blue-700"
                    : done
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900"
                } ${!canClick ? "cursor-default" : ""}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {showReportModal && (
        <ReportModal
          questionId={currentQuestion.id}
          onClose={() => setShowReportModal(false)}
          onReported={() => {}}
        />
      )}
    </div>
  );
}
