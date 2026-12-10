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
  FileText,
  Flag,
  HelpCircle,
  Info,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { SerializedQuestion, SerializedQuestionGroup } from "@/lib/serializers";
import type { OptionKey } from "@/lib/schemas";
import { getCategoryLabel, getCategoryShortLabel, getTrapLabel } from "@/lib/toeic/categories";
import { DocumentViewer } from "./DocumentViewer";
import { ReportModal } from "@/components/quiz/ReportModal";
import { useBankAndState } from "@/lib/client-store/useBankAndState";
import { getTargetProfile } from "@/lib/toeic/target-profile";

interface AttemptRecord {
  questionId: string;
  selectedOption: OptionKey | null;
  isCorrect: boolean;
  timeSpentSec: number;
}

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

function groupTypeLabel(t: string) {
  if (t === "SINGLE_DOC") return "Document simple";
  if (t === "DOUBLE_DOC") return "Double document";
  if (t === "TRIPLE_DOC") return "Triple document";
  return "Texte à compléter";
}

export function ReadingSplitArena({ part }: { part: 6 | 7 }) {
  const { state: localState } = useBankAndState();
  const targetProfile = getTargetProfile(localState.profile.targetScore);
  const [phase, setPhase] = useState<"setup" | "running" | "summary">("setup");
  const [maxGroups, setMaxGroups] = useState(part === 6 ? 4 : 3);
  const [difficulty, setDifficulty] = useState("ALL");
  const [groupType, setGroupType] = useState("ALL");
  const [examSimulationMode, setExamSimulationMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [groups, setGroups] = useState<SerializedQuestionGroup[]>([]);
  const [flatIndex, setFlatIndex] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, OptionKey>>({});
  const [attemptsByQ, setAttemptsByQ] = useState<Record<string, AttemptRecord>>({});
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const [elapsedByQ, setElapsedByQ] = useState<Record<string, number>>({});
  const [totalSessionSec, setTotalSessionSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const [showReportModal, setShowReportModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"doc" | "question">("doc");

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const flatItems = useMemo(() => {
    const list: Array<{
      groupIndex: number;
      group: SerializedQuestionGroup;
      question: SerializedQuestion;
    }> = [];
    groups.forEach((group, groupIndex) => {
      group.questions.forEach((question) => {
        list.push({ groupIndex, group, question });
      });
    });
    return list;
  }, [groups]);

  const currentItem = flatItems[flatIndex];
  const currentGroup = currentItem?.group;
  const currentQuestion = currentItem?.question;
  const currentAttempt = currentQuestion ? attemptsByQ[currentQuestion.id] : undefined;
  const currentDraft = currentQuestion ? drafts[currentQuestion.id] ?? null : null;
  const isCurrentSubmitted = Boolean(currentAttempt);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    if (phase !== "running" || !currentQuestion || isCurrentSubmitted || showReportModal) {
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
  }, [phase, currentQuestion, isCurrentSubmitted, showReportModal]);

  async function startSession() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/reading-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          part,
          maxGroups,
          difficulty:
            difficulty === "ALL" || difficulty === "900_PLUS"
              ? difficulty
              : Number(difficulty),
          groupType: part === 7 ? groupType : "ALL",
          strictExamMode: examSimulationMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Impossible de démarrer la session.");
      setSessionId(data.session.id);
      setGroups(data.groups);
      setFlatIndex(0);
      setDrafts({});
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
        // ignore
      }
    }
    setPhase("summary");
  }, [sessionId, totalSessionSec]);

  const handleValidate = useCallback(async () => {
    if (!sessionId || !currentQuestion || !currentDraft || isCurrentSubmitted || submitting) {
      return;
    }
    setSubmitting(true);
    try {
      const timeSpentSec = elapsedByQ[currentQuestion.id] ?? 0;
      const res = await apiFetch("/api/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          questionId: currentQuestion.id,
          selectedOption: currentDraft,
          timeSpentSec,
          flagged: Boolean(flaggedIds[currentQuestion.id]),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Enregistrement impossible.");

      const nextAttempts: Record<string, AttemptRecord> = {
        ...attemptsByQ,
        [currentQuestion.id]: {
          questionId: currentQuestion.id,
          selectedOption: currentDraft,
          isCorrect: data.isCorrect,
          timeSpentSec,
        },
      };
      setAttemptsByQ(nextAttempts);

      if (examSimulationMode) {
        const nextIdx = flatItems.findIndex(
          (it, idx) => idx > flatIndex && !nextAttempts[it.question.id]
        );
        if (nextIdx !== -1) {
          setFlatIndex(nextIdx);
        } else if (flatItems.every((it) => Boolean(nextAttempts[it.question.id]))) {
          await finishSession();
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erreur lors de la validation.");
    } finally {
      setSubmitting(false);
    }
  }, [
    sessionId,
    currentQuestion,
    currentDraft,
    isCurrentSubmitted,
    submitting,
    elapsedByQ,
    flaggedIds,
    attemptsByQ,
    examSimulationMode,
    flatItems,
    flatIndex,
    finishSession,
    showToast,
  ]);

  const handleNext = useCallback(async () => {
    const nextIdx = flatItems.findIndex(
      (it, idx) => idx > flatIndex && !attemptsByQ[it.question.id]
    );
    if (nextIdx !== -1) {
      setFlatIndex(nextIdx);
      return;
    }
    if (flatIndex + 1 < flatItems.length) {
      setFlatIndex(flatIndex + 1);
      return;
    }
    await finishSession();
  }, [flatItems, flatIndex, attemptsByQ, finishSession]);

  // Raccourcis clavier A-D, Entrée, F
  useEffect(() => {
    if (phase !== "running" || !currentQuestion || showReportModal) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toUpperCase();
      if (!isCurrentSubmitted) {
        if (k === "A" || k === "1") setDrafts((p) => ({ ...p, [currentQuestion.id]: "A" }));
        if (k === "B" || k === "2") setDrafts((p) => ({ ...p, [currentQuestion.id]: "B" }));
        if (k === "C" || k === "3") setDrafts((p) => ({ ...p, [currentQuestion.id]: "C" }));
        if (k === "D" || k === "4") setDrafts((p) => ({ ...p, [currentQuestion.id]: "D" }));
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (!isCurrentSubmitted && currentDraft) void handleValidate();
        else if (isCurrentSubmitted) void handleNext();
      }
      if (k === "F") {
        setFlaggedIds((p) => ({ ...p, [currentQuestion.id]: !p[currentQuestion.id] }));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, currentQuestion, isCurrentSubmitted, currentDraft, showReportModal, handleValidate, handleNext]);

  async function disableCurrentQuestion() {
    if (!currentQuestion) return;
    const res = await apiFetch(`/api/questions/${currentQuestion.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_status", status: "DISABLED" }),
    });
    if (res.ok) showToast("Question désactivée pour les prochaines séries.");
  }

  // Blancs remplis pour Part 6 dans le document de gauche
  const part6FilledBlanks = useMemo(() => {
    if (part !== 6 || !currentGroup) return {};
    const map: Record<number, { text: string; isCorrected?: boolean }> = {};
    for (const q of currentGroup.questions) {
      const order = q.orderInGroup ?? 0;
      const att = attemptsByQ[q.id];
      const draft = drafts[q.id];
      if (att && !examSimulationMode) {
        const correctOpt = q.options.find((o) => o.key === q.correctOption);
        if (correctOpt) map[order] = { text: correctOpt.text, isCorrected: true };
      } else if (att || draft) {
        const key = att?.selectedOption ?? draft;
        const opt = q.options.find((o) => o.key === key);
        if (opt) map[order] = { text: opt.text };
      }
    }
    return map;
  }, [part, currentGroup, attemptsByQ, drafts, examSimulationMode]);

  const answeredCount = Object.keys(attemptsByQ).length;
  const allAnswered = flatItems.length > 0 && answeredCount === flatItems.length;

  const summaryStats = useMemo(() => {
    const records = flatItems
      .map((it) => ({ ...it, attempt: attemptsByQ[it.question.id] }))
      .filter((x): x is typeof x & { attempt: AttemptRecord } => Boolean(x.attempt));
    const total = records.length;
    const correct = records.filter((r) => r.attempt.isCorrect).length;
    const avgSec =
      total > 0
        ? Math.round(records.reduce((s, r) => s + r.attempt.timeSpentSec, 0) / total)
        : 0;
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
      avgSec,
      byCat: Array.from(byCat.entries()),
    };
  }, [flatItems, attemptsByQ]);

  // ==================== SETUP ====================
  if (phase === "setup") {
    return (
      <div className="min-h-screen flex flex-col">
        <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3.5 dark:border-slate-800 dark:bg-[#0f172a]">
          <div className="mx-auto max-w-4xl flex items-center justify-between">
            <Link
              href="/practice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Catalogue Entraînement</span>
            </Link>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
              Apex950 · Reading Part {part}
            </span>
          </div>
        </header>

        <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300 mb-2">
                <Sparkles className="h-3.5 w-3.5" />
                Reading · Part {part} ({part === 6 ? "Textes à compléter" : "Compréhension écrite"})
              </span>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Configurer ton entraînement Part {part}
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {part === 6
                  ? "Écran scindé : texte professionnel avec blancs cliquables [1]–[4] à gauche, questions grammaticales et insertion de phrase à droite."
                  : "Écran scindé : documents simples, doubles ou triples à gauche (onglets ou vue empilée), questions d'inférence, NOT true et recoupements à droite."}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Nombre de passages
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(part === 6 ? [2, 4, 6, 8] : [2, 3, 5, 9]).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMaxGroups(n)}
                      className={`rounded-xl border py-2.5 text-sm font-bold transition ${
                        maxGroups === n
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">Tous niveaux (600 → 950)</option>
                  <option value="600">600</option>
                  <option value="750">750</option>
                  <option value="900_PLUS">Objectif 900+ / 950</option>
                </select>
              </div>

              {part === 7 && (
                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Format des passages Part 7
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: "ALL", label: "Tous formats" },
                      { id: "SINGLE_DOC", label: "Simple (1 doc)" },
                      { id: "DOUBLE_DOC", label: "Double (2 docs)" },
                      { id: "TRIPLE_DOC", label: "Triple (3 docs)" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setGroupType(opt.id)}
                        className={`rounded-xl border py-2 px-3 text-xs font-semibold transition ${
                          groupType === opt.id
                            ? "border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200"
                            : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 cursor-pointer dark:border-slate-800 dark:bg-slate-900/60">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Mode simulation (correction à la fin uniquement)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Décoche pour bénéficier de la correction immédiate détaillée après chaque question.
                </p>
              </div>
              <input
                type="checkbox"
                checked={examSimulationMode}
                onChange={(e) => setExamSimulationMode(e.target.checked)}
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
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{loading ? "Chargement des passages..." : `Démarrer la Part ${part}`}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== SUMMARY (NO /990 ON SINGLE PART) ====================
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
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
                  Résultats · Reading Part {part}
                </span>
                <h1 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
                  {summaryStats.correct} / {summaryStats.total} bonnes réponses
                </h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Temps moyen :{" "}
                  <strong
                    className={`font-mono ${
                      part === 7 && summaryStats.avgSec > targetProfile.part7TargetSec + 5
                        ? "text-amber-600"
                        : "text-emerald-600"
                    }`}
                  >
                    {summaryStats.avgSec} s/question
                  </strong>{" "}
                  {part === 7
                    ? `(cible Objectif ${targetProfile.targetScore} : ≤ ${targetProfile.part7TargetSec} s/q.)`
                    : "(cible : ≤ 45 s/q.)"}
                </p>
              </div>

              <div className="rounded-2xl border border-blue-200 bg-blue-50/70 px-6 py-4 text-center dark:border-blue-500/30 dark:bg-blue-500/10">
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                  Réussite Part {part}
                </div>
                <div className="font-mono text-3xl font-extrabold text-blue-700 dark:text-blue-200">
                  {summaryStats.accuracyPct} %
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
              <span>
                Pas de score /990 sur une seule partie. Le temps moyen Part {part} et ton taux par type de question sont enregistrés dans tes statistiques.
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {summaryStats.byCat.map(([cat, st]) => {
                const pct = Math.round((st.correct / st.total) * 100);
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
                          ? "text-emerald-600"
                          : pct >= 60
                            ? "text-amber-600"
                            : "text-rose-600"
                      }`}
                    >
                      {st.correct}/{st.total} ({pct} %)
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Correction dépliable */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-2.5">
            <h2 className="font-bold text-slate-900 dark:text-white mb-2">
              Correction détaillée question par question
            </h2>
            {summaryStats.records.map((r, idx) => (
              <details
                key={r.question.id}
                open={!r.attempt.isCorrect}
                className={`group rounded-2xl border p-4 ${
                  r.attempt.isCorrect
                    ? "border-slate-200 dark:border-slate-800"
                    : "border-rose-200 bg-rose-50/35 dark:border-rose-500/30 dark:bg-rose-950/15"
                }`}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold">
                  <div className="flex items-center gap-2 min-w-0">
                    {r.attempt.isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                    )}
                    <span className="font-mono text-xs text-slate-400">
                      Q{idx + 1} · {r.group.title}
                    </span>
                    <span className="truncate">{r.question.prompt}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs shrink-0">
                    <span className={r.attempt.isCorrect ? "text-emerald-700" : "text-rose-700"}>
                      {r.attempt.isCorrect
                        ? `${r.attempt.selectedOption} · ${r.attempt.timeSpentSec}s`
                        : `${r.attempt.selectedOption ?? "—"} → ${r.question.correctOption}`}
                    </span>
                    <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
                  </div>
                </summary>
                <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
                  <p className="text-slate-700 dark:text-slate-300">{r.question.explanationFr}</p>
                  <div className="grid gap-1.5">
                    {OPTION_KEYS.map((k) => {
                      const opt = r.question.options.find((o) => o.key === k);
                      return (
                        <div
                          key={k}
                          className={`rounded-lg px-3 py-1.5 border ${
                            k === r.question.correctOption
                              ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                              : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400"
                          }`}
                        >
                          <strong>
                            {k}) {opt?.text}
                          </strong>{" "}
                          — {r.question.distractorExplanations[k]}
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

  // ==================== RUNNING : ÉCRAN SCINDÉ ====================
  if (!currentItem || !currentGroup || !currentQuestion) return null;

  const isFlagged = Boolean(flaggedIds[currentQuestion.id]);
  const showCorrection = isCurrentSubmitted && !examSimulationMode;
  const groupElapsedSec = currentGroup.questions.reduce(
    (sum, q) => sum + (elapsedByQ[q.id] ?? 0),
    0
  );
  const trapLabel = getTrapLabel(currentQuestion.trapType);

  return (
    <div className="min-h-screen flex flex-col">
      {/* En-tête examen fixe */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md px-4 sm:px-6 py-3 dark:border-slate-800 dark:bg-[#0f172a]/95">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/practice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quitter</span>
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
                  Part {part}
                </span>
                <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate max-w-[240px] sm:max-w-md">
                  {groupTypeLabel(currentGroup.groupType)} · {currentGroup.title}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Passage <strong className="font-mono">{currentItem.groupIndex + 1}/{groups.length}</strong> · Question{" "}
                <strong className="font-mono">{flatIndex + 1}/{flatItems.length}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-bold ${
                groupElapsedSec > currentGroup.targetTimeSec
                  ? "border-rose-200 bg-rose-50 text-rose-700"
                  : "border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
              title="Temps passé sur ce passage vs budget conseillé"
            >
              <Clock className="h-3.5 w-3.5" />
              <span>
                {String(Math.floor(groupElapsedSec / 60)).padStart(2, "0")}:
                {String(groupElapsedSec % 60).padStart(2, "0")}
              </span>
              <span className="font-normal opacity-70">
                / {Math.floor(currentGroup.targetTimeSec / 60)}:
                {String(currentGroup.targetTimeSec % 60).padStart(2, "0")}
              </span>
            </div>

            <button
              type="button"
              onClick={() =>
                setFlaggedIds((p) => ({ ...p, [currentQuestion.id]: !p[currentQuestion.id] }))
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                isFlagged
                  ? "border-amber-400 bg-amber-100 text-amber-900"
                  : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isFlagged ? "Marquée" : "Marquer"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Onglets mobiles Document / Questions (< lg) */}
      <div className="lg:hidden sticky top-[61px] z-20 border-b border-slate-200 bg-white/95 backdrop-blur-md px-4 py-2 dark:border-slate-800 dark:bg-[#0f172a]/95">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setMobileTab("doc")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
              mobileTab === "doc"
                ? "bg-white text-blue-700 shadow-xs dark:bg-slate-800 dark:text-blue-300"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>
              {currentGroup.documents.length > 1
                ? `Documents (${currentGroup.documents.length})`
                : "Document"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("question")}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
              mobileTab === "question"
                ? "bg-white text-blue-700 shadow-xs dark:bg-slate-800 dark:text-blue-300"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>
              Questions ({flatIndex + 1}/{flatItems.length})
            </span>
          </button>
        </div>
      </div>

      {/* ÉCRAN SCINDÉ : Document(s) à gauche (7 cols) + Questions à droite (5 cols) */}
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Gauche : Document(s) avec défilement indépendant */}
        <div
          className={`${
            mobileTab === "doc" ? "block" : "hidden"
          } lg:block lg:col-span-7 lg:sticky lg:top-20 lg:max-h-[calc(100vh-105px)] lg:overflow-y-auto lg:pr-2`}
        >
          <DocumentViewer
            part={part}
            documents={currentGroup.documents}
            activeBlankOrder={currentQuestion.orderInGroup ?? undefined}
            filledBlanks={part6FilledBlanks}
            onSelectBlank={(order) => {
              const idx = flatItems.findIndex(
                (it) =>
                  it.group.id === currentGroup.id && it.question.orderInGroup === order
              );
              if (idx !== -1) {
                setFlatIndex(idx);
                setMobileTab("question");
              }
            }}
          />
        </div>

        {/* Droite : Question active + Correction + Grille de navigation */}
        <div
          className={`${
            mobileTab === "question" ? "block" : "hidden"
          } lg:block lg:col-span-5 space-y-4`}
        >
          {toast && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
              {toast}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-slate-400">
                  Q{flatIndex + 1}
                </span>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  {getCategoryShortLabel(currentQuestion.category)}
                </span>
                <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono font-bold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
                  Niv. {currentQuestion.difficulty}
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-400">
                <button
                  type="button"
                  onClick={() => setShowReportModal(true)}
                  className="hover:text-amber-600 inline-flex items-center gap-1"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>Signaler</span>
                </button>
                <button
                  type="button"
                  onClick={disableCurrentQuestion}
                  className="hover:text-rose-600 inline-flex items-center gap-1"
                >
                  <Ban className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <p className="text-base font-bold leading-snug text-slate-900 dark:text-white">
              {currentQuestion.prompt}
            </p>

            {/* Bulles A/B/C/D */}
            <div className="space-y-2">
              {currentQuestion.options.map((opt) => {
                const isSelected =
                  (isCurrentSubmitted ? currentAttempt?.selectedOption : currentDraft) === opt.key;
                const isRight = opt.key === currentQuestion.correctOption;

                let rowCls =
                  "border-slate-200 bg-slate-50/70 hover:border-blue-400 text-slate-800 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200";
                let bubbleCls =
                  "border-slate-300 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-300";

                if (showCorrection && isRight) {
                  rowCls = "border-emerald-400 bg-emerald-50 text-emerald-950 dark:border-emerald-500/60 dark:bg-emerald-500/15 dark:text-emerald-100";
                  bubbleCls = "border-emerald-600 bg-emerald-600 text-white";
                } else if (showCorrection && isSelected && !isRight) {
                  rowCls = "border-rose-400 bg-rose-50 text-rose-950 dark:border-rose-500/60 dark:bg-rose-500/15 dark:text-rose-100";
                  bubbleCls = "border-rose-600 bg-rose-600 text-white";
                } else if (isSelected) {
                  rowCls = "border-blue-600 bg-blue-50 text-blue-950 dark:border-blue-500 dark:bg-blue-500/15 dark:text-blue-100";
                  bubbleCls = "border-blue-600 bg-blue-600 text-white";
                }

                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={isCurrentSubmitted}
                    onClick={() =>
                      setDrafts((p) => ({ ...p, [currentQuestion.id]: opt.key }))
                    }
                    className={`w-full flex items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition ${rowCls}`}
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

            <div className="flex justify-end pt-1">
              {!isCurrentSubmitted ? (
                <button
                  type="button"
                  disabled={!currentDraft || submitting}
                  onClick={handleValidate}
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                >
                  {submitting ? "Validation..." : "Valider la réponse"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <span>{allAnswered ? "Voir le bilan" : "Question suivante"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Correction immédiate */}
          {showCorrection && currentAttempt && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-bold text-sm ${
                    currentAttempt.isCorrect ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  {currentAttempt.isCorrect
                    ? `✓ Bonne réponse (${currentAttempt.timeSpentSec} s)`
                    : `✗ Bonne réponse : ${currentQuestion.correctOption} (${currentAttempt.timeSpentSec} s)`}
                </span>
                {trapLabel && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
                    {trapLabel}
                  </span>
                )}
              </div>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                <strong>{getCategoryLabel(currentQuestion.category)} :</strong>{" "}
                {currentQuestion.explanationFr}
              </p>
              <div className="space-y-1.5">
                {OPTION_KEYS.map((k) => (
                  <div
                    key={k}
                    className={`rounded-xl border px-3 py-2 ${
                      k === currentQuestion.correctOption
                        ? "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-100"
                        : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400"
                    }`}
                  >
                    <strong className="font-mono mr-1">{k})</strong>
                    {currentQuestion.distractorExplanations[k]}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Grille de navigation des questions */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-200">
                Navigation ({answeredCount}/{flatItems.length})
              </span>
              {answeredCount > 0 && (
                <button
                  type="button"
                  onClick={finishSession}
                  className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  Terminer →
                </button>
              )}
            </div>
            <div className="grid grid-cols-7 sm:grid-cols-8 gap-1.5">
              {flatItems.map((it, idx) => {
                const isCur = idx === flatIndex;
                const isFlg = Boolean(flaggedIds[it.question.id]);
                const isDone = Boolean(attemptsByQ[it.question.id]);
                let cls =
                  "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400";
                if (isCur && isFlg) cls = "border-2 border-blue-600 bg-amber-400 text-slate-950";
                else if (isCur) cls = "border-2 border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200";
                else if (isFlg) cls = "border-amber-400 bg-amber-400 text-slate-950";
                else if (isDone) cls = "border-blue-600 bg-blue-600 text-white";

                return (
                  <button
                    key={it.question.id}
                    type="button"
                    onClick={() => setFlatIndex(idx)}
                    className={`h-8 rounded-lg border font-mono text-xs font-bold transition ${cls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {showReportModal && (
        <ReportModal
          questionId={currentQuestion.id}
          onClose={() => setShowReportModal(false)}
          onReported={() => showToast("Question signalée dans Banque & Qualité.")}
        />
      )}
    </div>
  );
}
