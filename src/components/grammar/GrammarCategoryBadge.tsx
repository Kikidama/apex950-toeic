"use client";

import { useBankAndState } from "@/lib/client-store/useBankAndState";

export function GrammarCategoryBadge({ category }: { category: string }) {
  const { state } = useBankAndState();
  const stat = state.categoryStats[category];
  if (!stat || stat.totalAttempts === 0) return null;

  return (
    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono font-semibold text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
      Ton taux : {Math.round(stat.recentAccuracy * 100)} % ({stat.totalAttempts} essais)
    </span>
  );
}
