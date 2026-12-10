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
  ClipboardCheck,
  Clock,
  FileText,
  Flag,
  Grid2X2,
  Headphones,
  HelpCircle,
  Info,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { OptionKey } from "@/lib/schemas";
import type { SerializedQuestion } from "@/lib/serializers";
import type { FullMockBlock, MockExamAvailability } from "@/lib/toeic/mock-exam";
import { getCategoryShortLabel } from "@/lib/toeic/categories";
import { AudioPlayer } from "@/components/listening/AudioPlayer";
import { GraphicCard } from "@/components/listening/GraphicCard";
import { DocumentViewer } from "@/components/reading/DocumentViewer";

interface ScoreEstimate {
  listening?: { rawScore: number; central: number; min: number; max: number } | null;
  reading?: { rawScore: number; central: number; min: number; max: number } | null;
  totalCentral: number;
  totalMin: number;
  totalMax: number;
  isPartialEstimate: boolean;
}

export function FullMockRunner({
  initialAvailability,
}: {
  initialAvailability: MockExamAvailability;
}) {
  const [availability, setAvailability] = useState<MockExamAvailability>(initialAvailability);
  const [phase, setPhase] = useState<"intro" | "running" | "transition" | "submitting" | "results">(
    "intro"
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionTitle, setSessionTitle] = useState<string>("Test blanc complet (200 q.)");
  const [blocks, setBlocks] = useState<FullMockBlock[]>([]);
  const [blockIndex, setBlockIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionKey>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [showReadingGrid, setShowReadingGrid] = useState(false);
  const [mobileReadingTab, setMobileReadingTab] = useState<"doc" | "question">("doc");

  const [readingRemainingSec, setReadingRemainingSec] = useState(75 * 60);
  const [totalElapsedSec, setTotalElapsedSec] = useState(0);
  const [estimate, setEstimate] = useState<ScoreEstimate | null>(null);
  const [reviewFilter, setReviewFilter] = useState<"ERRORS" | "ALL" | number>("ERRORS");
  const submittedRef = useRef(false);

  const currentBlock = blocks[blockIndex];

  const allQuestions = useMemo(() => {
    const out: Array<{ num: number; question: SerializedQuestion }> = [];
    for (const b of blocks) {
      if (b.kind === "part1" || b.kind === "part2" || b.kind === "part5") {
        out.push({ num: b.startNumber, question: b.question });
      } else {
        b.group.questions.forEach((q, idx) => {
          out.push({ num: b.startNumber + idx, question: q });
        });
      }
    }
    return out;
  }, [blocks]);

  const firstReadingBlockIndex = useMemo(
    () => blocks.findIndex((b) => b.section === "READING"),
    [blocks]
  );

  const readingQuestionsWithBlock = useMemo(() => {
    const list: Array<{ num: number; questionId: string; blockIdx: number; part: number }> = [];
    blocks.forEach((b, bIdx) => {
      if (b.section !== "READING") return;
      if (b.kind === "part5") {
        list.push({ num: b.startNumber, questionId: b.question.id, blockIdx: bIdx, part: 5 });
      } else if (b.kind === "readingGroup") {
        b.group.questions.forEach((q, idx) => {
          list.push({ num: b.startNumber + idx, questionId: q.id, blockIdx: bIdx, part: b.part });
        });
      }
    });
    return list;
  }, [blocks]);

  const submitAll = useCallback(async () => {
    if (!sessionId || submittedRef.current) return;
    submittedRef.current = true;
    setPhase("submitting");
    try {
      const avgSec = Math.max(1, Math.round(totalElapsedSec / Math.max(1, allQuestions.length)));
      // Envoi séquentiel par lots pour éviter de saturer SQLite
      const chunkSize = 10;
      for (let i = 0; i < allQuestions.length; i += chunkSize) {
        const slice = allQuestions.slice(i, i + chunkSize);
        await Promise.all(
          slice.map(({ question }) =>
            apiFetch("/api/attempts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                sessionId,
                questionId: question.id,
                selectedOption: answers[question.id] ?? null,
                timeSpentSec: avgSec,
                flagged: Boolean(flagged[question.id]),
              }),
            })
          )
        );
      }

      const res = await apiFetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ durationSec: totalElapsedSec }),
      });
      const data = await res.json();
      if (res.ok && data.estimate) {
        setEstimate(data.estimate);
      }

      // Rafraîchir la disponibilité restante pour le compteur après examen
      const avRes = await apiFetch("/api/mock-exam/availability");
      if (avRes.ok) {
        setAvailability(await avRes.json());
      }
      setPhase("results");
    } catch {
      setPhase("results");
    }
  }, [sessionId, totalElapsedSec, allQuestions, answers, flagged]);

  // Chronomètre global + compte à rebours strict 75 min en Reading
  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => {
      setTotalElapsedSec((s) => s + 1);
      if (currentBlock?.section === "READING") {
        setReadingRemainingSec((rem) => {
          if (rem <= 1) {
            clearInterval(t);
            void submitAll();
            return 0;
          }
          return rem - 1;
        });
      }
    }, 1000);
    return () => clearInterval(t);
  }, [phase, currentBlock?.section, submitAll]);

  async function startMockExam() {
    if (!availability.canStart || loading) return;
    setLoading(true);
    setError(null);
    submittedRef.current = false;
    try {
      const res = await apiFetch("/api/mock-exam", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        if (data.availability) setAvailability(data.availability);
        throw new Error(data.error ?? "Impossible de démarrer le test blanc.");
      }
      setSessionId(data.session.id);
      setSessionTitle(data.session.title);
      setBlocks(data.blocks);
      setBlockIndex(0);
      setAnswers({});
      setFlagged({});
      setReadingRemainingSec(data.readingDurationSec ?? 75 * 60);
      setTotalElapsedSec(0);
      setEstimate(null);
      setPhase("running");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setLoading(false);
    }
  }

  function nextBlock() {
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
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function prevReadingBlock() {
    if (!currentBlock || currentBlock.section !== "READING") return;
    if (blockIndex > firstReadingBlockIndex) {
      setBlockIndex((i) => i - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function toggleFlag(questionId: string) {
    setFlagged((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  }

  const resultsByPart = useMemo(() => {
    const map = new Map<number, { total: number; correct: number }>();
    for (const { question } of allQuestions) {
      const ok = answers[question.id] === question.correctOption;
      const cur = map.get(question.part) ?? { total: 0, correct: 0 };
      map.set(question.part, { total: cur.total + 1, correct: cur.correct + (ok ? 1 : 0) });
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [allQuestions, answers]);

  // ==================== INTRO ====================
  if (phase === "intro") {
    return (
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="mx-auto max-w-5xl flex items-center justify-between">
            <Link
              href="/exam"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Examens blancs</span>
            </Link>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
              Apex950 · Test blanc complet (200 q. · 2 h)
            </span>
          </div>
        </header>

        <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 space-y-6">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30">
                  <ClipboardCheck className="h-6 w-6" />
                </div>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Simulation officielle · 0 doublon garanti
                  </span>
                  <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    Test blanc complet TOEIC (200 questions · 2 h)
                  </h1>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <div
                  className={`rounded-2xl border px-4 py-2.5 text-right ${
                    availability.canStart
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200"
                      : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200"
                  }`}
                >
                  <div className="font-mono text-2xl font-extrabold leading-none">
                    {availability.remainingReservedMocks} / {availability.totalReservedMocks}
                  </div>
                  <div className="mt-1 text-[11px] font-semibold">
                    tests blancs réservés restants
                  </div>
                </div>

                <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-right text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-200">
                  <div className="font-mono text-2xl font-extrabold leading-none">
                    {availability.trainingAvailableTotal}
                  </div>
                  <div className="mt-1 text-[11px] font-semibold">
                    questions d&apos;entraînement disponibles
                  </div>
                </div>
              </div>
            </div>

            {/* Statut des 3 tests blancs réservés fixes */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {availability.slots.map((s) => (
                <div
                  key={s.slot}
                  className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between ${
                    s.status === "AVAILABLE"
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                      : s.status === "COMPLETED"
                        ? "border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900/50"
                        : "border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10"
                  }`}
                >
                  <div>
                    <div className="font-bold">{s.label}</div>
                    <div className="font-mono text-[11px] opacity-80">
                      {s.unseenQuestions}/{s.totalQuestions} non vues
                    </div>
                  </div>
                  <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase border border-current/20">
                    {s.status === "AVAILABLE"
                      ? "Disponible"
                      : s.status === "COMPLETED"
                        ? "Passé"
                        : "Incomplet"}
                  </span>
                </div>
              ))}
            </div>

            {/* Règles réelles de l'examen */}
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-500/30 dark:bg-sky-950/20 space-y-1.5">
                <div className="font-bold text-sky-800 dark:text-sky-300 flex items-center gap-1.5">
                  <Headphones className="h-4 w-4" />
                  Section 1 · Listening (Q1–100 · ~45 min)
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  6 Part 1 + 25 Part 2 + 13 dialogues Part 3 (39 q.) + 10 monologues Part 4 (30 q.).{" "}
                  <strong>1 seule écoute</strong>, options <strong>audio uniquement</strong> en Parts 1–2, questions Parts 3–4 lues à l&apos;oral avec <strong>~8 s de pause</strong> chacune, <strong>sans retour arrière</strong>.
                </p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-500/30 dark:bg-blue-950/20 space-y-1.5">
                <div className="font-bold text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                  <Clock className="h-4 w-4" />
                  Section 2 · Reading (Q101–200 · 75 min)
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  30 Part 5 + 4 textes Part 6 (16 q.) + dossiers Part 7 simples, doubles et triples (54 q.) en écran scindé.{" "}
                  <strong>Chronomètre global de 75 min</strong>, navigation libre sur la grille 101–200 et aucune correction avant la soumission finale.
                </p>
              </div>
            </div>

            {/* Stock de questions non vues par partie */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <h2 className="font-bold uppercase tracking-wider text-slate-500">
                  Stock de questions vérifiées NON VUES par partie
                </h2>
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  100 % vérifiées aveuglément (Opus 5.5)
                </span>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="px-3.5 py-2 font-bold">Partie</th>
                      <th className="px-3.5 py-2 font-bold text-right">Requis / test</th>
                      <th className="px-3.5 py-2 font-bold text-right">Réservées non vues</th>
                      <th className="px-3.5 py-2 font-bold text-right">Entraînement dispo</th>
                      <th className="px-3.5 py-2 font-bold text-right">Total vérifié</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {availability.parts.map((p) => {
                      const ok = p.missingForNextMock === 0;
                      return (
                        <tr key={p.part} className="bg-white dark:bg-[#111827]">
                          <td className="px-3.5 py-2 font-semibold text-slate-800 dark:text-slate-200">
                            {p.label}
                          </td>
                          <td className="px-3.5 py-2 text-right font-mono text-slate-500">
                            {p.requiredPerMock}
                          </td>
                          <td
                            className={`px-3.5 py-2 text-right font-mono font-bold ${
                              ok
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {p.reservedUnseen}
                          </td>
                          <td className="px-3.5 py-2 text-right font-mono font-bold text-blue-700 dark:text-blue-300">
                            {p.trainingAvailable}
                          </td>
                          <td className="px-3.5 py-2 text-right font-mono text-slate-500">
                            {p.totalVerified}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {!availability.canStart && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200 space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Démarrage refusé : stock de questions non vues insuffisant pour un test blanc sans doublon.
                  </span>
                </div>
                <p>
                  Manque :{" "}
                  {availability.missingParts
                    .map((m) => `${m.label} (${m.unseenAvailable}/${m.requiredPerMock})`)
                    .join(" · ")}
                </p>
                <Link
                  href="/stats"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 font-semibold text-white hover:bg-rose-800"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Gérer ma progression dans Statistiques</span>
                </Link>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={startMockExam}
              disabled={!availability.canStart || loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3.5 text-sm font-semibold text-white hover:bg-blue-700 transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {availability.canStart ? (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>
                    {loading
                      ? "Assemblage des 200 questions non vues..."
                      : "Démarrer le Test blanc complet (200 questions · 2 h)"}
                  </span>
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  <span>Questions non vues insuffisantes pour un test sans doublon</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== TRANSITION LISTENING -> READING ====================
  if (phase === "transition") {
    const listeningAnswered = allQuestions
      .filter((x) => x.question.part <= 4)
      .filter((x) => Boolean(answers[x.question.id])).length;

    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-[#111827] space-y-5">
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
            Section Listening terminée ({listeningAnswered}/100 réponses cochées)
          </span>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Passage à la section Reading (Q101–200)
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Tu disposes exactement de <strong>75 minutes</strong> pour les 100 questions Reading (Parts 5, 6 et 7). Tu pourras naviguer librement entre toutes les questions 101–200 et marquer celles à relire.
          </p>
          <button
            type="button"
            onClick={() => setPhase("running")}
            className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Démarrer le chronomètre Reading (75:00) →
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
            Correction officielle et calcul du score conservateur /990...
          </p>
          <p className="text-xs text-slate-500">
            Enregistrement des {allQuestions.length} réponses en base locale.
          </p>
        </div>
      </div>
    );
  }

  // ==================== RESULTS (200 QUESTIONS, SCORE CONSERVATEUR /990) ====================
  if (phase === "results") {
    const totalCorrect = allQuestions.filter(
      ({ question }) => answers[question.id] === question.correctOption
    ).length;

    const filteredReview = allQuestions.filter(({ question }) => {
      if (reviewFilter === "ERRORS") return answers[question.id] !== question.correctOption;
      if (typeof reviewFilter === "number") return question.part === reviewFilter;
      return true;
    });

    return (
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="mx-auto max-w-6xl flex items-center justify-between">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <span>Aller au Tableau de bord</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <div className="flex items-center gap-4 text-xs">
              <span className="font-mono text-slate-500">
                Tests blancs sans doublon restants : <strong>{availability.remainingFullMocks}</strong>
              </span>
              <Link href="/stats" className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
                Voir mes statistiques →
              </Link>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 space-y-6">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {sessionTitle} · Simulation complète 200 questions
                </span>
                <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  {totalCorrect} / {allQuestions.length} bonnes réponses (
                  {Math.round((totalCorrect / Math.max(1, allQuestions.length)) * 100)} %)
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Durée totale : {Math.floor(totalElapsedSec / 60)} min {totalElapsedSec % 60} s · Estimation conservatrice interne (non officielle ETS).
                </p>
              </div>

              {estimate && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50/70 px-6 py-4 text-right dark:border-blue-500/30 dark:bg-blue-500/10">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                    Fourchette conservatrice /990
                  </div>
                  <div className="font-mono text-3xl font-extrabold text-blue-700 dark:text-blue-200">
                    {estimate.totalMin} – {estimate.totalMax}
                  </div>
                  <div className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-1">
                    Listening {estimate.listening?.central ?? "—"}/495 ({estimate.listening?.rawScore ?? 0}/100) · Reading{" "}
                    {estimate.reading?.central ?? "—"}/495 ({estimate.reading?.rawScore ?? 0}/100)
                  </div>
                </div>
              )}
            </div>

            {/* Détail par partie 1..7 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {resultsByPart.map(([p, st]) => {
                const pct = Math.round((st.correct / Math.max(1, st.total)) * 100);
                return (
                  <div
                    key={p}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="text-[11px] font-bold text-slate-500">Part {p}</div>
                    <div className="font-mono text-lg font-extrabold text-slate-900 dark:text-white">
                      {pct} %
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {st.correct}/{st.total}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Correction complète filtrable */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Correction détaillée ({filteredReview.length} affichées)
              </h2>
              <div className="flex flex-wrap gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setReviewFilter("ERRORS")}
                  className={`rounded-lg px-2.5 py-1 font-semibold border ${
                    reviewFilter === "ERRORS"
                      ? "border-rose-500 bg-rose-50 text-rose-700"
                      : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  }`}
                >
                  Mes erreurs ({allQuestions.length - totalCorrect})
                </button>
                <button
                  type="button"
                  onClick={() => setReviewFilter("ALL")}
                  className={`rounded-lg px-2.5 py-1 font-semibold border ${
                    reviewFilter === "ALL"
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  }`}
                >
                  Toutes (200)
                </button>
                {[1, 2, 3, 4, 5, 6, 7].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setReviewFilter(p)}
                    className={`rounded-lg px-2.5 py-1 font-semibold border ${
                      reviewFilter === p
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                    }`}
                  >
                    P{p}
                  </button>
                ))}
              </div>
            </div>

            {filteredReview.length === 0 ? (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-800 text-center">
                Aucune erreur sur ce filtre — excellent !
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredReview.map(({ num, question: q }) => {
                  const sel = answers[q.id];
                  const ok = sel === q.correctOption;
                  return (
                    <details
                      key={q.id}
                      className="group rounded-xl border border-slate-200/90 bg-slate-50/40 p-4 dark:border-slate-800 dark:bg-slate-900/30"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {ok ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          ) : (
                            <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                          )}
                          <span className="font-mono text-xs font-bold text-slate-500">
                            Q{num} · P{q.part}
                          </span>
                          <span className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                            {q.part === 1 ? q.imageAltFr ?? q.prompt : q.prompt}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                              ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {ok ? sel : `${sel ?? "—"} → ${q.correctOption}`}
                          </span>
                          <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
                        </div>
                      </summary>
                      <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
                        <p className="text-slate-700 dark:text-slate-300">{q.explanationFr}</p>
                        <div className="grid gap-1.5">
                          {q.options.map((opt) => (
                            <div
                              key={opt.key}
                              className={`rounded-lg px-3 py-1.5 border ${
                                opt.key === q.correctOption
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400"
                              }`}
                            >
                              <strong>
                                {opt.key}) {opt.text}
                              </strong>{" "}
                              — {q.distractorExplanations[opt.key]}
                            </div>
                          ))}
                        </div>
                      </div>
                    </details>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== RUNNING ====================
  if (!currentBlock) return null;

  const isListening = currentBlock.section === "LISTENING";
  const readingMin = String(Math.floor(readingRemainingSec / 60)).padStart(2, "0");
  const readingSec = String(readingRemainingSec % 60).padStart(2, "0");
  const blockEndNumber =
    currentBlock.kind === "listeningGroup" || currentBlock.kind === "readingGroup"
      ? currentBlock.startNumber + currentBlock.group.questions.length - 1
      : currentBlock.startNumber;
  const readingAnsweredCount = readingQuestionsWithBlock.filter((r) =>
    Boolean(answers[r.questionId])
  ).length;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Barre supérieure examen strict */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md px-4 sm:px-6 py-3 dark:border-slate-800 dark:bg-[#0f172a]/95">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`rounded-md px-2.5 py-0.5 text-xs font-bold border ${
                isListening
                  ? "bg-sky-50 text-sky-700 border-sky-200"
                  : "bg-blue-50 text-blue-700 border-blue-200"
              }`}
            >
              {isListening ? "LISTENING" : "READING"} · Part {currentBlock.part}
            </span>
            <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
              {blockEndNumber > currentBlock.startNumber
                ? `Q${currentBlock.startNumber}–${blockEndNumber} / 200`
                : `Q${currentBlock.startNumber} / 200`}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {isListening ? (
              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 border border-amber-200">
                <Lock className="h-3 w-3" />
                Sans retour arrière · 1 écoute max
              </span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setShowReadingGrid((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Grid2X2 className="h-3.5 w-3.5" />
                  <span>Grille ({readingAnsweredCount}/100)</span>
                </button>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-bold ${
                    readingRemainingSec < 180
                      ? "border-rose-300 bg-rose-50 text-rose-700 animate-pulse"
                      : readingRemainingSec < 600
                        ? "border-amber-300 bg-amber-50 text-amber-800"
                        : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {readingMin}:{readingSec}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Grille de navigation Reading (101..200) */}
        {!isListening && showReadingGrid && (
          <div className="mx-auto max-w-7xl mt-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-10 sm:grid-cols-20 gap-1">
              {readingQuestionsWithBlock.map((item) => {
                const isAns = Boolean(answers[item.questionId]);
                const isFlg = Boolean(flagged[item.questionId]);
                const isCur = item.blockIdx === blockIndex;
                return (
                  <button
                    key={item.questionId}
                    type="button"
                    onClick={() => {
                      setBlockIndex(item.blockIdx);
                      setShowReadingGrid(false);
                    }}
                    className={`relative rounded-md py-1 text-[10px] font-mono font-bold border transition ${
                      isCur
                        ? "border-blue-600 bg-blue-600 text-white"
                        : isAns
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                          : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                    }`}
                  >
                    {item.num}
                    {isFlg && (
                      <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-amber-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Contenu principal du bloc courant */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {/* PART 1 : Photo + Audio + A/B/C/D audio uniquement */}
        {currentBlock.kind === "part1" && (
          <div className="mx-auto max-w-3xl space-y-5">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
              {currentBlock.question.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={currentBlock.question.imageUrl}
                  alt="Photographie TOEIC Part 1"
                  className="w-full max-h-[380px] object-contain bg-slate-50 dark:bg-slate-900"
                />
              )}
            </div>
            <AudioPlayer
              segments={currentBlock.question.audioScript ?? []}
              cachedUrl={currentBlock.question.audioCachePath}
              cachePrefix={currentBlock.question.externalId ?? currentBlock.question.id}
              accent={currentBlock.question.accent}
              strictOnePlay
              canRevealTranscript={false}
              autoResetKey={currentBlock.question.id}
            />
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Question {currentBlock.startNumber} · Part 1 (propositions audio uniquement)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(["A", "B", "C", "D"] as OptionKey[]).map((k) => {
                  const sel = answers[currentBlock.question.id] === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        setAnswers((p) => ({ ...p, [currentBlock.question.id]: k }))
                      }
                      className={`rounded-2xl border py-4 font-mono text-lg font-extrabold transition ${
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

        {/* PART 2 : Audio uniquement A/B/C */}
        {currentBlock.kind === "part2" && (
          <div className="mx-auto max-w-2xl space-y-5">
            <AudioPlayer
              segments={currentBlock.question.audioScript ?? []}
              cachedUrl={currentBlock.question.audioCachePath}
              cachePrefix={currentBlock.question.externalId ?? currentBlock.question.id}
              accent={currentBlock.question.accent}
              strictOnePlay
              canRevealTranscript={false}
              autoResetKey={currentBlock.question.id}
            />
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Question {currentBlock.startNumber} · Part 2 (propositions audio uniquement)
              </p>
              <div className="grid grid-cols-3 gap-3">
                {(["A", "B", "C"] as OptionKey[]).map((k) => {
                  const sel = answers[currentBlock.question.id] === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        setAnswers((p) => ({ ...p, [currentBlock.question.id]: k }))
                      }
                      className={`rounded-2xl border py-4 font-mono text-lg font-extrabold transition ${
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

        {/* PARTS 3 & 4 : Audio + lecture orale des 3 questions (~8 s pause) + graphique + 3 q. */}
        {currentBlock.kind === "listeningGroup" && (
          <div className="mx-auto max-w-4xl space-y-5">
            <AudioPlayer
              segments={currentBlock.group.audioScript ?? []}
              cachedUrl={currentBlock.group.audioCachePath}
              cachePrefix={`p${currentBlock.part}-${currentBlock.group.id.slice(0, 8)}`}
              accent={currentBlock.group.accent}
              strictOnePlay
              canRevealTranscript={false}
              autoResetKey={currentBlock.group.id}
              examQuestionAudios={currentBlock.group.questions.map((q, idx) => ({
                index: idx + 1,
                label: `Q${currentBlock.startNumber + idx}`,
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
                    <span className="font-mono text-blue-600 dark:text-blue-400 mr-1.5">
                      {currentBlock.startNumber + idx}.
                    </span>
                    {q.prompt}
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

        {/* PART 5 */}
        {currentBlock.kind === "part5" && (
          <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-5">
            <div className="flex items-center justify-between">
              <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700 border border-blue-200">
                Question {currentBlock.startNumber} · Part 5
              </span>
              <button
                type="button"
                onClick={() => toggleFlag(currentBlock.question.id)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                  flagged[currentBlock.question.id]
                    ? "border-amber-400 bg-amber-50 text-amber-800"
                    : "border-slate-200 text-slate-500 dark:border-slate-700"
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{flagged[currentBlock.question.id] ? "Marquée" : "Marquer"}</span>
              </button>
            </div>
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

        {/* PARTS 6 & 7 : Split-screen document(s) à gauche, questions à droite (+ onglets mobile) */}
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

            <div className="grid gap-6 lg:grid-cols-12 items-start">
              <div
                className={`${
                  mobileReadingTab === "doc" ? "block" : "hidden"
                } lg:block lg:col-span-7 lg:sticky lg:top-20 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto pr-1`}
              >
                <DocumentViewer
                  documents={currentBlock.group.documents}
                  part={currentBlock.part}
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
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                      Question {currentBlock.startNumber + idx} · Part {currentBlock.part}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleFlag(q.id)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        flagged[q.id]
                          ? "border-amber-400 bg-amber-50 text-amber-800"
                          : "border-slate-200 text-slate-400 dark:border-slate-700"
                      }`}
                    >
                      <Flag className="h-3 w-3" />
                      <span>{flagged[q.id] ? "Marquée" : "Marquer"}</span>
                    </button>
                  </div>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">{q.prompt}</p>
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
      </main>

      {/* Barre inférieure de navigation */}
      <footer className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur-md px-4 sm:px-6 py-3 dark:border-slate-800 dark:bg-[#0f172a]/95">
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-3">
          <div>
            {!isListening && blockIndex > firstReadingBlockIndex ? (
              <button
                type="button"
                onClick={prevReadingBlock}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Précédent</span>
              </button>
            ) : (
              <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                <Info className="h-3.5 w-3.5" />
                {isListening
                  ? "Mode examen Listening : progression uniquement vers l'avant."
                  : "Début de la section Reading."}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {!isListening && (
              <button
                type="button"
                onClick={() => void submitAll()}
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200"
              >
                Soumettre le test blanc ({Object.keys(answers).length}/200)
              </button>
            )}

            <button
              type="button"
              onClick={nextBlock}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition"
            >
              <span>
                {blockIndex + 1 >= blocks.length
                  ? "Terminer & corriger"
                  : isListening && blocks[blockIndex + 1]?.section === "READING"
                    ? "Terminer Listening →"
                    : "Suivant"}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
