"use client";
import { apiFetch } from "@/lib/client-store/api";

import { useState } from "react";
import { Save, X } from "lucide-react";
import type { SerializedQuestion } from "@/lib/serializers";
import type { DifficultyLevel, OptionKey, QuestionStatus } from "@/lib/schemas";
import { PART5_CANONICAL_CATEGORIES } from "@/lib/toeic/categories";

interface QuestionEditorModalProps {
  question: SerializedQuestion;
  onClose: () => void;
  onSaved: (updated: SerializedQuestion) => void;
}

const DIFFICULTIES: DifficultyLevel[] = [600, 750, 900, 950];
const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

export function QuestionEditorModal({
  question,
  onClose,
  onSaved,
}: QuestionEditorModalProps) {
  const [prompt, setPrompt] = useState(question.prompt);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(question.difficulty);
  const [category, setCategory] = useState(question.category);
  const [status, setStatus] = useState<QuestionStatus>(question.status);
  const [correctOption, setCorrectOption] = useState<OptionKey>(question.correctOption);
  const [explanationFr, setExplanationFr] = useState(question.explanationFr);
  const [optionTexts, setOptionTexts] = useState<Record<OptionKey, string>>({
    A: question.options.find((o) => o.key === "A")?.text ?? "",
    B: question.options.find((o) => o.key === "B")?.text ?? "",
    C: question.options.find((o) => o.key === "C")?.text ?? "",
    D: question.options.find((o) => o.key === "D")?.text ?? "",
  });
  const [distractors, setDistractors] = useState<Record<OptionKey, string>>({
    A: question.distractorExplanations.A ?? "",
    B: question.distractorExplanations.B ?? "",
    C: question.distractorExplanations.C ?? "",
    D: question.distractorExplanations.D ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/questions/${question.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit",
          prompt,
          difficulty,
          category,
          status,
          correctOption,
          explanationFr,
          options: OPTION_KEYS.map((key) => ({ key, text: optionTexts[key] })),
          distractorExplanations: distractors,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Échec de la mise à jour.");
      }
      onSaved(data.question);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="my-8 w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#111827]">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100">
              Modifier la question{" "}
              <span className="font-mono text-xs text-slate-400">
                {question.externalId ?? question.id.slice(0, 8)}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enregistrement immédiat dans ta base SQLite locale.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">
              Phrase (garder _____ pour le trou)
            </label>
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                Difficulté initiale
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(Number(e.target.value) as DifficultyLevel)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                Catégorie Part 5
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {PART5_CANONICAL_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortLabelFr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">
                Statut
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as QuestionStatus)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="FLAGGED">FLAGGED (à vérifier)</option>
                <option value="DISABLED">DISABLED (rejetée)</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
              Options & explications des pièges
            </label>
            <div className="grid gap-2.5">
              {OPTION_KEYS.map((key) => (
                <div
                  key={key}
                  className={`rounded-xl border p-3 ${
                    correctOption === key
                      ? "border-emerald-300 bg-emerald-50/50 dark:border-emerald-500/40 dark:bg-emerald-500/10"
                      : "border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/60"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <input
                      type="radio"
                      name="correctOption"
                      checked={correctOption === key}
                      onChange={() => setCorrectOption(key)}
                      className="accent-emerald-600"
                    />
                    <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300 w-4">
                      {key}
                    </span>
                    <input
                      type="text"
                      value={optionTexts[key]}
                      onChange={(e) =>
                        setOptionTexts((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      required
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <input
                    type="text"
                    value={distractors[key]}
                    onChange={(e) =>
                      setDistractors((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                    placeholder={`Explication FR pour l'option ${key}...`}
                    required
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300"
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500 dark:text-slate-400">
              Explication détaillée (FR)
            </label>
            <textarea
              rows={3}
              value={explanationFr}
              onChange={(e) => setExplanationFr(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {error && <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? "Enregistrement..." : "Enregistrer"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
