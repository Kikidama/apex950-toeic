"use client";
import { apiFetch } from "@/lib/client-store/api";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Flame,
  Gauge,
  Lock,
  Pencil,
  Play,
  RotateCcw,
  ShieldCheck,
  Target,
  Timer,
  XCircle,
  Zap,
} from "lucide-react";
import type { OptionKey } from "@/lib/schemas";
import type { SerializedQuestion } from "@/lib/serializers";
import type { CategoryReadiness } from "@/lib/toeic/adaptive";
import { getCategoryLabel, getCategoryShortLabel, getTrapLabel } from "@/lib/toeic/categories";
import { getTargetProfile, type TargetProfile } from "@/lib/toeic/target-profile";
import { subscribeLocalState } from "@/lib/client-store/storage";
import { TargetGoalModal } from "@/components/TargetGoalModal";

interface Mode950Overview {
  config: { minAttempts: number; threshold: number };
  targetProfile?: TargetProfile;
  readiness: CategoryReadiness[];
  unlockedCount: number;
  weaknessCount: number;
  trainingPart5: number;
  training900Plus: number;
  trainingTargetBand?: number;
  remainingReservedMocks: number;
  trainingAvailableTotal: number;
  recentDrills: Array<{
    id: string;
    mode: string;
    title: string;
    correctCount: number;
    totalQuestions: number;
    durationSec: number;
    completedAt: string | null;
  }>;
}

interface DrillAttempt {
  questionId: string;
  selectedOption: OptionKey | null;
  isCorrect: boolean;
  timeSpentSec: number;
  timedOut: boolean;
}

