"use client";
import { apiFetch } from "@/lib/client-store/api";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Image as ImageIcon,
  Info,
  Play,
  RotateCcw,
  XCircle,
} from "lucide-react";
import type { SerializedQuestion } from "@/lib/serializers";
import type { OptionKey } from "@/lib/schemas";
import { getCategoryShortLabel } from "@/lib/toeic/categories";
import { AudioPlayer } from "./AudioPlayer";

interface AttemptRecord {
  questionId: string;
  selectedOption: OptionKey | null;
  isCorrect: boolean;
  timeSpentSec: number;
}

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

export function ListeningPart1Arena() {
  const [phase, setPhase] = useState<"setup" | "running" | "summary">("setup");
  const [limit, setLimit] = useState(6);
  const [difficulty, setDifficulty] = useState("ALL");
  const [accent, setAccent] = useState("ALL");
  const [strictExamMode, setStrictExamMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<SerializedQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [draft, setDraft] = useState<OptionKey | null>(null);
  const [attempts, setAttempts] = useState<Record<string, AttemptRecord>>({});
  const [elapsedSec, setElapsedSec] = useState(0);
  const [totalSessionSec, setTotalSessionSec] = useState(0);
  const [playsForQ, setPlaysForQ] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentQ = questions[currentIndex];
  const currentAttempt = currentQ ? attempts[currentQ.id] : undefined;

  useEffect(() => {
    if (phase !== "running" || !currentQ || currentAttempt) {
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
  }, [phase, currentQ, currentAttempt]);

  async function startSession() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/listening-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          part: 1,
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
      if (!res.ok) throw new Error(data.error ?? "Impossible de démarrer Part 1.");

      setSessionId(data.session.id);
      setQuestions(data.questions);
      setCurrentIndex(0);
      setDraft(null);
      setAttempts({});
      setElapsedSec(0);
      setTotalSessionSec(0);
      setPlaysForQ(0);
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

  async function validateAnswer(opt: OptionKey) {
    if (!sessionId || !currentQ || currentAttempt || submitting) return;
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          questionId: currentQ.id,
          selectedOption: opt,
          timeSpentSec: Math.max(1, elapsedSec),
          audioPlaysCount: playsForQ,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setAttempts((prev) => ({
          ...prev,
          [currentQ.id]: {
            questionId: currentQ.id,
            selectedOption: opt,
            isCorrect: data.isCorrect,
            timeSpentSec: Math.max(1, elapsedSec),
          },
        }));

        if (strictExamMode) {
          if (currentIndex + 1 < questions.length) {
            setCurrentIndex((i) => i + 1);
            setDraft(null);
            setElapsedSec(0);
            setPlaysForQ(0);
          } else {
            await finishSession();
          }
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function nextQuestion() {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setDraft(null);
      setElapsedSec(0);
      setPlaysForQ(0);
    } else {
      await finishSession();
    }
  }

  const summary = useMemo(() => {
    const list = Object.values(attempts);
    const total = list.length;
    const correct = list.filter((a) => a.isCorrect).length;
    return {
      total,
      correct,
      accuracyPct: total > 0 ? Math.round((correct / total) * 100) : 0,
    };
  }, [attempts]);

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
              Apex950 · Listening Part 1
            </span>
          </div>
        </header>

        <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300 mb-2">
                <ImageIcon className="h-3.5 w-3.5" />
                Listening · Part 1 (Photographies · 4 propositions audio uniquement)
              </span>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Entraînement Part 1
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Observe la scène et écoute les 4 phrases (A, B, C, D). Les textes des propositions restent masqués jusqu&apos;à la validation, comme à l&apos;examen officiel.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Questions
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[6, 12, 18].map((n) => (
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
                  <option value="600">600 · Fondations</option>
                  <option value="750">750 · Intermédiaire+</option>
                  <option value="900">900 · Avancé</option>
                  <option value="950">950 · Expert</option>
                  <option value="900_PLUS">900–950 uniquement</option>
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
                  <option value="ALL">Tous (US, UK, AUS, CAN)</option>
                  <option value="US">Américain (US)</option>
                  <option value="UK">Britannique (UK)</option>
                  <option value="AU">Australien (AUS)</option>
                  <option value="CA">Canadien (CAN)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900/50">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  Mode conditions examen (1 écoute max · sans correction immédiate)
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  En entraînement normal : réécoute possible et correction immédiate après validation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStrictExamMode((v) => !v)}
                className={`rounded-full px-3.5 py-1.5 font-bold transition ${
                  strictExamMode
                    ? "bg-amber-500 text-white"
                    : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {strictExamMode ? "Examen strict ON" : "Entraînement"}
              </button>
            </div>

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
              <span>{loading ? "Chargement..." : `Lancer la série Part 1 (${limit} q.)`}</span>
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
              <span>Catalogue</span>
            </Link>
            <button
              type="button"
              onClick={() => setPhase("setup")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Nouvelle série</span>
            </button>
          </div>
        </header>

        <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 space-y-6">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
              <Info className="h-3.5 w-3.5" />
              Bilan Part 1 · Score /990 réservé au Diagnostic et au Test blanc
            </span>
            <h1 className="text-3xl font-extrabold font-mono text-slate-900 dark:text-white">
              {summary.accuracyPct} %{" "}
              <span className="text-base font-sans font-medium text-slate-500">
                ({summary.correct} / {summary.total} bonnes réponses)
              </span>
            </h1>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Correction détaillée ({questions.length} photographies)
            </h2>
            {questions.map((q, idx) => {
              const att = attempts[q.id];
              return (
                <details
                  key={q.id}
                  open={!att?.isCorrect}
                  className="group rounded-xl border border-slate-200/90 bg-slate-50/40 p-4 dark:border-slate-800 dark:bg-slate-900/30"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {att?.isCorrect ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                      )}
                      <span className="font-mono text-xs font-bold text-slate-500">Q{idx + 1}</span>
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                        {q.imageAltFr ?? q.prompt}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                          att?.isCorrect ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {att?.isCorrect ? att.selectedOption : `${att?.selectedOption ?? "—"} → ${q.correctOption}`}
                      </span>
                      <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
                    </div>
                  </summary>
                  <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
                    <p className="text-slate-700 dark:text-slate-300">{q.explanationFr}</p>
                    <div className="grid gap-1.5">
                      {OPTION_KEYS.map((k) => {
                        const opt = q.options.find((o) => o.key === k);
                        return (
                          <div
                            key={k}
                            className={`rounded-lg px-3 py-1.5 border ${
                              k === q.correctOption
                                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                                : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400"
                            }`}
                          >
                            <strong>{k}) {opt?.text}</strong> — {q.distractorExplanations[k]}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (!currentQ) return null;
  const showCorrection = Boolean(currentAttempt && !strictExamMode);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md px-4 sm:px-6 py-3 dark:border-slate-800 dark:bg-[#0f172a]/95">
        <div className="mx-auto max-w-4xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/practice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quitter</span>
            </Link>
            <span className="rounded-md bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-700 border border-sky-200">
              Part 1
            </span>
            <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
              Photo {currentIndex + 1} / {questions.length}
            </span>
          </div>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            Niv. {currentQ.difficulty} · {getCategoryShortLabel(currentQ.category)}
          </span>
        </div>
      </header>

      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 space-y-5">
        {/* Visuel Part 1 */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
          {currentQ.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentQ.imageUrl}
              alt={currentQ.imageAltFr ?? "Photographie TOEIC Part 1"}
              className="w-full max-h-[380px] object-contain bg-slate-50 dark:bg-slate-900"
            />
          ) : (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">
              Visuel indisponible
            </div>
          )}
        </div>

        {/* Lecteur audio */}
        <AudioPlayer
          segments={currentQ.audioScript ?? []}
          cachedUrl={currentQ.audioCachePath}
          cachePrefix={currentQ.externalId ?? currentQ.id}
          accent={currentQ.accent}
          strictOnePlay={strictExamMode}
          canRevealTranscript={showCorrection}
          autoResetKey={currentQ.id}
          onPlayCountChange={setPlaysForQ}
        />

        {/* 4 bulles A/B/C/D strictement AUDIO UNIQUEMENT avant validation */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Choisis la phrase qui décrit le mieux l&apos;image (A, B, C ou D · audio uniquement)
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {OPTION_KEYS.map((k) => {
              const isSelected = (currentAttempt?.selectedOption ?? draft) === k;
              const isRight = k === currentQ.correctOption;

              let cls =
                "border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200";
              if (showCorrection && isRight) {
                cls = "border-emerald-500 bg-emerald-50 text-emerald-900 font-bold dark:bg-emerald-500/20 dark:text-emerald-200";
              } else if (showCorrection && isSelected && !isRight) {
                cls = "border-rose-500 bg-rose-50 text-rose-900 font-bold dark:bg-rose-500/20 dark:text-rose-200";
              } else if (isSelected) {
                cls = "border-blue-600 bg-blue-600 text-white font-bold shadow-xs";
              }

              return (
                <button
                  key={k}
                  type="button"
                  disabled={Boolean(currentAttempt) || submitting}
                  onClick={() => setDraft(k)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-2xl border py-4 transition ${cls}`}
                >
                  <span className="font-mono text-lg font-extrabold">{k}</span>
                  <span className="text-[11px] opacity-80">Proposition {k}</span>
                </button>
              );
            })}
          </div>

          {!currentAttempt ? (
            <button
              type="button"
              disabled={!draft || submitting}
              onClick={() => draft && validateAnswer(draft)}
              className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition disabled:opacity-40"
            >
              {submitting ? "Validation..." : "Valider ma réponse"}
            </button>
          ) : (
            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              {showCorrection && (
                <div className="space-y-2.5 text-xs sm:text-sm">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {currentAttempt.isCorrect
                      ? `Bonne réponse (${currentQ.correctOption}) !`
                      : `Réponse attendue : ${currentQ.correctOption} (tu as choisi ${currentAttempt.selectedOption})`}
                  </p>
                  <p className="text-slate-700 dark:text-slate-300">{currentQ.explanationFr}</p>
                  <div className="grid gap-1.5 text-xs">
                    {OPTION_KEYS.map((k) => {
                      const opt = currentQ.options.find((o) => o.key === k);
                      return (
                        <div
                          key={k}
                          className={`rounded-xl border px-3 py-2 ${
                            k === currentQ.correctOption
                              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                              : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400"
                          }`}
                        >
                          <strong>{k}) {opt?.text}</strong> — {currentQ.distractorExplanations[k]}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={nextQuestion}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <span>
                  {currentIndex + 1 < questions.length ? "Photo suivante" : "Voir le bilan Part 1"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
