"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import type { SerializedQuestion } from "@/lib/serializers";
import { getCategoryShortLabel } from "@/lib/toeic/categories";
import { QuestionEditorModal } from "@/components/quiz/QuestionEditorModal";
import { apiFetch } from "@/lib/client-store/api";

function buildPageNumbers(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

export function QuestionBankManager() {
  const [questions, setQuestions] = useState<SerializedQuestion[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [verifiedTotal, setVerifiedTotal] = useState(0);
  const [bankTotal, setBankTotal] = useState(0);
  const [trainingTotal, setTrainingTotal] = useState(0);
  const [reservedTotal, setReservedTotal] = useState(0);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const [partFilter, setPartFilter] = useState("ALL");
  const [poolFilter, setPoolFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [difficultyFilter, setDifficultyFilter] = useState("ALL");
  const [verifiedFilter, setVerifiedFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<SerializedQuestion | null>(null);

  async function loadQuestions(targetPage = page, targetSearch = appliedSearch) {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        includeDisabled: "true",
        status: statusFilter,
        difficulty: difficultyFilter,
        pool: poolFilter,
        page: String(targetPage),
        pageSize: String(pageSize),
      });
      if (partFilter !== "ALL") qs.set("part", partFilter);
      if (verifiedFilter !== "ALL") qs.set("verified", verifiedFilter);
      if (targetSearch.trim()) qs.set("search", targetSearch.trim());
      const res = await apiFetch(`/api/questions?${qs.toString()}`);
      const data = await res.json();
      setQuestions(data.questions ?? []);
      setCounts(data.countsByStatus ?? {});
      setVerifiedTotal(data.verifiedTotal ?? 0);
      setBankTotal(data.bankTotal ?? 0);
      setTrainingTotal(data.trainingTotal ?? 0);
      setReservedTotal(data.reservedTotal ?? 0);
      setTotalFiltered(data.totalFiltered ?? 0);
      setTotalPages(data.totalPages ?? 1);
      if (typeof data.page === "number" && data.page !== page) {
        setPage(data.page);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQuestions(page, appliedSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partFilter, poolFilter, statusFilter, difficultyFilter, verifiedFilter, page, pageSize, appliedSearch]);

  function handleFilterChange(setter: (v: string) => void, value: string) {
    setter(value);
    setPage(1);
  }

  function submitSearch() {
    setPage(1);
    setAppliedSearch(search.trim());
  }

  async function toggleStatus(q: SerializedQuestion) {
    const nextStatus = q.status === "DISABLED" ? "ACTIVE" : "DISABLED";
    const res = await apiFetch(`/api/questions/${q.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_status", status: nextStatus }),
    });
    if (res.ok) {
      await loadQuestions(page, appliedSearch);
    }
  }

  const startIdx = totalFiltered === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = Math.min(page * pageSize, totalFiltered);
  const pageNumbers = buildPageNumbers(page, totalPages);

  const paginationBar = (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 text-xs shadow-xs dark:border-slate-800 dark:bg-[#111827]">
      <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-400">
        <span>
          Affichage{" "}
          <strong className="font-mono text-slate-900 dark:text-white">
            {startIdx}–{endIdx}
          </strong>{" "}
          sur{" "}
          <strong className="font-mono text-slate-900 dark:text-white">
            {totalFiltered}
          </strong>{" "}
          questions
        </span>
        <select
          aria-label="Questions par page"
          value={pageSize}
          onChange={(e) => {
            setPageSize(Number(e.target.value));
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value={25}>25 / page</option>
          <option value={50}>50 / page</option>
          <option value={100}>100 / page</option>
        </select>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:border-blue-300 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Précédent</span>
        </button>

        <div className="hidden sm:flex items-center gap-1 px-1">
          {pageNumbers.map((item, idx) =>
            item === "ellipsis" ? (
              <span key={`e-${idx}`} className="px-1.5 text-slate-400">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                disabled={loading}
                onClick={() => setPage(item)}
                className={`min-w-[30px] rounded-lg border px-2 py-1 font-mono font-semibold transition ${
                  item === page
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                }`}
              >
                {item}
              </button>
            )
          )}
        </div>

        <span className="sm:hidden px-2 font-mono font-semibold text-slate-600 dark:text-slate-300">
          {page}/{totalPages}
        </span>

        <button
          type="button"
          disabled={page >= totalPages || loading}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:border-blue-300 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <span>Suivant</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Contrôle qualité & audit de la banque
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Parcours toute la banque paginée. L&apos;entraînement et le mode 950 tirent dans 100 % du stock d&apos;entraînement (les 3 tests blancs réservés restent isolés).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Vérifiées : {loading && bankTotal === 0 ? "…" : `${verifiedTotal}/${bankTotal}`}
          </span>
          <span className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
            Entraînement : {trainingTotal}
          </span>
          <span className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300">
            <Lock className="h-3 w-3" />
            Tests blancs : {reservedTotal}
          </span>
          <span className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
            Signalées : {counts.FLAGGED ?? 0}
          </span>
        </div>
      </div>

      {/* Barre de filtres */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submitSearch()}
            placeholder="Rechercher dans les phrases ou ID..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <select
          value={partFilter}
          onChange={(e) => handleFilterChange(setPartFilter, e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value="ALL">Toutes parties</option>
          <option value="1">Part 1 (Listening)</option>
          <option value="2">Part 2 (Listening)</option>
          <option value="3">Part 3 (Listening)</option>
          <option value="4">Part 4 (Listening)</option>
          <option value="5">Part 5 (Reading)</option>
          <option value="6">Part 6 (Reading)</option>
          <option value="7">Part 7 (Reading)</option>
        </select>

        <select
          value={poolFilter}
          onChange={(e) => handleFilterChange(setPoolFilter, e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value="ALL">Tous pools</option>
          <option value="TRAINING">Entraînement uniquement</option>
          <option value="RESERVED">Tests blancs réservés (#1–#3)</option>
          <option value="MOCK_1">Test blanc #1</option>
          <option value="MOCK_2">Test blanc #2</option>
          <option value="MOCK_3">Test blanc #3</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => handleFilterChange(setStatusFilter, e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value="ALL">Tous statuts</option>
          <option value="ACTIVE">Actives</option>
          <option value="FLAGGED">Signalées</option>
          <option value="DISABLED">Rejetées / Désactivées</option>
        </select>

        <select
          value={difficultyFilter}
          onChange={(e) => handleFilterChange(setDifficultyFilter, e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value="ALL">Tous niveaux</option>
          <option value="600">600</option>
          <option value="750">750</option>
          <option value="900_PLUS">900+</option>
        </select>

        <select
          value={verifiedFilter}
          onChange={(e) => handleFilterChange(setVerifiedFilter, e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          <option value="ALL">Vérification : Toutes</option>
          <option value="true">Vérifiées (2e passe)</option>
          <option value="false">Non vérifiées (à auditer)</option>
        </select>

        <button
          type="button"
          onClick={submitSearch}
          className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Filtrer</span>
        </button>
      </div>

      {/* Pagination haute */}
      {totalFiltered > 0 && paginationBar}

      {/* Liste */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111827]">
          Chargement de la banque...
        </div>
      ) : questions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111827]">
          Aucune question ne correspond à ces critères.
        </div>
      ) : (
        <div className="space-y-3">
          {questions.map((q) => (
            <div
              key={q.id}
              className={`rounded-2xl border p-4 sm:p-5 shadow-xs transition ${
                q.status === "DISABLED"
                  ? "border-slate-200 bg-slate-50/70 opacity-65 dark:border-slate-800 dark:bg-slate-950/50"
                  : q.status === "FLAGGED"
                    ? "border-amber-300 bg-amber-50/40 dark:border-amber-500/40 dark:bg-amber-950/15"
                    : "border-slate-200/90 bg-white dark:border-slate-800 dark:bg-[#111827]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      P{q.part}
                    </span>
                    <span className="font-mono font-semibold text-slate-500">
                      {q.externalId ?? q.id.slice(0, 8)}
                    </span>
                    {q.reservedMockSlot !== null ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300">
                        <Lock className="h-3 w-3" />
                        Test blanc #{q.reservedMockSlot}
                      </span>
                    ) : (
                      <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                        Entraînement
                      </span>
                    )}
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      {getCategoryShortLabel(q.category)}
                    </span>
                    <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
                      Niv. {q.difficulty}
                    </span>
                    {q.observedDifficulty !== null ? (
                      <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                        Réel : {q.observedDifficulty} ({Math.round((q.observedAccuracy ?? 0) * 100)}% · {q.attemptCount}x)
                      </span>
                    ) : q.attemptCount > 0 ? (
                      <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                        {q.attemptCount}/10 essais avant recalibrage
                      </span>
                    ) : null}
                    {q.verifiedByModel && (
                      <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                        {q.verifiedByModel}
                      </span>
                    )}
                    {q.status === "FLAGGED" && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 font-semibold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300">
                        <AlertTriangle className="h-3 w-3" />
                        Signalée ({q.reportedCount})
                      </span>
                    )}
                  </div>

                  <p className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100">
                    {q.prompt}
                  </p>

                  <div className="flex flex-wrap gap-3 text-xs text-slate-500 dark:text-slate-400">
                    {q.options.map((o) => (
                      <span
                        key={o.key}
                        className={
                          o.key === q.correctOption
                            ? "font-bold text-emerald-700 dark:text-emerald-400"
                            : ""
                        }
                      >
                        {o.key}) {o.text}
                      </span>
                    ))}
                  </div>

                  {q.lastReportReason && (
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-300 mt-1">
                      Dernier signalement : {q.lastReportReason}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditing(q)}
                    className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Éditer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleStatus(q)}
                    className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-rose-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {q.status === "DISABLED" ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Réactiver</span>
                      </>
                    ) : (
                      <>
                        <Ban className="h-3.5 w-3.5 text-rose-600" />
                        <span>Désactiver</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination basse */}
      {totalFiltered > 0 && paginationBar}

      {editing && (
        <QuestionEditorModal
          question={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            void loadQuestions(page, appliedSearch);
          }}
        />
      )}
    </div>
  );
}
