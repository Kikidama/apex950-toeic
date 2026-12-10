"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Download,
  FileText,
  Languages,
  LayoutDashboard,
  Menu,
  Moon,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Target,
  Upload,
  X,
} from "lucide-react";
import { useBankAndState } from "@/lib/client-store/useBankAndState";
import {
  exportProgressBlob,
  importProgressJson,
  resetLocalProgress,
} from "@/lib/client-store/storage";
import { getTargetProfile } from "@/lib/toeic/target-profile";
import { TargetGoalModal } from "@/components/TargetGoalModal";

export interface ShellStats {
  totalQuestions: number;
  verifiedQuestions: number;
  flaggedQuestions: number;
  disabledQuestions: number;
  srsDueCount: number;
  targetScore: number;
  latestEstimate: {
    mode: string;
    central: number;
    min: number;
    max: number;
    isPartial: boolean;
  } | null;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/";
  const { bank, state } = useBankAndState();

  const [darkMode, setDarkMode] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const needsGoalOnboarding = hydrated && !state.profile.goalConfigured;

  const targetProfile = useMemo(
    () => getTargetProfile(state.profile.targetScore),
    [state.profile.targetScore]
  );

  const stats: ShellStats = useMemo(() => {
    const totalQuestions = bank?.questions.length ?? 1217;
    let verifiedQuestions = 0;
    let flaggedQuestions = 0;
    let disabledQuestions = 0;

    if (bank) {
      for (const q of bank.questions) {
        const st = state.questionState[q.id]?.status ?? q.status;
        if (st === "DISABLED") disabledQuestions++;
        else if (q.isVerified) verifiedQuestions++;
        if (st === "FLAGGED") flaggedQuestions++;
      }
    } else {
      verifiedQuestions = 1217;
    }

    const nowMs = Date.now();
    const srsDueCount = state.flashcards.filter(
      (c) => Date.parse(c.nextReviewAt) <= nowMs
    ).length;

    const latestScored = [...state.sessions]
      .filter(
        (s) =>
          (s.mode === "DIAGNOSTIC" || s.mode === "FULL_MOCK") &&
          s.completedAt !== null &&
          s.totalScoreMin !== null &&
          s.totalScoreMax !== null
      )
      .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))[0];

