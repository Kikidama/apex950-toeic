"use client";

import { useMemo } from "react";
import { FullMockRunner } from "@/components/exam/FullMockRunner";
import { useBankAndState } from "@/lib/client-store/useBankAndState";
import { getAvailabilityFromState } from "@/lib/client-store/api";

export default function FullMockPage() {
  const { bank, state, ready } = useBankAndState();

  const availability = useMemo(() => {
    if (!bank) return null;
    return getAvailabilityFromState(bank, state);
  }, [bank, state]);

  if (!ready || !availability) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-sm text-slate-500">
        Chargement des 3 tests blancs réservés...
      </div>
    );
  }

  return <FullMockRunner initialAvailability={availability} />;
}
