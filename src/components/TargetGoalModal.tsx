"use client";

import { useState } from "react";
import { Check, Clock, Gauge, Languages, Sliders, Target, X } from "lucide-react";
import {
  clampTargetScore,
  getTargetProfile,
  TARGET_SCORE_PRESETS,
} from "@/lib/toeic/target-profile";
import { setLocalTargetScore } from "@/lib/client-store/storage";

export function TargetGoalModal({
  currentScore,
  onClose,
  onSaved,
}: {
  currentScore: number;
  onClose: () => void;
  onSaved?: (nextScore: number) => void;
}) {
  const [score, setScore] = useState<number>(() => clampTargetScore(currentScore));
  const preview = getTargetProfile(score);

  function handleSave() {
    const clean = clampTargetScore(score);
    setLocalTargetScore(clean);
    onSaved?.(clean);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="target-goal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#0f172a] space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="target-goal-title"
                className="text-base font-extrabold text-slate-900 dark:text-white"
              >
                Personnaliser mon objectif TOEIC
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Adapte automatiquement les paliers, les drills, les rythmes, les seuils et les graphiques.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Presets rapides */}
        <div className="space-y-2">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Objectifs fréquents
          </label>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {TARGET_SCORE_PRESETS.map((p) => {
              const active = score === p.score;
              return (
                <button
                  key={p.score}
                  type="button"
                  onClick={() => setScore(p.score)}
                  className={`rounded-xl border px-2 py-2 text-center transition ${
                    active
                      ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
            <span className="font-mono text-base font-extrabold text-blue-600 dark:text-blue-400">
              {preview.targetScore} / 990
              <span className="ml-1.5 rounded-md bg-blue-100 px-1.5 py-0.5 text-[10px] text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                {preview.cefr} · {preview.tierName}
              </span>
            </span>
          </div>
          <input
            type="range"
            min={500}
            max={990}
            step={5}
            value={score}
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
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Adaptation automatique appliquée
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

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition shadow-xs"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Appliquer l&apos;objectif {preview.targetScore}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
