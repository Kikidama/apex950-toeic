"use client";
import { apiFetch } from "@/lib/client-store/api";

import { useState } from "react";
import { Check, RefreshCw } from "lucide-react";

export function AddGrammarToSrsButton({ slug }: { slug: string }) {
  const [state, setState] = useState<"idle" | "loading" | "added">("idle");

  async function add() {
    if (state !== "idle") return;
    setState("loading");
    try {
      const res = await apiFetch("/api/srs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grammarSlug: slug }),
      });
      if (res.ok) setState("added");
      else setState("idle");
    } catch {
      setState("idle");
    }
  }

  return (
    <button
      type="button"
      onClick={() => void add()}
      disabled={state !== "idle"}
      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
        state === "added"
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
      }`}
    >
      {state === "added" ? <Check className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
      <span>{state === "added" ? "Dans ton deck SM-2" : "Ajouter au deck SM-2"}</span>
    </button>
  );
}