export function Mode950Client() {
  const [overview, setOverview] = useState<Mode950Overview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [phase, setPhase] = useState<"hub" | "running" | "summary">("hub");
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);

  const [drillLimit, setDrillLimit] = useState(10);
  const [speedSecPerQ, setSpeedSecPerQ] = useState(20);
  const lastTargetScoreRef = useRef<number | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [drillType, setDrillType] = useState<"ADAPTIVE_950" | "SPEED_DRILL" | "WEAKNESS_DRILL">(
    "ADAPTIVE_950"
  );
  const [questions, setQuestions] = useState<SerializedQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [attempts, setAttempts] = useState<Record<string, DrillAttempt>>({});
  const [elapsedForQ, setElapsedForQ] = useState(0);
  const [totalSec, setTotalSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const res = await apiFetch("/api/mode-950");
      const json = (await res.json()) as Mode950Overview;
      setOverview(json);
      const nextTarget = json.targetProfile?.targetScore ?? 950;
      if (lastTargetScoreRef.current !== nextTarget) {
        lastTargetScoreRef.current = nextTarget;
        setSpeedSecPerQ(json.targetProfile?.part5TargetSec ?? 20);
      }
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
    return subscribeLocalState(() => {
      void loadOverview();
    });
  }, [loadOverview]);

  const tp = overview?.targetProfile ?? getTargetProfile(950);
  const thresholdPct = tp.adaptiveThresholdPct;
  const minAttempts = overview?.config.minAttempts ?? 10;

  const currentQ = questions[currentIndex];
  const currentAtt = currentQ ? attempts[currentQ.id] : undefined;

  const submitAnswer = useCallback(
    async (opt: OptionKey | null, timedOut = false) => {
      if (!sessionId || !currentQ || currentAtt || submitting) return;
      setSubmitting(true);
      const spent = timedOut ? speedSecPerQ : Math.max(1, elapsedForQ);
      try {
        const res = await apiFetch("/api/attempts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            questionId: currentQ.id,
            selectedOption: opt,
            timeSpentSec: spent,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          setAttempts((prev) => ({
            ...prev,
            [currentQ.id]: {
              questionId: currentQ.id,
              selectedOption: opt,
              isCorrect: Boolean(data.isCorrect),
              timeSpentSec: spent,
              timedOut,
            },
          }));
        }
      } finally {
        setSubmitting(false);
      }
    },
    [sessionId, currentQ, currentAtt, submitting, speedSecPerQ, elapsedForQ]
  );

  // Chronomètre actif (et compte à rebours strict en Speed Drill)
  useEffect(() => {
    if (phase !== "running" || !currentQ || currentAtt) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setTotalSec((s) => s + 1);
      setElapsedForQ((e) => {
        const next = e + 1;
        if (drillType === "SPEED_DRILL" && next >= speedSecPerQ) {
          if (timerRef.current) clearInterval(timerRef.current);
          void submitAnswer(null, true);
        }
        return next;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [phase, currentQ, currentAtt, drillType, speedSecPerQ, submitAnswer]);

  async function launchDrill(type: "ADAPTIVE_950" | "SPEED_DRILL" | "WEAKNESS_DRILL") {
    setLaunching(true);
    setError(null);
    try {
      const res = await apiFetch("/api/mode-950", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          drillType: type,
          limit: drillLimit,
          secondsPerQuestion: speedSecPerQ,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Impossible de démarrer ce drill.");
      setSessionId(data.session.id);
      setDrillType(type);
      setQuestions(data.questions);
      setCurrentIndex(0);
      setAttempts({});
      setElapsedForQ(0);
      setTotalSec(0);
      setPhase("running");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setLaunching(false);
    }
  }

  async function nextQuestion() {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setElapsedForQ(0);
    } else {
      if (sessionId) {
        await apiFetch(`/api/sessions/${sessionId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ durationSec: totalSec }),
        }).catch(() => {});
      }
      await loadOverview();
      setPhase("summary");
    }
  }

  const summary = useMemo(() => {
    const list = Object.values(attempts);
    const total = list.length;
    const correct = list.filter((a) => a.isCorrect).length;
    const underTarget = list.filter((a) => !a.timedOut && a.timeSpentSec <= speedSecPerQ).length;
    const avgSec =
      total > 0 ? Math.round(list.reduce((s, a) => s + a.timeSpentSec, 0) / total) : 0;
    return {
      total,
      correct,
      accuracyPct: total > 0 ? Math.round((correct / total) * 100) : 0,
      avgSec,
      underTarget,
    };
  }, [attempts, speedSecPerQ]);

  // ==================== HUB ====================
  if (phase === "hub") {
    return (
      <div className="space-y-6">
        {/* Bandeau de transparence sur l'objectif cible et l'isolation du stock */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-5 py-3.5 text-xs shadow-xs dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 border border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30">
              <Target className="h-3.5 w-3.5" />
              Seuil Objectif {tp.targetScore} : ≥ {minAttempts} tentatives & ≥ {thresholdPct} % → Palier{" "}
              {tp.tierRangeLabel}
            </span>
            <button
              type="button"
              onClick={() => setGoalModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 font-semibold text-blue-700 hover:bg-blue-100 transition dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
            >
              <Pencil className="h-3 w-3" />
              <span>Modifier l&apos;objectif</span>
            </button>
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
              <ShieldCheck className="inline h-3.5 w-3.5 mr-1" />
              3 tests blancs réservés protégés
            </span>
          </div>
          <span className="font-mono text-slate-500">
            Pool entraînement Part 5 : <strong>{overview?.trainingPart5 ?? "…"}</strong> q. (dont{" "}
            <strong>{overview?.trainingTargetBand ?? overview?.training900Plus ?? "…"}</strong> au palier{" "}
            {tp.tierRangeLabel})
          </span>
        </div>

        {/* Sélecteur de taille de série et cadence */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-500 uppercase tracking-wider">Taille série :</span>
            {[10, 15].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setDrillLimit(n)}
                className={`rounded-lg border px-3 py-1 font-mono font-bold ${
                  drillLimit === n
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                }`}
              >
                {n} q.
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-500 uppercase tracking-wider">
              Cadence Speed Drill :
            </span>
            {[15, 20, 22, 25, 30].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeedSecPerQ(s)}
                className={`rounded-lg border px-2.5 py-1 font-mono font-bold ${
                  speedSecPerQ === s
                    ? "border-amber-500 bg-amber-500 text-white"
                    : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                }`}
              >
                {s} s/q{s === tp.part5TargetSec ? " ★" : ""}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* 3 Modes adaptatifs */}
        <div className="grid gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30">
                <Target className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Parcours adaptatif Objectif {tp.targetScore}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Sélectionne automatiquement des questions calibrées selon ton palier par catégorie : consolidation{" "}
                <strong>{tp.consolidatingDiffMin === tp.consolidatingDiffMax ? tp.consolidatingDiffMin : `${tp.consolidatingDiffMin}–${tp.consolidatingDiffMax}`}</strong>{" "}
                tant que le seuil n&apos;est pas atteint, bascule automatique sur{" "}
                <strong>{tp.tierRangeLabel}</strong> dès ≥ {minAttempts} tentatives et ≥ {thresholdPct} %.
              </p>
            </div>
            <button
              type="button"
              disabled={launching}
              onClick={() => void launchDrill("ADAPTIVE_950")}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Lancer le parcours ({drillLimit} q.)</span>
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30">
                <Zap className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Drill de vitesse Part 5 ({speedSecPerQ} s/q)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Pour viser <strong>{tp.targetScore}</strong>, boucle la Part 5 en{" "}
                <strong>≤ {tp.part5TotalMinutes} minutes</strong> ({tp.part5TargetSec} s max par question) afin de sécuriser ton temps sur la Part 7. Questions calibrées jusqu&apos;au niveau {tp.unlockedDiffMax}.
              </p>
            </div>
            <button
              type="button"
              disabled={launching}
              onClick={() => void launchDrill("SPEED_DRILL")}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-semibold text-white hover:bg-amber-600 transition disabled:opacity-50"
            >
              <Gauge className="h-3.5 w-3.5" />
              <span>Lancer le Sprint ({drillLimit} q. · {speedSecPerQ} s)</span>
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30">
                <Flame className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Pièges {tp.tierRangeLabel} & Faiblesses ciblées
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Cible en priorité tes catégories &lt; {thresholdPct} % (dès ≥ 5 tentatives) ou les pièges du palier{" "}
                <strong>{tp.tierRangeLabel}</strong>. Chaque erreur alimente automatiquement ton deck SM-2.
              </p>
            </div>
            <button
              type="button"
              disabled={launching}
              onClick={() => void launchDrill("WEAKNESS_DRILL")}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700 transition disabled:opacity-50"
            >
              <Flame className="h-3.5 w-3.5" />
              <span>Lancer le Drill ({drillLimit} q.)</span>
            </button>
          </div>
        </div>

        {/* Tableau d'avancement adaptatif par catégorie */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Paliers adaptatifs par catégorie (Objectif {tp.targetScore})
              </h3>
              <p className="text-xs text-slate-500">
                Chaque catégorie débloque le palier {tp.tierRangeLabel} dès {minAttempts} tentatives et ≥ {thresholdPct} % de précision récente.
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-300">
              {overview?.unlockedCount ?? 0} catégorie(s) au palier {tp.tierRangeLabel}
            </span>
          </div>

          {loadingOverview ? (
            <p className="text-xs text-slate-500">Chargement des paliers...</p>
          ) : !overview || overview.readiness.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
              Aucune donnée de performance par catégorie pour le moment. Lance une série ci-dessus ou dans{" "}
              <Link href="/practice" className="font-semibold text-blue-600 hover:underline">
                Entraînement
              </Link>{" "}
              pour calibrer tes paliers.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="px-3.5 py-2 font-bold">Catégorie</th>
                    <th className="px-3.5 py-2 font-bold text-right">Tentatives</th>
                    <th className="px-3.5 py-2 font-bold text-right">Précision récente</th>
                    <th className="px-3.5 py-2 font-bold text-right">Temps moyen</th>
                    <th className="px-3.5 py-2 font-bold text-right">Statut adaptatif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overview.readiness.map((r) => (
                    <tr key={r.category} className="bg-white dark:bg-[#111827]">
                      <td className="px-3.5 py-2.5 font-semibold text-slate-800 dark:text-slate-200">
                        {getCategoryLabel(r.category)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-slate-600 dark:text-slate-300">
                        {r.totalAttempts}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                        {Math.round(r.recentAccuracy * 100)} %
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-slate-500">
                        {Math.round(r.avgTimeSec)} s
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        {r.status === "UNLOCKED_950" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 border border-emerald-200">
                            Palier {r.adaptiveLevel} débloqué
                          </span>
                        ) : r.status === "CONSOLIDATING" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800 border border-amber-200">
                            Consolidation ({r.adaptiveLevel})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            <Lock className="h-3 w-3" />
                            Calibration ({r.totalAttempts}/{minAttempts})
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {goalModalOpen && (
          <TargetGoalModal
            currentScore={tp.targetScore}
            onClose={() => setGoalModalOpen(false)}
          />
        )}
      </div>
    );
  }

  // ==================== SUMMARY ====================
  if (phase === "summary") {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 border border-blue-200">
                {drillType === "SPEED_DRILL"
                  ? "Bilan Drill Vitesse"
                  : drillType === "WEAKNESS_DRILL"
                    ? `Bilan Pièges ${tp.tierRangeLabel} & Faiblesses`
                    : `Bilan Parcours adaptatif Objectif ${tp.targetScore}`}
              </span>
              <h1 className="mt-2 text-3xl font-extrabold font-mono text-slate-900 dark:text-white">
                {summary.accuracyPct} %{" "}
                <span className="text-base font-sans font-medium text-slate-500">
                  ({summary.correct}/{summary.total})
                </span>
              </h1>
            </div>
            <div className="flex gap-3 text-right">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[11px] font-semibold text-slate-500">Rythme moyen</div>
                <div
                  className={`font-mono text-xl font-extrabold ${
                    summary.avgSec <= speedSecPerQ ? "text-emerald-600" : "text-amber-600"
                  }`}
                >
                  {summary.avgSec} s/q
                </div>
              </div>
              {drillType === "SPEED_DRILL" && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[11px] font-semibold text-slate-500">Dans le temps</div>
                  <div className="font-mono text-xl font-extrabold text-blue-600">
                    {summary.underTarget}/{summary.total}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setPhase("hub")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retour Objectif {tp.targetScore}</span>
            </button>
            <Link
              href="/srs"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:text-slate-200"
            >
              <span>Réviser mes erreurs dans le deck SM-2 →</span>
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-2.5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Correction détaillée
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
                      {q.prompt}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xs text-slate-500">{att?.timeSpentSec ?? 0} s</span>
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                        att?.isCorrect ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {att?.isCorrect
                        ? att.selectedOption
                        : `${att?.timedOut ? "Temps écoulé" : att?.selectedOption ?? "—"} → ${q.correctOption}`}
                    </span>
                    <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
                  </div>
                </summary>
                <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
                  <p className="text-slate-700 dark:text-slate-300">{q.explanationFr}</p>
                </div>
              </details>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== RUNNING DRILL ====================
  if (!currentQ) return null;
  const remainingSec = Math.max(0, speedSecPerQ - elapsedForQ);
  const pctRemaining = Math.round((remainingSec / speedSecPerQ) * 100);
  const trapLabel = getTrapLabel(currentQ.trapType);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setPhase("hub")}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quitter le drill</span>
        </button>

        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            Q {currentIndex + 1} / {questions.length}
          </span>
          <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-bold text-blue-700 border border-blue-200">
            Niv. {currentQ.effectiveDifficulty}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold border ${
              drillType === "SPEED_DRILL"
                ? remainingSec <= 4
                  ? "bg-rose-50 text-rose-700 border-rose-300 animate-pulse"
                  : remainingSec <= 8
                    ? "bg-amber-50 text-amber-800 border-amber-300"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-slate-50 text-slate-600 border-slate-200"
            }`}
          >
            <Timer className="h-3.5 w-3.5" />
            {drillType === "SPEED_DRILL" ? `${remainingSec} s` : `${elapsedForQ} s`}
          </span>
        </div>
      </div>

      {drillType === "SPEED_DRILL" && (
        <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ${
              remainingSec <= 4 ? "bg-rose-500" : remainingSec <= 8 ? "bg-amber-500" : "bg-emerald-500"
            }`}
            style={{ width: `${pctRemaining}%` }}
          />
        </div>
      )}

      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {getCategoryShortLabel(currentQ.category)}
          </span>
          {currentAtt && trapLabel && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800">
              Piège : {trapLabel}
            </span>
          )}
        </div>

        <p className="text-lg font-medium leading-relaxed text-slate-900 dark:text-white">
          {currentQ.prompt}
        </p>

        <div className="space-y-2.5">
          {currentQ.options.map((opt) => {
            const isSel = currentAtt?.selectedOption === opt.key;
            const isRight = opt.key === currentQ.correctOption;
            let rowCls =
              "border-slate-200 bg-slate-50/70 hover:border-blue-400 text-slate-800 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200";
            if (currentAtt && isRight) {
              rowCls =
                "border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold dark:bg-emerald-500/15 dark:text-emerald-100";
            } else if (currentAtt && isSel && !isRight) {
              rowCls =
                "border-rose-400 bg-rose-50 text-rose-950 font-semibold dark:bg-rose-500/15 dark:text-rose-100";
            }
            return (
              <button
                key={opt.key}
                type="button"
                disabled={Boolean(currentAtt) || submitting}
                onClick={() => void submitAnswer(opt.key, false)}
                className={`w-full flex items-center gap-3.5 rounded-2xl border px-4 py-3 text-left transition ${rowCls}`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-slate-300 font-mono text-xs font-bold">
                  {opt.key}
                </span>
                <span>{opt.text}</span>
              </button>
            );
          })}
        </div>

        {currentAtt && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs sm:text-sm space-y-1.5 dark:border-slate-800 dark:bg-slate-900/50">
              <p className="font-bold text-slate-900 dark:text-white">
                {currentAtt.isCorrect
                  ? `Exact (${currentQ.correctOption}) en ${currentAtt.timeSpentSec} s !`
                  : currentAtt.timedOut
                    ? `Temps écoulé (${speedSecPerQ} s) · Réponse : ${currentQ.correctOption} (carte ajoutée au deck SM-2)`
                    : `Réponse attendue : ${currentQ.correctOption} (carte ajoutée au deck SM-2)`}
              </p>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                {currentQ.explanationFr}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void nextQuestion()}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <span>
                {currentIndex + 1 < questions.length ? "Question suivante" : "Voir le bilan du drill"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
