"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  FileText,
  Headphones,
  HelpCircle,
  Info,
  Lock,
  Play,
  XCircle,
} from "lucide-react";
import { apiFetch, type DiagnosticBlock } from "@/lib/client-store/api";
import type { OptionKey } from "@/lib/schemas";
import type { SerializedQuestion } from "@/lib/serializers";
import type { TotalScoreEstimate } from "@/lib/toeic/scoring";
import { AudioPlayer } from "@/components/listening/AudioPlayer";
import { GraphicCard } from "@/components/listening/GraphicCard";
import { DocumentViewer } from "@/components/reading/DocumentViewer";

export function DiagnosticRunner() {
  const [phase, setPhase] = useState<
    "intro" | "running" | "transition" | "submitting" | "results"
  >("intro");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<DiagnosticBlock[]>([]);
  const [listeningCount, setListeningCount] = useState(0);
  const [readingCount, setReadingCount] = useState(0);
  const [blockIndex, setBlockIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionKey>>({});
  const [readingTimeLeft, setReadingTimeLeft] = useState(900);
  const [totalDurationSec, setTotalDurationSec] = useState(0);
  const [estimate, setEstimate] = useState<TotalScoreEstimate | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileReadingTab, setMobileReadingTab] = useState<"doc" | "question">("doc");

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentBlock = blocks[blockIndex];

  const allQuestions = useMemo(() => {
    const out: SerializedQuestion[] = [];
    for (const b of blocks) {
      if (b.kind === "part2" || b.kind === "part5") out.push(b.question);
      else out.push(...b.group.questions);
    }
    return out;
  }, [blocks]);

  const firstReadingBlockIdx = useMemo(
    () => blocks.findIndex((b) => b.section === "READING"),
    [blocks]
  );

  async function startDiagnostic() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/diagnostic", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Impossible de lancer le diagnostic.");
      setSessionId(data.session.id);
      setBlocks(data.blocks);
      setListeningCount(data.listeningCount ?? 0);
      setReadingCount(data.readingCount ?? 0);
      setBlockIndex(0);
      setAnswers({});
      setReadingTimeLeft(data.readingTimeLimitSec ?? 900);
      setTotalDurationSec(0);
      setEstimate(null);
      setPhase("running");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setLoading(false);
    }
  }

  const submitAll = useCallback(async () => {
    if (!sessionId || phase === "submitting" || phase === "results") return;
    setPhase("submitting");
    try {
      const perQSec = Math.max(1, Math.round(totalDurationSec / Math.max(1, allQuestions.length)));
      for (const q of allQuestions) {
        await apiFetch("/api/attempts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            questionId: q.id,
            selectedOption: answers[q.id] ?? null,
            timeSpentSec: perQSec,
          }),
        });
      }

      const res = await apiFetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ durationSec: totalDurationSec }),
      });
      const data = await res.json();
      if (res.ok && data.estimate) {
        setEstimate(data.estimate);
      }
      setPhase("results");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de la finalisation.");
      setPhase("running");
    }
  }, [sessionId, phase, totalDurationSec, allQuestions, answers]);

  useEffect(() => {
    if (phase !== "running" || !currentBlock) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setTotalDurationSec((p) => p + 1);
      if (currentBlock.section === "READING") {
        setReadingTimeLeft((prev) => {
          if (prev <= 1) {
            void submitAll();
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [phase, currentBlock, submitAll]);

  function handleNextBlock() {
    if (!currentBlock) return;
    const nextIdx = blockIndex + 1;
    if (nextIdx >= blocks.length) {
      void submitAll();
      return;
    }
    if (currentBlock.section === "LISTENING" && blocks[nextIdx].section === "READING") {
      setBlockIndex(nextIdx);
      setPhase("transition");
      return;
    }
    setBlockIndex(nextIdx);
  }

  const resultsByPart = useMemo(() => {
    const map = new Map<number, { total: number; correct: number }>();
    for (const q of allQuestions) {
      const ok = answers[q.id] === q.correctOption;
      const cur = map.get(q.part) ?? { total: 0, correct: 0 };
      map.set(q.part, { total: cur.total + 1, correct: cur.correct + (ok ? 1 : 0) });
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [allQuestions, answers]);

  // ==================== INTRO ====================
  if (phase === "intro") {
    return (
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="mx-auto max-w-4xl flex items-center justify-between">
            <Link
              href="/exam"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Examens blancs</span>
            </Link>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
              Apex950 · Diagnostic complet (40 q.)
            </span>
          </div>
        </header>

        <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30">
                <ClipboardCheck className="h-6 w-6" />
              </div>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Évaluation multi-parties Listening + Reading
                </span>
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  Test diagnostic complet (40 questions)
                </h1>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-500/30 dark:bg-sky-950/20 space-y-1">
                <div className="font-bold text-sky-800 dark:text-sky-300 flex items-center gap-1.5">
                  <Headphones className="h-4 w-4" />
                  Section 1 · Listening (20 q.)
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  8 Part 2 (options audio seules) + 2 dialogues Part 3 (6 q.) + 2 monologues Part 4 (6 q.). 1 seule écoute, sans retour arrière.
                </p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-500/30 dark:bg-blue-950/20 space-y-1">
                <div className="font-bold text-blue-800 dark:text-blue-300">
                  Section 2 · Reading (20 q. · 15 min)
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  7 Part 5 + 1 texte Part 6 (4 q.) + 2 dossiers Part 7 (simple + double/triple, 9 q.) en écran scindé.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Aucune correction avant la fin. À l&apos;issue des 40 questions, tu obtiens ta <strong>fourchette conservatrice /990</strong> (Listening /495 + Reading /495, badgée <em>indicative</em>) ainsi que ton bilan par partie et la correction complète dépliable.
            </p>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={startDiagnostic}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{loading ? "Préparation des 40 questions..." : "Démarrer le Diagnostic complet"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== TRANSITION LISTENING -> READING ====================
  if (phase === "transition") {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-[#111827] space-y-5">
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
            Section Listening terminée ({listeningCount} q.)
          </span>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Passage à la section Reading ({readingCount} q.)
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Tu disposes de <strong>15 minutes</strong> pour les {readingCount} questions Reading (Parts 5, 6 et 7). Tu peux naviguer librement entre les blocs Reading.
          </p>
          <button
            type="button"
            onClick={() => setPhase("running")}
            className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Démarrer la section Reading →
          </button>
        </div>
      </div>
    );
  }

  if (phase === "submitting") {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-2">
          <p className="font-bold text-slate-900 dark:text-white">
            Calcul de ton estimation conservatrice /990...
          </p>
          <p className="text-xs text-slate-500">Enregistrement des {allQuestions.length} réponses.</p>
        </div>
      </div>
    );
  }

  // ==================== RESULTS (AVEC FOURCHETTE /990 L + R) ====================
  if (phase === "results") {
    const totalCorrect = allQuestions.filter((q) => answers[q.id] === q.correctOption).length;
    return (
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="mx-auto max-w-5xl flex items-center justify-between">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <span>Aller au Tableau de bord</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/stats"
              className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              Voir mes statistiques →
            </Link>
          </div>
        </header>

        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 space-y-6">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                  <Info className="h-3.5 w-3.5" />
                  Estimation indicative — Diagnostic complet ({allQuestions.length} q.)
                </span>
                <h1 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
                  {totalCorrect} / {allQuestions.length} bonnes réponses (
                  {Math.round((totalCorrect / Math.max(1, allQuestions.length)) * 100)} %)
                </h1>
              </div>

              {estimate && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50/70 px-6 py-4 text-right dark:border-blue-500/30 dark:bg-blue-500/10">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                    Fourchette conservatrice (/990)
                  </div>
                  <div className="font-mono text-3xl font-extrabold text-blue-700 dark:text-blue-200">
                    {estimate.totalMin} – {estimate.totalMax}
                    <span className="text-sm font-normal opacity-75"> / 990</span>
                  </div>
                  <div className="mt-1 flex justify-end gap-3 text-xs font-mono text-slate-600 dark:text-slate-300">
                    {estimate.listening && (
                      <span>
                        L : {estimate.listening.min}–{estimate.listening.max}/495
                      </span>
                    )}
                    {estimate.reading && (
                      <span>
                        R : {estimate.reading.min}–{estimate.reading.max}/495
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {estimate && (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                {estimate.disclaimerFr}
              </p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
              {resultsByPart.map(([p, st]) => (
                <div
                  key={p}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="font-mono text-xs font-bold text-blue-600">Part {p}</div>
                  <div className="mt-1 font-mono text-base font-extrabold text-slate-900 dark:text-white">
                    {Math.round((st.correct / st.total) * 100)} %
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {st.correct}/{st.total}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-2.5">
            <h2 className="font-bold text-slate-900 dark:text-white mb-2">
              Correction dépliable ({allQuestions.length} questions)
            </h2>
            {allQuestions.map((q, idx) => {
              const picked = answers[q.id] ?? null;
              const ok = picked === q.correctOption;
              return (
                <details
                  key={q.id}
                  open={!ok}
                  className={`group rounded-2xl border p-4 ${
                    ok
                      ? "border-slate-200 dark:border-slate-800"
                      : "border-rose-200 bg-rose-50/35 dark:border-rose-500/30 dark:bg-rose-950/15"
                  }`}
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold">
                    <div className="flex items-center gap-2 min-w-0">
                      {ok ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                      )}
                      <span className="font-mono text-xs text-slate-400">
                        Q{idx + 1} · P{q.part}
                      </span>
                      <span className="truncate">{q.prompt}</span>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-xs shrink-0">
                      <span className={ok ? "text-emerald-700" : "text-rose-700"}>
                        {ok ? picked : `${picked ?? "—"} → ${q.correctOption}`}
                      </span>
                      <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
                    </div>
                  </summary>
                  <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 text-xs space-y-1.5">
                    <p className="text-slate-700 dark:text-slate-300">{q.explanationFr}</p>
                    {q.options.map((opt) => (
                      <div
                        key={opt.key}
                        className={
                          opt.key === q.correctOption
                            ? "font-bold text-emerald-700 dark:text-emerald-300"
                            : "text-slate-500"
                        }
                      >
                        {opt.key}) {opt.text} — {q.distractorExplanations[opt.key]}
                      </div>
                    ))}
                  </div>
                </details>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== RUNNING ====================
  if (!currentBlock) return null;
  const isListening = currentBlock.section === "LISTENING";
  const canGoBack = !isListening && blockIndex > firstReadingBlockIdx;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md px-4 sm:px-6 py-3 dark:border-slate-800 dark:bg-[#0f172a]/95">
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/exam"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quitter</span>
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-bold border ${
                    isListening
                      ? "bg-sky-50 text-sky-700 border-sky-200"
                      : "bg-blue-50 text-blue-700 border-blue-200"
                  }`}
                >
                  {isListening ? "Listening" : "Reading"} · Diagnostic
                </span>
                <span className="font-mono text-xs text-slate-500">
                  Bloc {blockIndex + 1} / {blocks.length}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isListening ? (
              <span className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
                <Lock className="h-3.5 w-3.5" />
                Sans retour arrière
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                <Clock className="h-3.5 w-3.5" />
                {String(Math.floor(readingTimeLeft / 60)).padStart(2, "0")}:
                {String(readingTimeLeft % 60).padStart(2, "0")}
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {/* BLOC PART 2 (Audio uniquement, 3 bulles A/B/C) */}
        {currentBlock.kind === "part2" && (
          <div className="mx-auto max-w-2xl space-y-5">
            <AudioPlayer
              segments={
                currentBlock.question.audioScript ?? [
                  { gender: "female", accent: "US", text: currentBlock.question.prompt },
                ]
              }
              cachedUrl={currentBlock.question.audioCachePath}
              cachePrefix={currentBlock.question.externalId ?? currentBlock.question.id.slice(0, 8)}
              accent={currentBlock.question.accent}
              strictOnePlay
              canRevealTranscript={false}
              autoResetKey={currentBlock.question.id}
            />
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <p className="text-xs font-semibold text-slate-500">
                Part 2 — Écoute puis sélectionne A, B ou C (options audio uniquement)
              </p>
              <div className="grid grid-cols-3 gap-3">
                {(["A", "B", "C"] as const).map((k) => {
                  const sel = answers[currentBlock.question.id] === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        setAnswers((p) => ({ ...p, [currentBlock.question.id]: k }))
                      }
                      className={`rounded-2xl border-2 py-5 font-mono text-2xl font-extrabold transition ${
                        sel
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-800 hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                      }`}
                    >
                      {k}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* BLOC PART 3 / 4 (Audio + Visuel en haut, 3 q. en dessous) */}
        {currentBlock.kind === "listeningGroup" && (
          <div className="mx-auto max-w-4xl space-y-5">
            <AudioPlayer
              segments={currentBlock.group.audioScript ?? []}
              cachedUrl={currentBlock.group.audioCachePath}
              cachePrefix={`p${currentBlock.group.part}-${currentBlock.group.id.slice(0, 8)}`}
              accent={currentBlock.group.accent}
              strictOnePlay
              canRevealTranscript={false}
              autoResetKey={currentBlock.group.id}
              examQuestionAudios={currentBlock.group.questions.map((q, idx) => ({
                index: idx + 1,
                label: `Question ${idx + 1}/3`,
                prompt: q.prompt,
                audioUrl: q.audioCachePath,
                accent: q.accent ?? currentBlock.group.accent,
              }))}
              questionPauseSec={8}
            />
            {currentBlock.group.visual && <GraphicCard visual={currentBlock.group.visual} />}
            <div className="space-y-4">
              {currentBlock.group.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-3"
                >
                  <p className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                    {idx + 1}. {q.prompt}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const sel = answers[q.id] === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setAnswers((p) => ({ ...p, [q.id]: opt.key }))}
                          className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                            sel
                              ? "border-blue-600 bg-blue-50 text-blue-950 font-semibold dark:bg-blue-500/15 dark:text-blue-100"
                              : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200"
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 font-mono text-xs font-bold ${
                              sel ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300"
                            }`}
                          >
                            {opt.key}
                          </span>
                          <span>{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* BLOC PART 5 */}
        {currentBlock.kind === "part5" && (
          <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-5">
            <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-700 border border-blue-200">
              Part 5
            </span>
            <p className="text-lg font-medium leading-relaxed text-slate-900 dark:text-white">
              {currentBlock.question.prompt}
            </p>
            <div className="space-y-2.5">
              {currentBlock.question.options.map((opt) => {
                const sel = answers[currentBlock.question.id] === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      setAnswers((p) => ({ ...p, [currentBlock.question.id]: opt.key }))
                    }
                    className={`w-full flex items-center gap-3.5 rounded-2xl border px-4 py-3 text-left transition ${
                      sel
                        ? "border-blue-600 bg-blue-50 text-blue-950 font-semibold dark:bg-blue-500/15 dark:text-blue-100"
                        : "border-slate-200 bg-slate-50/70 text-slate-800 hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 font-mono text-xs font-bold ${
                        sel ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300"
                      }`}
                    >
                      {opt.key}
                    </span>
                    <span>{opt.text}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* BLOC PART 6 / 7 (Écran scindé + onglets mobile) */}
        {currentBlock.kind === "readingGroup" && (
          <div className="space-y-4">
            <div className="lg:hidden sticky top-[61px] z-20 -mx-4 px-4 py-2 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0f172a]/95">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setMobileReadingTab("doc")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                    mobileReadingTab === "doc"
                      ? "bg-white text-blue-700 shadow-xs dark:bg-slate-800 dark:text-blue-300"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>
                    {currentBlock.group.documents.length > 1
                      ? `Documents (${currentBlock.group.documents.length})`
                      : "Document"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileReadingTab("question")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                    mobileReadingTab === "question"
                      ? "bg-white text-blue-700 shadow-xs dark:bg-slate-800 dark:text-blue-300"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  <span>Questions ({currentBlock.group.questions.length})</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div
                className={`${
                  mobileReadingTab === "doc" ? "block" : "hidden"
                } lg:block lg:col-span-7 lg:sticky lg:top-20 lg:max-h-[calc(100vh-110px)] lg:overflow-y-auto lg:pr-2`}
              >
                <DocumentViewer
                  part={currentBlock.group.part as 6 | 7}
                  documents={currentBlock.group.documents}
                />
              </div>
              <div
                className={`${
                  mobileReadingTab === "question" ? "block" : "hidden"
                } lg:block lg:col-span-5 space-y-4`}
              >
              {currentBlock.group.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-3"
                >
                  <p className="font-bold text-sm text-slate-900 dark:text-white">
                    {idx + 1}. {q.prompt}
                  </p>
                  <div className="space-y-1.5">
                    {q.options.map((opt) => {
                      const sel = answers[q.id] === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setAnswers((p) => ({ ...p, [q.id]: opt.key }))}
                          className={`w-full flex items-start gap-2.5 rounded-xl border px-3 py-2 text-left text-xs sm:text-sm transition ${
                            sel
                              ? "border-blue-600 bg-blue-50 text-blue-950 font-semibold dark:bg-blue-500/15 dark:text-blue-100"
                              : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-blue-400 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200"
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 font-mono text-[11px] font-bold ${
                              sel ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300"
                            }`}
                          >
                            {opt.key}
                          </span>
                          <span>{opt.text}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              </div>
            </div>
          </div>
        )}

        {/* Navigation bas de page */}
        <div className="mx-auto max-w-4xl mt-6 flex items-center justify-between">
          {canGoBack ? (
            <button
              type="button"
              onClick={() => setBlockIndex((i) => Math.max(firstReadingBlockIdx, i - 1))}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200"
            >
              ← Bloc Reading précédent
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={handleNextBlock}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700"
          >
            <span>
              {blockIndex + 1 < blocks.length ? "Suivant" : "Terminer & calculer /990"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