    return {
      totalQuestions,
      verifiedQuestions,
      flaggedQuestions,
      disabledQuestions,
      srsDueCount,
      targetScore: targetProfile.targetScore,
      latestEstimate: latestScored
        ? {
            mode: latestScored.mode,
            central: latestScored.totalScore ?? 0,
            min: latestScored.totalScoreMin ?? 0,
            max: latestScored.totalScoreMax ?? 0,
            isPartial: latestScored.isPartialEstimate,
          }
        : null,
    };
  }, [bank, state, targetProfile.targetScore]);

  const sidebarItems = useMemo(
    () => [
      { href: "/", label: "Tableau de bord", icon: LayoutDashboard },
      { href: "/practice", label: "Entraînement", icon: BookOpen },
      { href: "/exam", label: "Examens blancs", icon: ClipboardCheck },
      {
        href: "/mode-950",
        label: `Objectif ${targetProfile.targetScore}`,
        icon: Target,
        badge: targetProfile.sidebarBadge,
      },
      { href: "/srs", label: "Révisions", icon: RefreshCw, showDue: true },
      { href: "/vocabulary", label: "Vocabulaire", icon: Languages },
      { href: "/grammar", label: "Grammaire", icon: FileText },
      { href: "/stats", label: "Statistiques", icon: BarChart3 },
    ],
    [targetProfile]
  );

  const routeTitles = useMemo(
    () => [
      { match: "/practice", title: "Entraînement", subtitle: "Catalogue des 7 parties officielles du TOEIC" },
      { match: "/exam", title: "Examens blancs", subtitle: "Simulations chronométrées en conditions réelles" },
      {
        match: "/mode-950",
        title: `Objectif ${targetProfile.targetScore}`,
        subtitle: `Parcours adaptatif · palier ${targetProfile.tierRangeLabel} (seuil ≥ 10 tentatives & ≥ ${targetProfile.adaptiveThresholdPct} %)`,
      },
      { match: "/srs", title: "Révisions (SRS)", subtitle: "Mémoire espacée SM-2 sur tes erreurs et ton vocabulaire" },
      {
        match: "/vocabulary",
        title: "Vocabulaire TOEIC",
        subtitle: `Lexique business par thème · prioritaire niv. ${targetProfile.recommendedVocabLevel} pour ton objectif ${targetProfile.targetScore}`,
      },
      { match: "/grammar", title: "Fiches de grammaire", subtitle: "Règles courtes reliées à tes erreurs fréquentes" },
      {
        match: "/stats",
        title: "Statistiques",
        subtitle: `Évolution vers ${targetProfile.targetScore}/990, précision par catégorie et rythme`,
      },
      { match: "/questions", title: "Banque & Qualité", subtitle: "Audit, filtrage paginé et difficulté réelle locale" },
      { match: "/", title: "Tableau de bord", subtitle: `Prépa TOEIC gratuite · Objectif ${targetProfile.targetScore}/990 (${targetProfile.cefr})` },
    ],
    [targetProfile]
  );

  const isExerciseScreen =
    /^\/practice\/\d+/.test(normalizedPath) || /^\/exam\/.+/.test(normalizedPath);

  useEffect(() => {
    setDarkMode(document.documentElement.classList.contains("dark"));
    setHydrated(true);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [normalizedPath]);

  function flashNotice(msg: string) {
    setSyncNotice(msg);
    setTimeout(() => setSyncNotice(null), 4000);
  }

  function toggleTheme() {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      window.localStorage.setItem("apex950-theme", next ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }

  function handleExportProgress() {
    const { filename, content } = exportProgressBlob();
    const blob = new Blob([content], { type: "application/json" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    flashNotice(`Progression exportée (${filename})`);
  }

  function handleImportClick() {
    fileInputRef.current?.click();
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const summary = importProgressJson(text);
      flashNotice(
        `Progression restaurée : ${summary.attemptsCount} tentatives, ${summary.flashcardsCount} cartes SRS.`
      );
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : "Fichier JSON invalide.");
    }
  }

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f7fb] dark:bg-[#0b1120] text-sm text-slate-500">
        Chargement d&apos;Apex TOEIC...
      </div>
    );
  }

  if (needsGoalOnboarding) {
    return (
      <div className="min-h-screen bg-[#f5f7fb] dark:bg-[#0b1120] text-slate-900 dark:text-slate-100">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleFileSelected}
        />
        <TargetGoalModal
          currentScore={stats.targetScore}
          mandatory
          onImportClick={handleImportClick}
          onSaved={(nextScore) => {
            const tp = getTargetProfile(nextScore);
            flashNotice(
              `Bienvenue ! Objectif défini : ${tp.targetScore}/990 (${tp.cefr}) · palier ${tp.tierRangeLabel}, seuil ${tp.adaptiveThresholdPct} %, cadence Part 5 ≤ ${tp.part5TargetSec} s.`
            );
          }}
        />
      </div>
    );
  }

  if (isExerciseScreen) {
    return (
      <div className="min-h-screen bg-[#f5f7fb] dark:bg-[#0b1120] text-slate-900 dark:text-slate-100">
        {children}
      </div>
    );
  }

  const routeMeta =
    routeTitles.find((r) =>
      r.match === "/" ? normalizedPath === "/" : normalizedPath.startsWith(r.match)
    ) ?? routeTitles[routeTitles.length - 1];

  const isNavActive = (href: string) =>
    href === "/"
      ? normalizedPath === "/"
      : normalizedPath === href || normalizedPath.startsWith(`${href}/`);

  const QualityPanel = (
    <Link
      href="/questions"
      className={`block rounded-2xl border p-3.5 text-xs transition ${
        normalizedPath.startsWith("/questions")
          ? "border-blue-300 bg-blue-50/70 dark:border-blue-500/40 dark:bg-blue-500/10"
          : "border-slate-200 bg-slate-50/80 hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-blue-500/40"
      }`}
    >
      <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-100">
        <span className="flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          Banque & Qualité
        </span>
        <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
          {stats.verifiedQuestions}/{stats.totalQuestions}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5 text-[11px]">
        <div className="rounded-lg bg-white px-2 py-1 text-center border border-slate-200/80 dark:bg-slate-950/60 dark:border-slate-800">
          <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
            {stats.verifiedQuestions}
          </div>
          <div className="text-[10px] text-slate-500">Vérifiées</div>
        </div>
        <div className="rounded-lg bg-white px-2 py-1 text-center border border-slate-200/80 dark:bg-slate-950/60 dark:border-slate-800">
          <div className="font-mono font-bold text-amber-600 dark:text-amber-400">
            {stats.flaggedQuestions}
          </div>
          <div className="text-[10px] text-slate-500">Signalées</div>
        </div>
        <div className="rounded-lg bg-white px-2 py-1 text-center border border-slate-200/80 dark:bg-slate-950/60 dark:border-slate-800">
          <div className="font-mono font-bold text-slate-500 dark:text-slate-400">
            {stats.disabledQuestions}
          </div>
          <div className="text-[10px] text-slate-500">Masquées</div>
        </div>
      </div>
    </Link>
  );

  return (
    <div className="min-h-screen flex bg-[#f5f7fb] dark:bg-[#0b1120] text-slate-900 dark:text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleFileSelected}
      />

      {/* Barre latérale gauche fixe (Desktop) */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 z-30 border-r border-slate-200/90 bg-white dark:border-slate-800 dark:bg-[#0f172a]">
        <div className="flex flex-col flex-1 justify-between p-4 overflow-y-auto">
          <div className="space-y-6">
            <Link href="/" className="flex items-center gap-3 px-2 pt-1 group">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white font-extrabold text-lg shadow-sm shadow-blue-600/25">
                A
              </div>
              <div className="leading-tight">
                <div className="font-extrabold text-base tracking-tight text-slate-900 dark:text-white">
                  Apex TOEIC
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Cible {targetProfile.targetScore} · 100 % gratuit
                </div>
              </div>
            </Link>

            <nav className="space-y-1">
              {sidebarItems.map(({ href, label, icon: Icon, badge, showDue }) => {
                const active = isNavActive(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                      active
                        ? "bg-blue-50 text-blue-700 border border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30"
                        : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{label}</span>
                    </span>
                    {badge && (
                      <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                        {badge}
                      </span>
                    )}
                    {showDue && stats.srsDueCount > 0 && (
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-mono font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                        {stats.srsDueCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
            {QualityPanel}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleExportProgress}
                title="Exporter ma progression dans un fichier JSON"
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 transition dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exporter</span>
              </button>
              <button
                type="button"
                onClick={handleImportClick}
                title="Importer une progression JSON sauvegardée"
                className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 transition dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Importer</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setResetModalOpen(true)}
              title="Effacer toute ma progression locale et repartir à zéro"
              className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-rose-200/80 bg-rose-50/50 px-2.5 py-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-100/80 transition dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Réinitialiser (repartir à 0)</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Menu burger tiroir mobile */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col justify-between bg-white dark:bg-[#0f172a] p-4 shadow-2xl overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white font-extrabold">
                    A
                  </div>
                  <span className="font-extrabold text-base">Apex TOEIC</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Fermer le menu"
                  className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setGoalModalOpen(true);
                }}
                className="w-full flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
              >
                <span className="flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5" />
                  Objectif : <strong className="font-mono">{stats.targetScore}/990</strong>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px]">
                  <Pencil className="h-3 w-3" />
                  Modifier
                </span>
              </button>

              <nav className="space-y-1">
                {sidebarItems.map(({ href, label, icon: Icon, badge, showDue }) => {
                  const active = isNavActive(href);
                  return (
                    <Link
                      key={href}
                      href={href}
                      className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold ${
                        active
                          ? "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4" />
                        <span>{label}</span>
                      </span>
                      {badge && (
                        <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                          {badge}
                        </span>
                      )}
                      {showDue && stats.srsDueCount > 0 && (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-mono font-bold text-blue-700">
                          {stats.srsDueCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              {QualityPanel}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExportProgress}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Exporter</span>
                </button>
                <button
                  type="button"
                  onClick={handleImportClick}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Importer</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setResetModalOpen(true);
                }}
                className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Réinitialiser (repartir à 0)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Colonne principale */}
      <div className="flex-1 flex flex-col min-w-0 md:pl-64 pb-20 md:pb-0">
        <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0f172a]/95">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Ouvrir le menu"
                className="md:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="truncate">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  {routeMeta.title}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block truncate">
                  {routeMeta.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Capsule mobile rapide pour changer d'objectif */}
              <button
                type="button"
                onClick={() => setGoalModalOpen(true)}
                aria-label="Modifier mon objectif TOEIC"
                className="sm:hidden inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1.5 font-mono text-xs font-extrabold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
              >
                <Target className="h-3.5 w-3.5" />
                <span>{stats.targetScore}</span>
                <Pencil className="h-3 w-3 opacity-75" />
              </button>

              {/* Capsule score estimé + objectif cliquable (Desktop / Tablette) */}
              <div className="hidden sm:flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Score estimé
                  </div>
                  {stats.latestEstimate ? (
                    <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                      {stats.latestEstimate.min}–{stats.latestEstimate.max}{" "}
                      <span className="font-normal text-slate-500">/ 990</span>
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      — · Fais ton diagnostic
                    </div>
                  )}
                </div>
                <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" />
                <button
                  type="button"
                  onClick={() => setGoalModalOpen(true)}
                  title="Modifier ton objectif TOEIC (adapte paliers, seuils, cadence et graphiques)"
                  className="group text-left rounded-lg px-1.5 py-0.5 -mx-1.5 -my-0.5 hover:bg-blue-50 dark:hover:bg-blue-500/15 transition"
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 group-hover:text-blue-600 dark:text-slate-400 dark:group-hover:text-blue-300 flex items-center gap-1">
                    <span>Objectif</span>
                    <Pencil className="h-2.5 w-2.5" />
                  </div>
                  <div className="font-mono text-xs font-extrabold text-blue-600 dark:text-blue-400">
                    {stats.targetScore}
                  </div>
                </button>
              </div>

              <button
                type="button"
                onClick={handleExportProgress}
                title="Exporter ta progression (JSON) pour sauvegarder ou changer d'appareil"
                className="hidden lg:flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 transition dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Sauvegarder JSON</span>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Basculer thème clair / sombre"
                title={darkMode ? "Passer en thème clair" : "Passer en mode sombre"}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700 transition dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        {syncNotice && (
          <div className="mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
              {syncNotice}
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>

        <footer className="hidden md:block border-t border-slate-200/80 dark:border-slate-800/80 py-4 text-xs text-slate-500">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-6">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Apex TOEIC · 100 % gratuit · Progression enregistrée localement dans ton navigateur
            </span>
            <span>
              Scores /990 = estimations conservatrices (diagnostic & tests blancs uniquement ; ETS ne publie pas de table officielle)
            </span>
          </div>
        </footer>
      </div>

      {/* Onboarding obligatoire (tant que l'objectif n'a pas été défini) OU modale d'édition */}
      {(needsGoalOnboarding || goalModalOpen) && (
        <TargetGoalModal
          currentScore={stats.targetScore}
          mandatory={needsGoalOnboarding}
          onClose={needsGoalOnboarding ? undefined : () => setGoalModalOpen(false)}
          onImportClick={needsGoalOnboarding ? handleImportClick : undefined}
          onSaved={(nextScore) => {
            const tp = getTargetProfile(nextScore);
            flashNotice(
              `Objectif défini : ${tp.targetScore}/990 (${tp.cefr}) · palier ${tp.tierRangeLabel}, seuil ${tp.adaptiveThresholdPct} %, cadence Part 5 ≤ ${tp.part5TargetSec} s.`
            );
          }}
        />
      )}

      {/* Modale de confirmation Reset complet */}
      {resetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#0f172a] space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="reset-modal-title"
                  className="text-base font-extrabold text-slate-900 dark:text-white"
                >
                  Tout réinitialiser (repartir à 0) ?
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Cette action efface <strong>toutes tes données locales</strong> dans ce navigateur : tentatives, sessions, statistiques, cartes SRS, masquages et objectif choisi. Tes <strong>3 tests blancs réservés</strong> redeviennent disponibles (0/3 passés) et tu pourras choisir un nouvel objectif.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-600 dark:text-slate-400">
                Tu veux garder une copie avant ?
              </span>
              <button
                type="button"
                onClick={handleExportProgress}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3 w-3" />
                <span>Exporter JSON</span>
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetModalOpen(false);
                  resetLocalProgress();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Confirmer le reset</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Barre de navigation fixe en bas sur mobile */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0f172a]/95">
        <div className="grid grid-cols-5 h-16">
          {[
            { href: "/", label: "Accueil", icon: LayoutDashboard },
            { href: "/practice", label: "Pratique", icon: BookOpen },
            { href: "/practice/5", label: "Part 5", icon: Target },
            { href: "/questions", label: "Banque", icon: SlidersHorizontal },
          ].map(({ href, label, icon: Icon }) => {
            const active = isNavActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
                  active
                    ? "text-blue-600 dark:text-blue-400"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400"
          >
            <Menu className="h-5 w-5" />
            <span>Menu</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
