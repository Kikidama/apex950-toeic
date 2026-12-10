import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";

export function ComingSoonCard({
  title,
  step,
  description,
  ctaHref = "/practice/5",
  ctaLabel = "S'entraîner en Part 5",
}: {
  title: string;
  step: string;
  description: string;
  ctaHref?: string;
  ctaLabel?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200/90 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-4">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30">
        <Clock className="h-6 w-6" />
      </div>
      <div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          Prévu à l&apos;{step}
        </span>
        <h2 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">{title}</h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {description}
        </p>
      </div>
      <div className="pt-2">
        <Link
          href={ctaHref}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
        >
          <span>{ctaLabel}</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
