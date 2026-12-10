"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  Clock,
  Gauge,
  Languages,
  ShieldCheck,
  Sliders,
  Target,
  Upload,
  X,
} from "lucide-react";
import {
  clampTargetScore,
  getTargetProfile,
  TARGET_SCORE_PRESETS,
} from "@/lib/toeic/target-profile";
import { setLocalTargetScore } from "@/lib/client-store/storage";

export function TargetGoalModal({
  currentScore,
  mandatory = false,
  onClose,
  onSaved,
  onImportClick,
}: {
  currentScore: number;
  mandatory?: boolean;
  onClose?: () => void;
  onSaved?: (nextScore: number) => void;
  onImportClick?: () => void;
}) {
  // En mode onboarding obligatoire, l'utilisateur doit choisir activement son objectif
  const [score, setScore] = useState<number | null>(() =>
    mandatory ? null : clampTargetScore(currentScore)
  );
  const preview = score !== null ? getTargetProfile(score) : null;

  function handleSave() {
    if (score === null) return;
    const clean = clampTargetScore(score);
    setLocalTargetScore(clean);
    onSaved?.(clean);
    onClose?.();
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
        mandatory
          ? "bg-slate-950/80 backdrop-blur-md"
          : "bg-slate-900/55 backdrop-blur-xs"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="target-goal-title"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 shadow-2xl dark:border-slate-700 dark:bg-[#0f172a] space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/25">
              <Target className="h-5 w-5" />
            </div>
            <div>
              {mandatory && (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30 mb-1">
                  Bienvenue sur Apex TOEIC · Étape 1/1
                </span>
              )}
              <h2
                id="target-goal-title"
                className="text-lg font-extrabold text-slate-900 dark:text-white"
              >
                {mandatory
                  ? "Définis ton objectif TOEIC avant de commencer"
                  : "Personnaliser mon objectif TOEIC"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {mandatory
                  ? "Choisis le score que tu vises : toute la plateforme (paliers de questions, seuils, drills de vitesse, vocabulaire et stats) s'adapte automatiquement."
                  : "Adapte automatiquement les paliers, les drills, les rythmes, les seuils et les graphiques."}
              </p>
            </div>
          </div>
          {!mandatory && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Presets rapides */}
        <div className="space-y-2">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Choisis ton objectif TOEIC (/990)
          </label>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {TARGET_SCORE_PRESETS.map((p) => {
              const active = score === p.score;
              return (
                <button
                  key={p.score}
                  type="button"
                  onClick={() => setScore(p.score)}
                  className={`rounded-xl border px-2 py-2.5 text-center transition ${
                    active
                      ? "border-blue-600 bg-blue-600 text-white shadow-xs ring-2 ring-blue-500/30"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  <div className="font-mono text-sm font-extrabold">{p.score}</div>
                  <div
                    className={`text-[10px] font-semibold ${
                      active ? "text-blue-100" : "text-slate-400"
                    }`}
                  >
                    {p.cefr}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Réglage fin par pas de 5 points */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Sliders className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              Ajustement précis (500 → 990)
            </span>
            {preview ? (
              <span className="font-mono text-base font-extrabold text-blue-600 dark:text-blue-400">
                {preview.targetScore} / 990
                <span className="ml-1.5 rounded-md bg-blue-100 px-1.5 py-0.5 text-[10px] text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                  {preview.cefr} · {preview.tierName}
                </span>
              </span>
            ) : (
              <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                Sélectionne un score ci-dessus
              </span>
            )}
          </div>
          <input
            type="range"
            min={500}
            max={990}
            step={5}
            value={score ?? 750}
            onChange={(e) => setScore(Number(e.target.value))}
            aria-label="Score TOEIC cible"
            className="w-full accent-blue-600 cursor-pointer"
          />
          <div className="flex justify-between font-mono text-[10px] text-slate-400">
            <span>500</span>
            <span>650</span>
            <span>750</span>
            <span>850</span>
            <span>950</span>
            <span>990</span>
          </div>
        </div>

        {/* Aperçu en direct de tout ce qui s'adapte */}
        {preview ? (
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Ton programme personnalisé ({preview.targetScore}/990)
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-slate-200/90 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                  <Target className="h-3.5 w-3.5 text-blue-600" />
                  <span>Seuil & palier adaptatif</span>
                </div>
                <div className="mt-1 font-mono font-bold text-slate-900 dark:text-white">
                  ≥ {preview.adaptiveThresholdPct} % → niv. {preview.tierRangeLabel}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/90 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                  <Gauge className="h-3.5 w-3.5 text-amber-500" />
                  <span>Rythme cible Part 5</span>
                </div>
                <div className="mt-1 font-mono font-bold text-slate-900 dark:text-white">
                  ≤ {preview.part5TargetSec} s/q ({preview.part5TotalMinutes} min)
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/90 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                  <Clock className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Rythme cible Part 7</span>
                </div>
                <div className="mt-1 font-mono font-bold text-slate-900 dark:text-white">
                  ≤ {preview.part7TargetSec} s/question
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/90 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                  <Languages className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Vocabulaire prioritaire</span>
                </div>
                <div className="mt-1 font-mono font-bold text-slate-900 dark:text-white">
                  {preview.recommendedVocabLabel}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
            Clique sur un objectif ci-dessus (ou déplace le curseur) pour voir ton programme adapté avant de commencer.
          </div>
        )}

        {mandatory && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5 text-[11px] text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              <strong>100 % gratuit & personnel</strong> : ta progression (0 tentative au départ, 3 tests blancs intacts) reste enregistrée uniquement dans ton navigateur. Tu pourras modifier ton objectif à tout moment.
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          {mandatory && onImportClick ? (
            <button
              type="button"
              onClick={onImportClick}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300 transition"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Importer une sauvegarde (.json)</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            {!mandatory && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Annuler
              </button>
            )}
            <button
              type="button"
              disabled={preview === null}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition shadow-xs disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {mandatory ? (
                <>
                  <span>
                    {preview
                      ? `Commencer avec l'objectif ${preview.targetScore}`
                      : "Choisis ton objectif pour commencer"}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Appliquer l&apos;objectif {preview?.targetScore}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
