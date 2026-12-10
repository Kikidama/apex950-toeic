"use client";
import { apiFetch } from "@/lib/client-store/api";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Headphones,
  Info,
  Play,
  RotateCcw,
  XCircle,
} from "lucide-react";
import type { SerializedQuestion, SerializedQuestionGroup } from "@/lib/serializers";
import type { OptionKey } from "@/lib/schemas";
import { getCategoryShortLabel } from "@/lib/toeic/categories";
import { AudioPlayer } from "./AudioPlayer";
import { GraphicCard } from "./GraphicCard";

interface AttemptRecord {
  questionId: string;
  selectedOption: OptionKey | null;
  isCorrect: boolean;
  timeSpentSec: number;
}

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

export function ListeningGroupArena({ part }: { part: 3 | 4 }) {
  const [phase, setPhase] = useState<"setup" | "running" | "summary">("setup");
  const [limit, setLimit] = useState(4);
  const [difficulty, setDifficulty] = useState("ALL");
  const [accent, setAccent] = useState("ALL");
  const [strictExamMode, setStrictExamMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [groups, setGroups] = useState<SerializedQuestionGroup[]>([]);
  const [groupIndex, setGroupIndex] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, OptionKey>>({});
  const [attemptsByQ, setAttemptsByQ] = useState<Record<string, AttemptRecord>>({});
  const [groupElapsedSec, setGroupElapsedSec] = useState(0);
  const [totalSessionSec, setTotalSessionSec] = useState(0);
  const [playsForGroup, setPlaysForGroup] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentGroup = groups[groupIndex];
  const isGroupSubmitted = Boolean(
    currentGroup && currentGroup.questions.every((q) => Boolean(attemptsByQ[q.id]))
  );
  const allDraftsSelected = Boolean(
    currentGroup && currentGroup.questions.every((q) => Boolean(drafts[q.id]))
  );

  useEffect(() => {
    if (phase !== "running" || !currentGroup || isGroupSubmitted) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setGroupElapsedSec((p) => p + 1);
      setTotalSessionSec((p) => p + 1);
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [phase, currentGroup, isGroupSubmitted]);

  async function startSession() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/listening-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          part,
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
      if (!res.ok) throw new Error(data.error ?? `Impossible de démarrer Part ${part}.`);

      setSessionId(data.session.id);
      setGroups(data.groups);
      setGroupIndex(0);
      setDrafts({});
      setAttemptsByQ({});
      setGroupElapsedSec(0);
      setTotalSessionSec(0);
      setPlaysForGroup(0);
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

  async function validateGroup() {
    if (!sessionId || !currentGroup || !allDraftsSelected || isGroupSubmitted || submitting) return;
    setSubmitting(true);
    try {
      const perQSec = Math.max(1, Math.round(groupElapsedSec / currentGroup.questions.length));
      const newRecords: Record<string, AttemptRecord> = { ...attemptsByQ };

      for (const q of currentGroup.questions) {
        const selectedOption = drafts[q.id] ?? null;
        const res = await apiFetch("/api/attempts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            questionId: q.id,
            selectedOption,
            timeSpentSec: perQSec,
            audioPlaysCount: playsForGroup,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          newRecords[q.id] = {
            questionId: q.id,
            selectedOption,
            isCorrect: data.isCorrect,
            timeSpentSec: perQSec,
          };
        }
      }
      setAttemptsByQ(newRecords);

      if (strictExamMode) {
        if (groupIndex + 1 < groups.length) {
          setGroupIndex((i) => i + 1);
          setGroupElapsedSec(0);
          setPlaysForGroup(0);
        } else {
          await finishSession();
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function nextGroup() {
    if (groupIndex + 1 < groups.length) {
      setGroupIndex((i) => i + 1);
      setGroupElapsedSec(0);
      setPlaysForGroup(0);
    } else {
      await finishSession();
    }
  }

  const summary = useMemo(() => {
    const flat: Array<{ group: SerializedQuestionGroup; question: SerializedQuestion; attempt: AttemptRecord }> = [];
    for (const g of groups) {
      for (const q of g.questions) {
        const a = attemptsByQ[q.id];
        if (a) flat.push({ group: g, question: q, attempt: a });
      }
    }
    const total = flat.length;
    const correct = flat.filter((r) => r.attempt.isCorrect).length;
    return {
      flat,
      total,
      correct,
      accuracyPct: total > 0 ? Math.round((correct / total) * 100) : 0,
    };
  }, [groups, attemptsByQ]);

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
              Apex950 · Listening Part {part}
            </span>
          </div>
        </header>

        <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300 mb-2">
                <Headphones className="h-3.5 w-3.5" />
                Listening · Part {part} ({part === 3 ? "Conversations · 3 q. / dialogue" : "Monologues · 3 q. / annonce"})
              </span>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Entraînement Part {part}
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Lecteur audio multi-accents (US, UK, AUS, CAN) + support visuel en haut, les 3 questions en dessous. Transcription dévoilée uniquement après validation.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Passages audio
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[2, 4, 8].map((n) => (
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
                  <option value="900_PLUS">900+ / Intention implicite</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Accent principal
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
                  Conditions examen (1 écoute max · sans retour arrière · correction à la fin)
                </p>
                <p className="text-xs text-slate-500">
                  En entraînement, la transcription complète et les explications FR s&apos;affichent après chaque dialogue.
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
              <span>{loading ? "Chargement..." : `Démarrer la Part ${part}`}</span>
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
              <span>Nouvelle série Part {part}</span>
            </button>
          </div>
        </header>

        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 space-y-6">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 border border-sky-200">
                  Résultats · Listening Part {part}
                </span>
                <h1 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
                  {summary.correct} / {summary.total} bonnes réponses
                </h1>
              </div>
              <div className="rounded-2xl border border-blue-200 bg-blue-50/70 px-6 py-4 text-center">
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                  Réussite Part {part}
                </div>
                <div className="font-mono text-3xl font-extrabold text-blue-700">
                  {summary.accuracyPct} %
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
              <span>Pas de score /990 sur une seule partie.</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-2.5">
            <h2 className="font-bold text-slate-900 dark:text-white mb-2">
              Correction détaillée
            </h2>
            {summary.flat.map(({ group, question, attempt }, idx) => (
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
                      Q{idx + 1} · {group.title}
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
                    {OPTION_KEYS.map((k) => {
                      const opt = question.options.find((o) => o.key === k);
                      return (
                        <div
                          key={k}
                          className={`rounded-lg px-3 py-1.5 border ${
                            k === question.correctOption
                              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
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

  if (!currentGroup) return null;
  const showCorrection = isGroupSubmitted && !strictExamMode;
  const segments = currentGroup.audioScript ?? [];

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
                  Part {part}
                </span>
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  {part === 3 ? "Dialogue" : "Monologue"} {groupIndex + 1} / {groups.length} ·{" "}
                  {currentGroup.title}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Niv. {currentGroup.difficulty} · {currentGroup.questions.length} questions
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Layout validé Parts 3/4 : Audio + Visuel EN HAUT, les 3 questions EN DESSOUS */}
      <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 space-y-5">
        <AudioPlayer
          segments={segments}
          cachedUrl={currentGroup.audioCachePath}
          cachePrefix={`p${part}-${currentGroup.id.slice(0, 8)}`}
          accent={currentGroup.accent}
          strictOnePlay={strictExamMode}
          canRevealTranscript={showCorrection}
          autoResetKey={currentGroup.id}
          onPlayCountChange={setPlaysForGroup}
          examQuestionAudios={
            strictExamMode
              ? currentGroup.questions.map((q, idx) => ({
                  index: idx + 1,
                  label: `Question ${groupIndex * 3 + idx + 1}`,
                  prompt: q.prompt,
                  audioUrl: q.audioCachePath,
                  accent: q.accent ?? currentGroup.accent,
                }))
              : undefined
          }
          questionPauseSec={8}
        />

        {currentGroup.visual && <GraphicCard visual={currentGroup.visual} />}

        {/* Les 3 questions en dessous */}
        <div className="space-y-4">
          {currentGroup.questions.map((q, qIdx) => {
            const att = attemptsByQ[q.id];
            const picked = isGroupSubmitted ? att?.selectedOption : drafts[q.id];

            return (
              <div
                key={q.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                    Question {groupIndex * 3 + qIdx + 1}
                  </span>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    {getCategoryShortLabel(q.category)}
                  </span>
                </div>

                <p className="text-base font-bold text-slate-900 dark:text-white">
                  {q.prompt}
                </p>

                <div className="grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt) => {
                    const isSelected = picked === opt.key;
                    const isRight = opt.key === q.correctOption;

                    let rowCls =
                      "border-slate-200 bg-slate-50/70 hover:border-blue-400 text-slate-800 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200";
                    let bubbleCls =
                      "border-slate-300 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-300";

                    if (showCorrection && isRight) {
                      rowCls = "border-emerald-400 bg-emerald-50 text-emerald-950 dark:bg-emerald-500/15 dark:text-emerald-100";
                      bubbleCls = "border-emerald-600 bg-emerald-600 text-white";
                    } else if (showCorrection && isSelected && !isRight) {
                      rowCls = "border-rose-400 bg-rose-50 text-rose-950 dark:bg-rose-500/15 dark:text-rose-100";
                      bubbleCls = "border-rose-600 bg-rose-600 text-white";
                    } else if (isSelected) {
                      rowCls = "border-blue-600 bg-blue-50 text-blue-950 dark:bg-blue-500/15 dark:text-blue-100";
                      bubbleCls = "border-blue-600 bg-blue-600 text-white";
                    }

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={isGroupSubmitted}
                        onClick={() => setDrafts((p) => ({ ...p, [q.id]: opt.key }))}
                        className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition ${rowCls}`}
                      >
                        <span
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 font-mono text-xs font-bold ${bubbleCls}`}
                        >
                          {opt.key}
                        </span>
                        <span className="text-sm font-medium leading-snug">{opt.text}</span>
                      </button>
                    );
                  })}
                </div>

                {showCorrection && att && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs space-y-2 dark:border-slate-800 dark:bg-slate-900/60">
                    <p className="font-bold text-slate-900 dark:text-white">
                      {att.isCorrect ? "✓ Correct" : `✗ Bonne réponse : ${q.correctOption}`} —{" "}
                      <span className="font-normal text-slate-700 dark:text-slate-300">
                        {q.explanationFr}
                      </span>
                    </p>
                    <div className="grid gap-1">
                      {OPTION_KEYS.map((k) => (
                        <div key={k} className="text-slate-600 dark:text-slate-400">
                          <strong className="font-mono">{k})</strong> {q.distractorExplanations[k]}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Action principale du passage */}
        <div className="flex justify-end pb-8">
          {!isGroupSubmitted ? (
            <button
              type="button"
              disabled={!allDraftsSelected || submitting}
              onClick={validateGroup}
              className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-40"
            >
              {submitting ? "Validation..." : "Valider les 3 réponses"}
            </button>
          ) : (
            <button
              type="button"
              onClick={nextGroup}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-blue-700"
            >
              <span>
                {groupIndex + 1 < groups.length ? "Passage audio suivant" : "Voir mes résultats"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
