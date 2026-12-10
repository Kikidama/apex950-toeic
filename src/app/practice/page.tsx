"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowRight,
  BookOpenText,
  FileSpreadsheet,
  Headphones,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  PenLine,
} from "lucide-react";
import { useBankAndState } from "@/lib/client-store/useBankAndState";

const PARTS_BLUEPRINT = [
  {
    part: 5,
    section: "READING",
    name: "Phrases à compléter",
    examCount: 30,
    description:
      "5 types réels : familles de mots, formes verbales, pronoms, préposition vs conjonction, collocations.",
    icon: PenLine,
  },
  {
    part: 6,
    section: "READING",
    name: "Textes à compléter",
    examCount: 16,
    description:
      "Écran scindé : document professionnel à gauche, questions grammaticales et insertion de phrase à droite.",
    icon: BookOpenText,
  },
  {
    part: 7,
    section: "READING",
    name: "Compréhension écrite",
    examCount: 54,
    description:
      "Documents simples, doubles et triples : inférence, NOT true, synonymes en contexte, recoupements.",
    icon: FileSpreadsheet,
  },
  {
    part: 1,
    section: "LISTENING",
    name: "Photographies",
    examCount: 6,
    description:
      "Visuels simples + 4 propositions audio uniquement (A–D), pièges passif/état et faux amis sonores.",
    icon: ImageIcon,
  },
  {
    part: 2,
    section: "LISTENING",
    name: "Question-Réponse",
    examCount: 25,
    description:
      "3 propositions audio uniquement, pièges sonores, homophones et réponses indirectes.",
    icon: Headphones,
  },
  {
    part: 3,
    section: "LISTENING",
    name: "Conversations",
    examCount: 39,
    description:
      "Dialogues multi-accents (US/UK/AU/CA) + graphique en haut, 3 questions en dessous.",
    icon: MessageSquare,
  },
  {
    part: 4,
    section: "LISTENING",
    name: "Monologues",
    examCount: 30,
    description:
      "Annonces, messages vocaux et exposés professionnels avec pistes audio Edge Neural pré-générées.",
    icon: Mic,
  },
];

export default function PracticeCatalogPage() {
  const { bank, state } = useBankAndState();

  const { countByPart, totalTraining, reservedTotal, statsByPart } = useMemo(() => {
    const counts = new Map<number, number>();
    let totalTr = 0;
    let resTot = 0;

    if (bank) {
      for (const q of bank.questions) {
        const st = state.questionState[q.id]?.status ?? q.status;
        if (st !== "ACTIVE") continue;
        if (q.reservedMockSlot === null) {
          counts.set(q.part, (counts.get(q.part) ?? 0) + 1);
          totalTr++;
        } else {
          resTot++;
        }
      }
    }

    const stPart = new Map<number, { total: number; correct: number }>();
    for (const a of state.attempts) {
      const p = bank?.questionById.get(a.questionId)?.part;
      if (!p) continue;
      const prev = stPart.get(p) ?? { total: 0, correct: 0 };
      stPart.set(p, {
        total: prev.total + 1,
        correct: prev.correct + (a.isCorrect ? 1 : 0),
      });
    }

    return {
      countByPart: counts,
      totalTraining: totalTr || 617,
      reservedTotal: resTot || 600,
      statsByPart: stPart,
    };
  }, [bank, state]);

  const renderSection = (section: "READING" | "LISTENING", title: string, subtitle: string) => {
    const items = PARTS_BLUEPRINT.filter((p) => p.section === section);
    return (
      <section className="space-y-3.5">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>

        <div
          className={`grid gap-4 ${
            section === "READING"
              ? "grid-cols-1 md:grid-cols-3"
              : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
          }`}
        >
          {items.map((item) => {
            const Icon = item.icon;
            const bankCount = countByPart.get(item.part) ?? 0;
            const st = statsByPart.get(item.part);
            const accuracy =
              st && st.total > 0 ? Math.round((st.correct / st.total) * 100) : null;

            return (
              <div
                key={item.part}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs flex flex-col justify-between space-y-4 dark:bg-[#111827] dark:border-slate-800"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/30">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold border bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                      Actif
                    </span>
                  </div>

                  <div>
                    <div className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">
                      Part {item.part} · {item.examCount} q. à l&apos;examen
                    </div>
                    <h3 className="mt-0.5 font-bold text-slate-900 dark:text-white">
                      {item.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        Entraînement :{" "}
                        <strong className="font-mono text-slate-700 dark:text-slate-200">
                          {bankCount || "…"}
                        </strong>
                      </span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                        {accuracy !== null ? `${accuracy} %` : "—"}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all"
                        style={{ width: `${accuracy ?? 0}%` }}
                      />
                    </div>
                  </div>

                  <Link
                    href={`/practice/${item.part}`}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition"
                  >
                    <span>S&apos;entraîner</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-5 py-3.5 text-xs shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
            Questions d&apos;entraînement disponibles :{" "}
            <strong className="font-mono">{totalTraining}</strong>
          </span>
          <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
            Stock tests blancs réservés (isolé) :{" "}
            <strong className="font-mono">{reservedTotal}</strong> (3 × 200 q.)
          </span>
        </div>
        <span className="text-slate-500 dark:text-slate-400">
          Tes séries d&apos;entraînement ne consomment jamais tes 3 tests blancs réservés.
        </span>
      </div>

      {renderSection(
        "READING",
        "Reading — 75 min · 100 questions",
        "Entraînement avec correction immédiate en français ou mode simulation chronométré."
      )}
      {renderSection(
        "LISTENING",
        "Listening — 45 min · 100 questions",
        "Pistes audio Edge Neural TTS multi-accents (US, UK, AUS, CAN) pré-générées ; options audio uniquement en mode examen pour Parts 1–2."
      )}
    </div>
  );
}
