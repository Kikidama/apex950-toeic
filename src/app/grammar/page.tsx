"use client";

import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import grammarStatic from "@/data/grammar-static.json";
import { getCategoryShortLabel } from "@/lib/toeic/categories";
import { useBankAndState } from "@/lib/client-store/useBankAndState";

export default function GrammarIndexPage() {
  const { state } = useBankAndState();

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Fiches de grammaire TOEIC ciblées
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Chaque fiche va droit à l&apos;essentiel (règle, exemples annotés, pièges 900/950) et se relie directement à tes catégories d&apos;erreurs.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {grammarStatic.map((s) => {
          const stat = state.categoryStats[s.category];
          const pct =
            stat && stat.totalAttempts > 0
              ? Math.round(stat.recentAccuracy * 100)
              : null;

          return (
            <Link
              key={s.id}
              href={`/grammar/${s.slug}`}
              className="group rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs hover:border-blue-400 transition dark:border-slate-800 dark:bg-[#111827] dark:hover:border-blue-500/50 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 border border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
                    <FileText className="h-3.5 w-3.5" />
                    {s.partFocus}
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    {pct !== null
                      ? `Réussite : ${pct}% (${stat.totalAttempts}x)`
                      : getCategoryShortLabel(s.category)}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                  {s.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {s.summaryFr}
                </p>
              </div>

              <div className="flex items-center justify-between text-xs font-semibold text-blue-600 dark:text-blue-400">
                <span>Lire la fiche & pièges 950</span>
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
