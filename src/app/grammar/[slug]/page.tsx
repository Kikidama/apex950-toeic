import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Flame, Target } from "lucide-react";
import grammarStatic from "@/data/grammar-static.json";
import { getCategoryLabel } from "@/lib/toeic/categories";
import { AddGrammarToSrsButton } from "@/components/grammar/AddGrammarToSrsButton";
import { GrammarCategoryBadge } from "@/components/grammar/GrammarCategoryBadge";

const SLUG_ALIASES: Record<string, string> = {
  connectors: "prepositions-vs-conjunctions",
  "verb-tenses": "verb-forms",
  "subject-verb-agreement": "verb-forms",
  "gerund-infinitive": "verb-forms",
  participles: "verb-forms",
};

export function generateStaticParams() {
  const slugs = new Set<string>([
    ...grammarStatic.map((s) => s.slug),
    ...Object.keys(SLUG_ALIASES),
  ]);
  return Array.from(slugs).map((slug) => ({ slug }));
}

export default async function GrammarSheetDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const resolvedSlug = SLUG_ALIASES[slug] ?? slug;
  const sheet = grammarStatic.find((s) => s.slug === resolvedSlug);
  if (!sheet) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/grammar"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Toutes les fiches</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <AddGrammarToSrsButton slug={sheet.slug} />
          <Link
            href={`/practice/5?category=${encodeURIComponent(sheet.category)}&limit=10`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition"
          >
            <Target className="h-3.5 w-3.5" />
            <span>S&apos;entraîner sur cette catégorie</span>
          </Link>
        </div>
      </div>

      <article className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
              {sheet.partFocus}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {getCategoryLabel(sheet.category)}
            </span>
            <GrammarCategoryBadge category={sheet.category} />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {sheet.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {sheet.summaryFr}
          </p>
        </div>

        <div className="space-y-4">
          {sheet.rules.map((r) => (
            <div
              key={r.heading}
              className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900/50"
            >
              <h2 className="font-bold text-slate-900 dark:text-white">{r.heading}</h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {r.rule}
              </p>
              <div className="space-y-2">
                {r.examples.map((ex, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-slate-200 bg-white p-3 text-xs sm:text-sm dark:border-slate-800 dark:bg-[#111827]"
                  >
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {ex.en}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">{ex.fr}</p>
                    <span className="mt-1.5 inline-block rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                      Repère : {ex.highlight}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 space-y-2.5 dark:border-amber-500/30 dark:bg-amber-950/20">
          <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-300 text-sm">
            <Flame className="h-4 w-4 text-amber-500" />
            <span>Pièges classiques Objectif 900 / 950</span>
          </div>
          <ul className="list-disc pl-5 space-y-1.5 text-sm text-amber-950/90 dark:text-amber-200/90">
            {sheet.traps950.map((trap, i) => (
              <li key={i}>{trap}</li>
            ))}
          </ul>
        </div>
      </article>
    </div>
  );
}
