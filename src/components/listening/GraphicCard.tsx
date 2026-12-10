import { Table2 } from "lucide-react";
import type { ListeningVisual } from "@/lib/schemas";

export function GraphicCard({ visual }: { visual: ListeningVisual }) {
  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden dark:border-slate-800 dark:bg-[#111827]">
      <div className="border-b border-slate-200/80 bg-slate-50/90 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            <Table2 className="h-3.5 w-3.5" />
            <span>Support visuel · {visual.visualType.replace("_", " ")}</span>
          </span>
        </div>
        <h3 className="mt-1 text-base font-extrabold text-slate-900 dark:text-white">
          {visual.title}
        </h3>
        {visual.subtitle && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {visual.subtitle}
          </p>
        )}
      </div>

      <div className="overflow-x-auto p-4">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="bg-slate-100/90 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {visual.headers.map((h, i) => (
                <th
                  key={i}
                  className="border-b border-slate-200 px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider dark:border-slate-700"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {visual.rows.map((row, ri) => (
              <tr
                key={ri}
                className={
                  ri % 2 === 1
                    ? "bg-slate-50/60 dark:bg-slate-900/40"
                    : "bg-white dark:bg-[#111827]"
                }
              >
                {row.map((cell, ci) => {
                  const isNumeric = /^[$€£¥]?\s?[\d,.]+%?$/.test(cell.trim());
                  return (
                    <td
                      key={ci}
                      className={`px-3.5 py-2.5 text-slate-700 dark:text-slate-300 ${
                        ci === 0 ? "font-semibold text-slate-900 dark:text-white" : ""
                      } ${isNumeric ? "text-right font-semibold tabular-nums" : ""}`}
                    >
                      {cell}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        {visual.footnote && (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 italic">
            * {visual.footnote}
          </p>
        )}
      </div>
    </div>
  );
}
