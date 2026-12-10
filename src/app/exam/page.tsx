"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  Clock,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { useBankAndState } from "@/lib/client-store/useBankAndState";
import { getAvailabilityFromState } from "@/lib/client-store/api";

export default function ExamHubPage() {
  const { bank, state } = useBankAndState();

  const { pastExams, mockAvailability } = useMemo(() => {
    const exams = [...state.sessions]
      .filter(
        (s) =>
          ["DIAGNOSTIC", "DIAGNOSTIC_PART5", "FULL_MOCK"].includes(s.mode) &&
          s.completedAt !== null
      )
      .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))
      .slice(0, 10);

    const avail = bank
      ? getAvailabilityFromState(bank, state)
      : {
          canStart: true,
          remainingReservedMocks: 3,
          totalReservedMocks: 3,
          trainingAvailableTotal: 617,
        };

    return { pastExams: exams, mockAvailability: avail };
  }, [bank, state]);

  return (
    <div className="space-y-6">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                Disponible
              </span>
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Test diagnostic complet (40 questions · L + R)
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                <strong>20 Listening</strong> (Parts 2, 3, 4 avec audio multi-accents) +{" "}
                <strong>20 Reading</strong> (Parts 5, 6, 7 en écran scindé), sans correction avant la fin. Calcule ta <strong>fourchette conservatrice /990</strong> (Listening /495 + Reading /495).
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-slate-500">
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                ⏱ ~25 min (15 min Reading)
              </span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                <ShieldCheck className="inline h-3.5 w-3.5 mr-1 text-emerald-600" />
                Listening + Reading vérifiés
              </span>
            </div>
          </div>

          <Link
            href="/exam/diagnostic"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
          >
            <span>Lancer le diagnostic</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-400 dark:border-indigo-500/30">
                <Trophy className="h-5 w-5" />
              </div>
              {mockAvailability.canStart ? (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                  {mockAvailability.remainingReservedMocks} / {mockAvailability.totalReservedMocks}{" "}
                  tests blancs réservés restants
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30">
                  <AlertTriangle className="h-3 w-3" />
                  0 / {mockAvailability.totalReservedMocks} test blanc réservé restant
                </span>
              )}
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Test blanc complet (200 questions · 2 h)
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                <strong>3 tests blancs fixes réservés (3 × 200 q.)</strong>, strictement exclus de l&apos;entraînement, du diagnostic et du mode adaptatif (Objectif {state.profile.targetScore}).{" "}
                <strong>Listening 45 min</strong> (1 écoute max, questions Parts 3–4 lues + 8 s) + <strong>Reading 75 min</strong>.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-slate-500">
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                ⏱ 2 h (45 min L + 75 min R)
              </span>
              <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-blue-700 font-semibold dark:bg-blue-500/15 dark:text-blue-300">
                Entraînement séparé : {mockAvailability.trainingAvailableTotal} q.
              </span>
            </div>
          </div>

          <Link
            href="/exam/mock"
            className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition ${
              mockAvailability.canStart
                ? "bg-indigo-600 text-white hover:bg-indigo-700"
                : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            <span>
              {mockAvailability.canStart
                ? "Ouvrir le Test blanc complet"
                : "Voir le statut des 3 tests blancs"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
          Historique des diagnostics & tests blancs
        </h3>
        {pastExams.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/40">
            Aucun diagnostic ni test blanc réalisé pour le moment.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {pastExams.map((e) => (
              <div key={e.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{e.title}</p>
                  <p className="text-xs text-slate-500 flex items-center gap-2">
                    <span>
                      {e.correctCount}/{e.totalQuestions} (
                      {Math.round((e.correctCount / Math.max(1, e.totalQuestions)) * 100)} %)
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {Math.floor(e.durationSec / 60)}m {e.durationSec % 60}s
                    </span>
                  </p>
                </div>
                <div className="text-right">
                  {e.totalScoreMin && e.totalScoreMax ? (
                    <>
                      <p className="font-mono font-bold text-blue-700 dark:text-blue-300">
                        {e.totalScoreMin} – {e.totalScoreMax} / 990
                      </p>
                      {e.isPartialEstimate && (
                        <span className="text-[11px] text-amber-600 dark:text-amber-400">
                          Indicatif (diagnostic)
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="font-mono text-xs font-semibold text-slate-500">
                      {Math.round((e.correctCount / Math.max(1, e.totalQuestions)) * 100)} % · Part 5
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
