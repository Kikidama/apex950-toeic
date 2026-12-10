"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Part5Arena } from "@/components/quiz/Part5Arena";

function Part5Inner() {
  const params = useSearchParams();
  const limitRaw = params.get("limit");
  const limitNum = limitRaw ? Number(limitRaw) : 15;

  return (
    <Part5Arena
      initialDifficulty={params.get("difficulty") ?? "ALL"}
      initialLimit={Number.isNaN(limitNum) ? 15 : limitNum}
      initialCategory={params.get("category") ?? "ALL"}
    />
  );
}

export default function PracticePart5Page() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl p-8 text-center text-sm text-slate-500">
          Chargement de la Part 5...
        </div>
      }
    >
      <Part5Inner />
    </Suspense>
  );
}
