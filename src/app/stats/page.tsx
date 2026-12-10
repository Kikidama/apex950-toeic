"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Clock,
  FileText,
  Pencil,
  RotateCcw,
  Target,
} from "lucide-react";
import { getCategoryLabel, PART5_CANONICAL_CATEGORIES } from "@/lib/toeic/categories";
import { getTargetProfile } from "@/lib/toeic/target-profile";
import { ScoreTrendChart, type ScorePoint } from "@/components/stats/ScoreTrendChart";
import { TargetGoalModal } from "@/components/TargetGoalModal";
import { useBankAndState } from "@/lib/client-store/useBankAndState";
import { resetLocalProgress } from "@/lib/client-store/storage";

const GRAMMAR_BY_CATEGORY: Record<string, string> = {
  word_families: "word-families",
  verb_forms: "verb-forms",
  pronouns: "pronouns",
  prep_vs_conj: "prepositions-vs-conjunctions",
  business_vocab: "business-collocations",
  comparatives_quantifiers: "comparatives",
};

export default function StatsPage() {
  const { bank, state } = useBankAndState();
  const [confirmReset, setConfirmReset] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);

  const targetProfile = useMemo(
    () => getTargetProfile(state.profile.targetScore),
    [state.profile.targetScore]
  );

  const {
    minAdaptiveAttempts,
    points,
    byPart,
    eligibleWeaknesses,
    statByCatId,
    totalAttempts,
  } = useMemo(() => {
    const minAd = state.profile.adaptiveMinAttempts ?? 10;

    const scoredSessions = [...state.sessions]
      .filter(
        (s) =>
          (s.mode === "DIAGNOSTIC" || s.mode === "FULL_MOCK") &&
          s.completedAt !== null &&
          s.totalScore !== null
      )
      .sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? ""))
      .slice(-15);

    const pts: ScorePoint[] = scoredSessions.map((s, idx) => ({
      id: s.id,
      label: s.mode === "FULL_MOCK" ? `Blanc #${idx + 1}` : `Diag #${idx + 1}`,
      mode: s.mode,
      central: s.totalScore ?? 0,
      min: s.totalScoreMin ?? 0,
      max: s.totalScoreMax ?? 0,
    }));

    const partMap = new Map<number, { total: number; correct: number; timeSum: number }>();
    for (const a of state.attempts) {
      const p = bank?.questionById.get(a.questionId)?.part;
      if (!p) continue;
      const cur = partMap.get(p) ?? { total: 0, correct: 0, timeSum: 0 };
      partMap.set(p, {
        total: cur.total + 1,
        correct: cur.correct + (a.isCorrect ? 1 : 0),
        timeSum: cur.timeSum + a.timeSpentSec,
      });
    }

    const catList = Object.values(state.categoryStats).sort((a, b) =>
      a.recentAccuracy !== b.recentAccuracy
        ? a.recentAccuracy - b.recentAccuracy
        : b.totalAttempts - a.totalAttempts
    );
    const weak = catList.filter(
      (c) => c.totalAttempts >= 5 && c.recentAccuracy < targetProfile.adaptiveThreshold
    );
    const catMap = new Map(catList.map((c) => [c.category, c]));

    return {
      minAdaptiveAttempts: minAd,
      points: pts,
      byPart: partMap,
      eligibleWeaknesses: weak,
      statByCatId: catMap,
      totalAttempts: state.attempts.length,
    };
  }, [bank, state, targetProfile]);

  const thresholdPct = targetProfile.adaptiveThresholdPct;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Évolution du score estimé (/990) · Cible {targetProfile.targetScore}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Diagnostics initiaux et examens blancs complets · fourchettes conservatrices
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setGoalModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
            >
              <Pencil className="h-3 w-3" />
              <span>Objectif {targetProfile.targetScore}</span>
            </button>
            <Link
              href="/exam/diagnostic"
              className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              Passer un diagnostic →
            </Link>
          </div>
        </div>

        <ScoreTrendChart points={points} targetScore={targetProfile.targetScore} />
      </section>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Analyse des faiblesses & prochains exercices recommandés
          </h2>
          <span className="text-[11px] font-mono text-slate-500">
            Seuil Objectif {targetProfile.targetScore} : &lt; {thresholdPct} % (≥ 5 essais)
          </span>
        </div>

        {eligibleWeaknesses.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
            <AlertCircle className="mx-auto h-6 w-6 text-slate-400 mb-2" />
            {totalAttempts === 0
              ? "Aucune donnée pour le moment. Réalise un diagnostic ou une série Part 5."
              : `Aucune catégorie sous ${thresholdPct} % (ou moins de 5 tentatives par catégorie pour l'instant).`}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {eligibleWeaknesses.slice(0, 4).map((w) => {
              const pct = Math.round(w.recentAccuracy * 100);
              const slug = GRAMMAR_BY_CATEGORY[w.category];
              return (
                <div
                  key={w.category}
                  className="rounded-2xl border border-rose-200/80 bg-rose-50/35 p-4 flex flex-col justify-between space-y-3 dark:border-rose-500/30 dark:bg-rose-950/15"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                        {getCategoryLabel(w.category)}
                      </h3>
                      <span className="font-mono text-xs font-bold text-rose-700 dark:text-rose-300">
                        {pct} % ({w.totalAttempts} essais)
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      Temps moyen : <strong className="font-mono">{Math.round(w.avgTimeSec)} s</strong> · Objectif : ≥ {thresholdPct} % sous {targetProfile.part5TargetSec} s
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/practice/5?category=${encodeURIComponent(w.category)}&limit=10`}
                      className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Target className="h-3.5 w-3.5" />
                      <span>Drill ciblé</span>
                    </Link>
                    {slug && (
                      <Link
                        href={`/grammar/${slug}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Fiche grammaire</span>
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Précision & rythme par catégorie (Part 5)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Déblocage du palier cible ({targetProfile.tierRangeLabel}) après ≥ {minAdaptiveAttempts} tentatives et ≥ {thresholdPct} % de réussite (cible ≤ {targetProfile.part5TargetSec} s/q).
          </p>
        </div>

        <div className="space-y-3">
          {PART5_CANONICAL_CATEGORIES.map((cat) => {
            const st = statByCatId.get(cat.id);
            const total = st?.totalAttempts ?? 0;
            const pct = total > 0 ? Math.round((st!.recentAccuracy ?? 0) * 100) : null;
            const avgSec = total > 0 ? Math.round(st!.avgTimeSec) : null;
            const promoted =
              total >= minAdaptiveAttempts &&
              (st?.recentAccuracy ?? 0) >= targetProfile.adaptiveThreshold;

            return (
              <div
                key={cat.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {cat.labelFr}
                    </span>
                    {promoted ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                        Palier {st?.adaptiveLevel ?? targetProfile.unlockedDiffMin}+ actif
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {total}/{minAdaptiveAttempts} essais
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-4 text-xs font-mono">
                    <span className="text-slate-500 inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {avgSec !== null ? `${avgSec} s` : "—"}
                    </span>
                    <span
                      className={`font-bold ${
                        pct === null
                          ? "text-slate-400"
                          : pct >= thresholdPct
                            ? "text-emerald-600 dark:text-emerald-400"
                            : pct >= thresholdPct - 20
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {pct !== null ? `${pct} %` : "—"}
                    </span>
                    <Link
                      href={`/practice/5?category=${encodeURIComponent(cat.id)}&limit=10`}
                      className="text-blue-600 hover:underline dark:text-blue-400 inline-flex items-center gap-0.5 font-sans font-semibold"
                    >
                      <span>Drill</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>

                <div className="h-2 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      pct === null
                        ? "bg-slate-300"
                        : pct >= thresholdPct
                          ? "bg-emerald-500"
                          : pct >= thresholdPct - 20
                            ? "bg-amber-500"
                            : "bg-rose-500"
                    }`}
                    style={{ width: `${pct ?? 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Synthèse par partie (Parts 1 à 7)
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-center">
          {[1, 2, 3, 4, 5, 6, 7].map((part) => {
            const st = byPart.get(part);
            const pct =
              st && st.total > 0 ? Math.round((st.correct / st.total) * 100) : null;
            const avg =
              st && st.total > 0 ? Math.round(st.timeSum / st.total) : null;
            return (
              <div
                key={part}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                  Part {part}
                </div>
                <div className="mt-1 font-mono text-lg font-extrabold text-slate-900 dark:text-white">
                  {pct !== null ? `${pct} %` : "—"}
                </div>
                <div className="text-[11px] text-slate-500">
                  {st ? `${st.total} q. · ${avg}s` : "0 essai"}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Zone de réinitialisation locale (navigateur uniquement) */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Réinitialiser ma progression locale
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Efface uniquement tes tentatives, sessions et cartes SRS dans ce navigateur (ton objectif {targetProfile.targetScore} et les 3 tests blancs restent conservés).
          </p>
        </div>
        {confirmReset ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                resetLocalProgress();
                setConfirmReset(false);
              }}
              className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Confirmer la remise à zéro
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              Annuler
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Tout remettre à zéro</span>
          </button>
        )}
      </section>

      {goalModalOpen && (
        <TargetGoalModal
          currentScore={targetProfile.targetScore}
          onClose={() => setGoalModalOpen(false)}
        />
      )}
    </div>
  );
}
