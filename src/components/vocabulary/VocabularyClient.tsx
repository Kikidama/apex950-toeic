"use client";
import { apiFetch } from "@/lib/client-store/api";

import { useEffect, useState } from "react";
import { Check, Lightbulb, Plus, Search, Target, Volume2 } from "lucide-react";
import { useBankAndState } from "@/lib/client-store/useBankAndState";
import { getTargetProfile } from "@/lib/toeic/target-profile";

interface VocabItem {
  id: string;
  word: string;
  phonetic: string | null;
  partOfSpeech: string;
  theme: string;
  level: number;
  translationFr: string;
  exampleEn: string;
  exampleFr: string;
  toeicTipFr: string | null;
  inSrs: boolean;
}

const THEMES = [
  { id: "ALL", label: "Tous thèmes" },
  { id: "FINANCE", label: "Finance" },
  { id: "HR", label: "RH" },
  { id: "TRAVEL", label: "Voyages" },
  { id: "MARKETING", label: "Marketing" },
  { id: "LOGISTICS", label: "Logistique" },
  { id: "CONTRACTS", label: "Contrats" },
  { id: "OPERATIONS", label: "Opérations" },
];

export function VocabularyClient() {
  const { state } = useBankAndState();
  const targetProfile = getTargetProfile(state.profile.targetScore);
  const [words, setWords] = useState<VocabItem[]>([]);
  const [theme, setTheme] = useState("ALL");
  const [level, setLevel] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState<string | null>(null);
  const PAGE_SIZE = 24;

  async function loadWords() {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ theme, level });
      if (search.trim()) qs.set("search", search.trim());
      const res = await apiFetch(`/api/vocabulary?${qs.toString()}`);
      const data = await res.json();
      setWords(data.words ?? []);
      setPage(1);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadWords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, level]);

  function speakWord(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  }

  async function addToSrs(wordId: string) {
    setAddingId(wordId);
    try {
      const res = await apiFetch("/api/srs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vocabWordId: wordId }),
      });
      if (res.ok) {
        setWords((prev) =>
          prev.map((w) => (w.id === wordId ? { ...w, inSrs: true } : w))
        );
      }
    } finally {
      setAddingId(null);
    }
  }

  const totalPages = Math.max(1, Math.ceil(words.length / PAGE_SIZE));
  const pagedWords = words.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          <strong className="font-mono text-slate-900 dark:text-white">{words.length}</strong>{" "}
          mots / collocations affichés (vérifiés Claude Opus 5.5)
        </span>
        {totalPages > 1 && (
          <span className="font-mono">
            Page {page} / {totalPages}
          </span>
        )}
      </div>

      {/* Onglets thèmes */}
      <div className="flex flex-wrap gap-2">
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTheme(t.id)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              theme === t.id
                ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filtres niveau + recherche */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadWords()}
            placeholder="Chercher un mot anglais, une traduction ou un exemple..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <select
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value="ALL">Tous niveaux</option>
          <option value="700">Essentiel (700)</option>
          <option value="850">Avancé (850)</option>
          <option value="950">Expert (950)</option>
        </select>

        <button
          type="button"
          onClick={() =>
            setLevel((cur) =>
              cur === String(targetProfile.recommendedVocabLevel)
                ? "ALL"
                : String(targetProfile.recommendedVocabLevel)
            )
          }
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            level === String(targetProfile.recommendedVocabLevel)
              ? "border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          }`}
        >
          <Target className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          <span>
            Prioritaire Objectif {targetProfile.targetScore} (niv. {targetProfile.recommendedVocabLevel})
          </span>
        </button>

        <button
          type="button"
          onClick={loadWords}
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Rechercher
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111827]">
          Chargement du vocabulaire...
        </div>
      ) : words.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111827]">
          Aucun mot trouvé pour ces critères.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {pagedWords.map((w) => (
            <div
              key={w.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827] flex flex-col justify-between space-y-3.5"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                        {w.word}
                      </h3>
                      <button
                        type="button"
                        onClick={() => speakWord(w.word)}
                        title="Écouter la prononciation"
                        className="rounded-lg p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-500/15"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                      <span className="text-xs italic text-slate-400">{w.partOfSpeech}</span>
                    </div>
                    {w.phonetic && (
                      <p className="font-mono text-xs text-slate-400">{w.phonetic}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] font-mono">
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      {w.theme}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 font-bold ${
                        w.level >= 950
                          ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                          : w.level >= 850
                            ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                            : "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
                      }`}
                    >
                      {w.level}
                    </span>
                  </div>
                </div>

                <p className="text-sm font-bold text-blue-700 dark:text-blue-300">
                  {w.translationFr}
                </p>

                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs space-y-1 dark:border-slate-800 dark:bg-slate-900/50">
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    “{w.exampleEn}”
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">{w.exampleFr}</p>
                </div>

                {w.toeicTipFr && (
                  <p className="flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-300">
                    <Lightbulb className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-500" />
                    <span>{w.toeicTipFr}</span>
                  </p>
                )}
              </div>

              <div className="pt-1 flex justify-end">
                {w.inSrs ? (
                  <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <Check className="h-3.5 w-3.5" />
                    Dans le deck SRS
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={addingId === w.id}
                    onClick={() => addToSrs(w.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-700 transition dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{addingId === w.id ? "Ajout..." : "Ajouter au SRS"}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200"
              >
                ← Précédent
              </button>
              <span className="font-mono text-xs text-slate-500">
                Page {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200"
              >
                Suivant →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
