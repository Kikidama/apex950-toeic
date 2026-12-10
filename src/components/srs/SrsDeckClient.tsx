"use client";
import { apiFetch } from "@/lib/client-store/api";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Eye,
  FileText,
  Languages,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { previewSm2Intervals, type Sm2Quality } from "@/lib/srs/sm2";

interface FlashcardItem {
  id: string;
  type: "ERROR_QUESTION" | "VOCABULARY" | "GRAMMAR" | string;
  front: string;
  back: string;
  explanationFr: string | null;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  nextReviewAt: string;
  lastReviewedAt: string | null;
}

interface SrsPayload {
  total: number;
  due: number;
  mastered: number;
  totalLapses: number;
  byType: {
    ERROR_QUESTION: { total: number; due: number };
    VOCABULARY: { total: number; due: number };
    GRAMMAR: { total: number; due: number };
  };
  dueCards: FlashcardItem[];
  upcomingCards: FlashcardItem[];
}

const TYPE_META: Record<string, { label: string; cls: string }> = {
  ERROR_QUESTION: {
    label: "Erreur TOEIC",
    cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
  },
  VOCABULARY: {
    label: "Vocabulaire",
    cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
  },
  GRAMMAR: {
    label: "Grammaire",
    cls: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
  },
};

export function SrsDeckClient() {
  const [filterType, setFilterType] = useState<"ALL" | "ERROR_QUESTION" | "VOCABULARY" | "GRAMMAR">(
    "ALL"
  );
  const [data, setData] = useState<SrsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);

  const loadDeck = useCallback(async (type: string) => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/srs?type=${type}`);
      const json = (await res.json()) as SrsPayload;
      setData(json);
      setRevealed(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDeck(filterType);
  }, [filterType, loadDeck]);

  const currentCard = data?.dueCards[0] ?? null;

  const rateCard = useCallback(
    async (quality: Sm2Quality) => {
      if (!currentCard || submitting) return;
      setSubmitting(true);
      try {
        const res = await apiFetch(`/api/srs/${currentCard.id}/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ quality }),
        });
        if (res.ok) {
          setReviewedCount((c) => c + 1);
          await loadDeck(filterType);
        }
      } finally {
        setSubmitting(false);
      }
    },
    [currentCard, submitting, loadDeck, filterType]
  );

  const deleteCard = async (cardId: string) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/srs/${cardId}/review`, { method: "DELETE" });
      await loadDeck(filterType);
    } finally {
      setSubmitting(false);
    }
  };

  // Raccourcis clavier : Espace = révéler, 1/2/3/4 = noter SM-2
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!currentCard) return;
      if (e.code === "Space" && !revealed) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed) {
        if (e.key === "1") void rateCard(0);
        else if (e.key === "2") void rateCard(3);
        else if (e.key === "3") void rateCard(4);
        else if (e.key === "4") void rateCard(5);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [currentCard, revealed, rateCard]);

  const previews = currentCard
    ? previewSm2Intervals({
        easeFactor: currentCard.easeFactor,
        intervalDays: currentCard.intervalDays,
        repetitions: currentCard.repetitions,
        lapses: currentCard.lapses,
      })
    : null;

  return (
    <div className="space-y-6">
      {/* KPI SM-2 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-xs font-semibold text-slate-500">À réviser aujourd&apos;hui</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-blue-600 dark:text-blue-400">
            {data ? data.due : "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-xs font-semibold text-slate-500">Total cartes dans le deck</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {data ? data.total : "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-xs font-semibold text-slate-500">Maîtrisées (intervalle ≥ 14 j)</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {data ? data.mastered : "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-xs font-semibold text-slate-500">Révisées cette session</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">
            {reviewedCount}
          </p>
        </div>
      </div>

      {/* Filtres par source */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs">
          {(
            [
              { id: "ALL", label: `Toutes (${data?.due ?? 0})` },
              { id: "ERROR_QUESTION", label: `Erreurs TOEIC (${data?.byType.ERROR_QUESTION.due ?? 0})` },
              { id: "VOCABULARY", label: `Vocabulaire (${data?.byType.VOCABULARY.due ?? 0})` },
              { id: "GRAMMAR", label: `Grammaire (${data?.byType.GRAMMAR.due ?? 0})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterType(f.id)}
              className={`rounded-xl border px-3.5 py-1.5 font-semibold transition ${
                filterType === f.id
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadDeck(filterType)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Carte active ou état vide */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111827]">
          Chargement du deck SM-2...
        </div>
      ) : currentCard && previews ? (
        <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                  TYPE_META[currentCard.type]?.cls ?? "bg-slate-100 text-slate-700"
                }`}
              >
                {TYPE_META[currentCard.type]?.label ?? currentCard.type}
              </span>
              <span className="font-mono text-slate-500">
                Rép. {currentCard.repetitions} · EF {currentCard.easeFactor.toFixed(2)} · Restantes :{" "}
                {data?.dueCards.length ?? 0}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void deleteCard(currentCard.id)}
              title="Retirer cette carte du deck"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Retirer</span>
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-6 dark:border-slate-800 dark:bg-slate-900/50">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              Recto · Rappel actif
            </p>
            <p className="text-lg sm:text-xl font-bold leading-relaxed text-slate-900 dark:text-white">
              {currentCard.front}
            </p>
          </div>

          {!revealed ? (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
            >
              <Eye className="h-4 w-4" />
              <span>Révéler la réponse (Espace)</span>
            </button>
          ) : (
            <div className="space-y-5">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-500/30 dark:bg-emerald-500/10 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Verso · Réponse attendue
                </p>
                <p className="text-base sm:text-lg font-bold text-emerald-950 dark:text-emerald-100">
                  {currentCard.back}
                </p>
                {currentCard.explanationFr && (
                  <p className="pt-2 border-t border-emerald-200/70 dark:border-emerald-500/20 text-xs sm:text-sm text-emerald-900/90 dark:text-emerald-200 leading-relaxed">
                    {currentCard.explanationFr}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 text-center">
                  Comment as-tu retrouvé la réponse ? (raccourcis 1 · 2 · 3 · 4)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      { q: 0 as Sm2Quality, key: "1", label: "À revoir", cls: "border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200" },
                      { q: 3 as Sm2Quality, key: "2", label: "Difficile", cls: "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200" },
                      { q: 4 as Sm2Quality, key: "3", label: "Bien", cls: "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-200" },
                      { q: 5 as Sm2Quality, key: "4", label: "Facile", cls: "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200" },
                    ]
                  ).map((btn) => (
                    <button
                      key={btn.q}
                      type="button"
                      disabled={submitting}
                      onClick={() => void rateCard(btn.q)}
                      className={`rounded-xl border px-3 py-3 text-center transition disabled:opacity-50 ${btn.cls}`}
                    >
                      <div className="text-sm font-bold">{btn.label}</div>
                      <div className="font-mono text-[11px] opacity-80 mt-0.5">
                        [{btn.key}] → {previews[btn.q]}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-8 sm:p-10 text-center shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {data && data.total > 0
                ? "Toutes les cartes dues aujourd'hui sont révisées !"
                : "Aucune carte SRS dans ton deck pour le moment"}
            </h2>
            <p className="mx-auto max-w-lg text-sm text-slate-500 dark:text-slate-400">
              Chaque erreur en entraînement crée automatiquement une carte de révision. Tu peux aussi ajouter des mots business ou des fiches de grammaire en un clic.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
            <Link
              href="/practice"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Faire une série d&apos;entraînement</span>
            </Link>
            <Link
              href="/vocabulary"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Languages className="h-3.5 w-3.5" />
              <span>Ajouter du vocabulaire</span>
            </Link>
            <Link
              href="/grammar"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Fiches de grammaire</span>
            </Link>
          </div>
        </div>
      )}

      {/* Prochaines cartes planifiées */}
      {data && data.upcomingCards.length > 0 && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-blue-600" />
            <span>Prochaines révisions planifiées ({data.upcomingCards.length})</span>
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {data.upcomingCards.slice(0, 10).map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                    {c.front}
                  </span>
                  <span className="text-slate-500">
                    {TYPE_META[c.type]?.label ?? c.type} · intervalle {c.intervalDays} j
                  </span>
                </div>
                <span className="font-mono text-slate-500 shrink-0">
                  {new Date(c.nextReviewAt).toLocaleDateString("fr-FR")}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
