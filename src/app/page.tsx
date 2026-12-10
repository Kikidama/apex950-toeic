"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Info,
  Pencil,
  Sparkles,
  Target,
} from "lucide-react";
import { getCategoryLabel } from "@/lib/toeic/categories";
import { getTargetProfile } from "@/lib/toeic/target-profile";
import { useBankAndState } from "@/lib/client-store/useBankAndState";
import { getAvailabilityFromState } from "@/lib/client-store/api";
import { TargetGoalModal } from "@/components/TargetGoalModal";

export default function DashboardPage() {
  const { bank, state, ready } = useBankAndState();
  const [goalModalOpen, setGoalModalOpen] = useState(false);

  const targetProfile = useMemo(
    () => getTargetProfile(state.profile.targetScore),
    [state.profile.targetScore]
  );

  const metrics = useMemo(() => {
    const targetScore = targetProfile.targetScore;
    const latestScoredSession =
      [...state.sessions]
        .filter(
          (s) =>
            (s.mode === "DIAGNOSTIC" || s.mode === "FULL_MOCK") &&
            s.completedAt !== null
        )
        .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))[0] ?? null;

    const p5Training = bank
      ? bank.questions.filter(
          (q) =>
            q.part === 5 &&
            q.reservedMockSlot === null &&
            (state.questionState[q.id]?.status ?? q.status) === "ACTIVE"
        )
      : [];

    const part5ActiveCount = p5Training.length;
    const part5AnsweredDistinct = p5Training.filter(
      (q) => (state.questionState[q.id]?.attemptCount ?? 0) > 0
    ).length;

    const p5Attempts = state.attempts.filter(
      (a) => bank?.questionById.get(a.questionId)?.part === 5
    );
    const p7Attempts = state.attempts.filter(
      (a) => bank?.questionById.get(a.questionId)?.part === 7
    );

    const part5TotalAttempts = p5Attempts.length;
    const part5CorrectAttempts = p5Attempts.filter((a) => a.isCorrect).length;
    const part5AccuracyPct =
      part5TotalAttempts > 0
        ? Math.round((part5CorrectAttempts / part5TotalAttempts) * 100)
        : null;
    const part5AvgSec =
      p5Attempts.length > 0
        ? Math.round(p5Attempts.reduce((s, a) => s + a.timeSpentSec, 0) / p5Attempts.length)
        : null;
    const part7AvgSec =
      p7Attempts.length > 0
        ? Math.round(p7Attempts.reduce((s, a) => s + a.timeSpentSec, 0) / p7Attempts.length)
        : null;
    const part5CoveragePct =
      part5ActiveCount > 0 ? Math.round((part5AnsweredDistinct / part5ActiveCount) * 100) : 0;

    const weakestCategory =
      Object.values(state.categoryStats)
        .filter((c) => c.totalAttempts >= 5 && c.recentAccuracy < targetProfile.adaptiveThreshold)
        .sort((a, b) =>
          a.recentAccuracy !== b.recentAccuracy
            ? a.recentAccuracy - b.recentAccuracy
            : b.totalAttempts - a.totalAttempts
        )[0] ?? null;

    const recentSessions = [...state.sessions]
      .filter((s) => s.completedAt !== null)
      .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))
      .slice(0, 6);

    const mockAvailability = bank
      ? getAvailabilityFromState(bank, state)
      : {
          remainingReservedMocks: 3,
          totalReservedMocks: 3,
          trainingAvailableTotal: 617,
        };

    const nowMs = Date.now();
    const srsDueCount = state.flashcards.filter(
      (c) => Date.parse(c.nextReviewAt) <= nowMs
    ).length;

    return {
      targetScore,
      latestScoredSession,
      part5ActiveCount,
      part5AnsweredDistinct,
      part5TotalAttempts,
      part5CorrectAttempts,
      part5AccuracyPct,
      part5AvgSec,
      part7AvgSec,
      part5CoveragePct,
      weakestCategory,
      recentSessions,
      mockAvailability,
      srsDueCount,
    };
  }, [bank, state, targetProfile]);

  const centralScore = metrics.latestScoredSession?.totalScore ?? null;
  const gaugeRatio = centralScore ? Math.min(1, centralScore / metrics.targetScore) : 0;
  const circumference = 2 * Math.PI * 50;
  const dashOffset = circumference * (1 - gaugeRatio);

  return (
    <div className="space-y-6">
      {/* Bandeau stock séparé : Tests blancs réservés vs Entraînement vs SRS */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          href="/exam/mock"
          className="rounded-2xl border border-emerald-200/90 bg-white px-5 py-4 shadow-xs hover:border-emerald-400 transition dark:border-emerald-500/30 dark:bg-[#111827] flex items-center justify-between"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Tests blancs réservés restants
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
              {metrics.mockAvailability.remainingReservedMocks} / {metrics.mockAvailability.totalReservedMocks}
            </p>
          </div>
          <span className="rounded-xl bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
            Isolés · 0 doublon
          </span>
        </Link>

        <Link
          href="/practice"
          className="rounded-2xl border border-blue-200/90 bg-white px-5 py-4 shadow-xs hover:border-blue-400 transition dark:border-blue-500/30 dark:bg-[#111827] flex items-center justify-between"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Questions d&apos;entraînement disponibles
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
              {ready ? metrics.mockAvailability.trainingAvailableTotal : "…"}
            </p>
          </div>
          <span className="rounded-xl bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
            Hors tests blancs
          </span>
        </Link>

        <Link
          href="/srs"
          className="rounded-2xl border border-indigo-200/90 bg-white px-5 py-4 shadow-xs hover:border-indigo-400 transition dark:border-indigo-500/30 dark:bg-[#111827] flex items-center justify-between"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
              Révisions SRS (SM-2) dues
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
              {metrics.srsDueCount}
            </p>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-xl bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 border border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30">
            Ouvrir →
          </span>
        </Link>
      </section>

      {/* Ligne 1 : Progression vers l'objectif cible (Jauge) + Dernier score L/R */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] flex flex-col sm:flex-row items-center gap-6">
          <div className="relative h-32 w-32 shrink-0">
            <svg className="h-32 w-32 -rotate-90" viewBox="0 0 120 120">
              <circle
                cx="60"
                cy="60"
                r="50"
                fill="none"
                stroke="currentColor"
                strokeWidth="10"
                className="text-slate-100 dark:text-slate-800"
              />
              {centralScore !== null && (
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="text-blue-600 dark:text-blue-400 transition-all duration-500"
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-2xl font-extrabold text-slate-900 dark:text-white leading-none">
                {centralScore !== null ? centralScore : "—"}
              </span>
              <span className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                / {metrics.targetScore} cible
              </span>
            </div>
          </div>

          <div className="flex-1 space-y-2.5 text-center sm:text-left">
            {metrics.latestScoredSession &&
            metrics.latestScoredSession.totalScoreMin &&
            metrics.latestScoredSession.totalScoreMax ? (
              <>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
                    {Math.round(gaugeRatio * 100)} % de l&apos;objectif
                  </span>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">
                    Fourchette conservatrice : {metrics.latestScoredSession.totalScoreMin}–
                    {metrics.latestScoredSession.totalScoreMax}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {centralScore && centralScore >= metrics.targetScore
                    ? `Objectif ${metrics.targetScore} atteint !`
                    : `Plus que ~${Math.max(0, metrics.targetScore - (centralScore ?? 0))} points pour sécuriser ${metrics.targetScore}`}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Estimation issue de ton dernier{" "}
                  {metrics.latestScoredSession.mode === "FULL_MOCK"
                    ? "test blanc complet"
                    : "test diagnostic (indicatif)"}
                  . Palier adapté : <strong>{targetProfile.tierRangeLabel}</strong> (seuil ≥ {targetProfile.adaptiveThresholdPct} %).
                </p>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <Info className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    Objectif : {metrics.targetScore}/990 ({targetProfile.cefr} · {targetProfile.tierName})
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Fais ton diagnostic pour situer ton niveau face à {metrics.targetScore}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Parcours calibré pour <strong>{metrics.targetScore}/990</strong> (palier{" "}
                  <strong className="font-mono">{targetProfile.tierRangeLabel}</strong>, seuil{" "}
                  <strong className="font-mono">{targetProfile.adaptiveThresholdPct} %</strong>, cadence Part 5{" "}
                  <strong className="font-mono">≤ {targetProfile.part5TargetSec} s</strong>). Progression sauvegardée localement dans ton navigateur.
                </p>
              </>
            )}

            <div className="pt-1 flex flex-wrap justify-center sm:justify-start gap-2">
              {!metrics.latestScoredSession ? (
                <Link
                  href="/exam/diagnostic"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 transition"
                >
                  <span>Faire le Diagnostic (40 q.)</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <Link
                  href="/practice/5"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 transition"
                >
                  <span>S&apos;entraîner en Part 5</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
              <button
                type="button"
                onClick={() => setGoalModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Modifier mon objectif ({metrics.targetScore})</span>
              </button>
              <Link
                href="/practice"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 transition dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Voir les 7 parties
              </Link>
            </div>
          </div>
        </div>

        {/* Dernier score Listening / Reading */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Dernier score L / R
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {metrics.latestScoredSession
                ? metrics.latestScoredSession.mode === "FULL_MOCK"
                  ? "Test blanc"
                  : "Diagnostic"
                : "En attente"}
            </span>
          </div>

          <div className="space-y-3.5">
            <div>
              <div className="flex justify-between text-sm mb-1.5">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Listening</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {metrics.latestScoredSession?.scaledListening ?? "—"}{" "}
                  <span className="font-normal text-slate-400">/ 495</span>
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-500 transition-all"
                  style={{
                    width: `${
                      metrics.latestScoredSession?.scaledListening
                        ? Math.round((metrics.latestScoredSession.scaledListening / 495) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1.5">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Reading</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {metrics.latestScoredSession?.scaledReading ?? "—"}{" "}
                  <span className="font-normal text-slate-400">/ 495</span>
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all"
                  style={{
                    width: `${
                      metrics.latestScoredSession?.scaledReading
                        ? Math.round((metrics.latestScoredSession.scaledReading / 495) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              P5 :{" "}
              <strong className="font-mono text-slate-800 dark:text-slate-200">
                {metrics.part5AvgSec !== null ? `${metrics.part5AvgSec}s` : "—"}
              </strong>{" "}
              <span className="opacity-70">(≤{targetProfile.part5TargetSec}s)</span> · P7 :{" "}
              <strong className="font-mono text-slate-800 dark:text-slate-200">
                {metrics.part7AvgSec !== null ? `${metrics.part7AvgSec}s` : "—"}
              </strong>
            </span>
            <Link
              href="/exam"
              className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              Diagnostic →
            </Link>
          </div>
        </div>
      </section>

      {/* Ligne 2 : Continuer mon parcours + Recommandé pour toi */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Continuer mon parcours
              </span>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                Part 5 · {metrics.part5AccuracyPct !== null ? `${metrics.part5AccuracyPct} %` : "—"}
              </span>
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Part 5 — Phrases à compléter (cible ≤ {targetProfile.part5TargetSec} s)
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {metrics.part5TotalAttempts > 0
                ? `${metrics.part5CorrectAttempts} / ${metrics.part5TotalAttempts} bonnes réponses enregistrées en Part 5.`
                : "Aucune tentative enregistrée pour l'instant. Commence par une série de 10 ou 15 questions."}
            </p>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Couverture de la banque Part 5</span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {metrics.part5AnsweredDistinct} / {metrics.part5ActiveCount || 204} vues
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all"
                  style={{ width: `${metrics.part5CoveragePct}%` }}
                />
              </div>
            </div>

            <Link
              href="/practice/5"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
            >
              <Target className="h-4 w-4" />
              <span>
                {metrics.part5TotalAttempts > 0
                  ? "Reprendre l'entraînement Part 5"
                  : "Lancer ma première série Part 5"}
              </span>
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Recommandé pour Objectif {metrics.targetScore}
              </span>
              {metrics.weakestCategory ? (
                <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30">
                  Sous le seuil ({targetProfile.adaptiveThresholdPct} %)
                </span>
              ) : (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Palier {targetProfile.tierRangeLabel}
                </span>
              )}
            </div>

            {metrics.weakestCategory ? (
              <>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Travailler : {getCategoryLabel(metrics.weakestCategory.category)}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Taux récent :{" "}
                  <strong className="font-mono text-rose-600 dark:text-rose-400">
                    {Math.round(metrics.weakestCategory.recentAccuracy * 100)} %
                  </strong>{" "}
                  (cible ≥ {targetProfile.adaptiveThresholdPct} %) sur {metrics.weakestCategory.totalAttempts} tentative
                  {metrics.weakestCategory.totalAttempts > 1 ? "s" : ""}.
                </p>
              </>
            ) : (
              <>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Calibration initiale requise
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Réponds à au moins 5 questions d&apos;une même catégorie pour activer les recommandations ciblées vers ton objectif <strong>{metrics.targetScore}</strong>.
                </p>
              </>
            )}
          </div>

          <Link
            href={
              metrics.weakestCategory
                ? `/practice/5?category=${encodeURIComponent(metrics.weakestCategory.category)}&limit=10`
                : `/practice/5?difficulty=${targetProfile.recommendedPracticeDifficulty}&limit=10`
            }
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-blue-600 py-2.5 text-sm font-semibold text-blue-600 hover:bg-blue-50 transition dark:border-blue-500 dark:text-blue-400 dark:hover:bg-blue-500/10"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {metrics.weakestCategory
                ? "Lancer le drill ciblé"
                : targetProfile.recommendedPracticeLabel}
            </span>
          </Link>
        </div>
      </section>

      {/* Ligne 3 : Activité récente */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Activité récente
          </h3>
          <Link
            href="/stats"
            className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            Voir les statistiques →
          </Link>
        </div>

        {metrics.recentSessions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center dark:border-slate-800 dark:bg-slate-900/40">
            <BookOpen className="mx-auto h-7 w-7 text-slate-400 mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Aucune activité enregistrée pour le moment
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Tes séries d&apos;entraînement, diagnostics et tests blancs apparaîtront ici dès que tu auras terminé une session.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {metrics.recentSessions.map((s) => {
              const pct =
                s.totalQuestions > 0
                  ? Math.round((s.correctCount / s.totalQuestions) * 100)
                  : 0;
              const isScoredExam = s.mode === "DIAGNOSTIC" || s.mode === "FULL_MOCK";
              const parts = (() => {
                try {
                  return JSON.parse(s.partsJson) as number[];
                } catch {
                  return [];
                }
              })();

              return (
                <div
                  key={s.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-200/80 font-mono text-xs font-bold dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
                      {isScoredExam ? (
                        <ClipboardCheck className="h-4 w-4" />
                      ) : (
                        `P${parts.join(",") || "5"}`
                      )}
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {s.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                        <span>{s.totalQuestions} questions</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {s.durationSec}s
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p
                      className={`font-mono font-bold ${
                        pct >= targetProfile.adaptiveThresholdPct
                          ? "text-emerald-600 dark:text-emerald-400"
                          : pct >= targetProfile.adaptiveThresholdPct - 20
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {s.correctCount}/{s.totalQuestions} ({pct} %)
                    </p>
                    {isScoredExam && s.totalScoreMin && s.totalScoreMax ? (
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        Est. {s.totalScoreMin}–{s.totalScoreMax} / 990
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-400 flex items-center justify-end gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                        Entraînement ciblé
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {goalModalOpen && (
        <TargetGoalModal
          currentScore={metrics.targetScore}
          onClose={() => setGoalModalOpen(false)}
        />
      )}
    </div>
  );
}
