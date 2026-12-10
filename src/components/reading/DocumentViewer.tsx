"use client";

import { useState } from "react";
import {
  Calendar,
  FileSpreadsheet,
  FileText,
  Globe,
  Layers,
  Mail,
  MessageSquare,
  Newspaper,
  Receipt,
} from "lucide-react";
import type { ReadingDocument } from "@/lib/schemas";

interface DocumentViewerProps {
  part: 6 | 7;
  documents: ReadingDocument[];
  activeBlankOrder?: number;
  filledBlanks?: Record<number, { text: string; isCorrected?: boolean }>;
  onSelectBlank?: (order: number) => void;
}

function docIcon(docType: ReadingDocument["docType"]) {
  switch (docType) {
    case "EMAIL":
    case "LETTER":
      return Mail;
    case "CHAT":
      return MessageSquare;
    case "INVOICE":
      return Receipt;
    case "ARTICLE":
      return Newspaper;
    case "SCHEDULE":
      return Calendar;
    case "WEB_PAGE":
      return Globe;
    case "FORM":
      return FileSpreadsheet;
    default:
      return FileText;
  }
}

function parseTableBlock(lines: string[]): { headers: string[]; rows: string[][] } | null {
  const clean = lines
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^[-=|+_\s]{3,}$/.test(l));
  if (clean.length < 2) return null;

  // Format 1 : colonnes séparées par "|" (table Markdown / texte)
  const pipeLines = clean.filter((l) => l.includes("|"));
  if (pipeLines.length >= 2 && pipeLines.length >= clean.length - 1) {
    const splitPipe = (line: string) =>
      line
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((c) => c.trim());
    const parsed = pipeLines.map(splitPipe);
    const colCount = parsed[0].length;
    if (colCount >= 2 && parsed.every((r) => r.length >= 2)) {
      return { headers: parsed[0], rows: parsed.slice(1) };
    }
  }

  // Format 2 : colonnes séparées par tabulations ou 2+ espaces
  const multiSpace = clean.filter((l) => /\t|\s{2,}/.test(l));
  if (multiSpace.length >= 2 && multiSpace.length === clean.length) {
    const parsed = multiSpace.map((l) => l.split(/\t|\s{2,}/).map((c) => c.trim()));
    if (parsed[0].length >= 2 && parsed.every((r) => r.length === parsed[0].length)) {
      return { headers: parsed[0], rows: parsed.slice(1) };
    }
  }

  return null;
}

function parseKeyValueLines(lines: string[]): Array<[string, string]> | null {
  const clean = lines.map((l) => l.trim()).filter(Boolean);
  if (clean.length < 2) return null;
  const pairs: Array<[string, string]> = [];
  for (const line of clean) {
    const m = line.match(/^([^:]{2,35}):\s+(.+)$/);
    if (!m) return null;
    pairs.push([m[1].trim(), m[2].trim()]);
  }
  return pairs;
}

export function DocumentViewer({
  part,
  documents,
  activeBlankOrder,
  filledBlanks = {},
  onSelectBlank,
}: DocumentViewerProps) {
  const [activeDocIdx, setActiveDocIdx] = useState(0);
  const [stackAll, setStackAll] = useState(false);

  const safeIdx = Math.min(activeDocIdx, Math.max(0, documents.length - 1));
  const visibleDocs =
    documents.length <= 1 || stackAll
      ? documents.map((d, idx) => ({ doc: d, idx }))
      : [{ doc: documents[safeIdx], idx: safeIdx }];

  function renderPart6Body(body: string) {
    const paragraphs = body.split(/\n{2,}/);
    return (
      <div className="space-y-4 text-[15px] leading-7 text-slate-800 dark:text-slate-200">
        {paragraphs.map((para, pIdx) => {
          const segments = para.split(/(\[[1-4]\])/g);
          return (
            <p key={pIdx}>
              {segments.map((seg, sIdx) => {
                const match = seg.match(/^\[([1-4])\]$/);
                if (!match) return <span key={sIdx}>{seg}</span>;
                const num = Number(match[1]);
                const isActive = activeBlankOrder === num;
                const filled = filledBlanks[num];
                return (
                  <button
                    key={sIdx}
                    type="button"
                    onClick={() => onSelectBlank?.(num)}
                    className={`inline-flex items-center gap-1 mx-1 rounded-lg px-2.5 py-0.5 text-sm font-bold border-2 transition align-baseline ${
                      filled?.isCorrected
                        ? "border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-500/60 dark:bg-emerald-500/20 dark:text-emerald-200"
                        : isActive
                          ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                          : filled
                            ? "border-blue-400 bg-blue-50 text-blue-800 dark:border-blue-500/50 dark:bg-blue-500/15 dark:text-blue-200"
                            : "border-dashed border-blue-400 bg-blue-50/60 text-blue-700 hover:bg-blue-100 dark:bg-blue-500/10 dark:text-blue-300"
                    }`}
                  >
                    <span className="text-[11px] opacity-80">[{num}]</span>
                    <span>{filled ? filled.text : "______"}</span>
                  </button>
                );
              })}
            </p>
          );
        })}
      </div>
    );
  }

  function renderChatBody(body: string) {
    const lines = body
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const senders = Array.from(
      new Set(
        lines
          .map((l) => l.match(/^\d{1,2}:\d{2}(?:\s*[APap][Mm])?\s*[—–\-:]\s*([^:]+):/)?.[1]?.trim())
          .filter(Boolean)
      )
    );

    return (
      <div className="space-y-3">
        {lines.map((line, i) => {
          const match = line.match(
            /^(\d{1,2}:\d{2}(?:\s*[APap][Mm])?)\s*[—–\-:]\s*([^:]+):\s*(.*)$/
          );
          if (!match) {
            return (
              <p key={i} className="text-sm text-slate-600 dark:text-slate-300 italic text-center">
                {line}
              </p>
            );
          }
          const [, time, sender, msg] = match;
          const senderIdx = senders.indexOf(sender.trim());
          const alignRight = senderIdx === 1;
          return (
            <div key={i} className={`flex ${alignRight ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl border px-4 py-3 shadow-2xs ${
                  alignRight
                    ? "rounded-tr-sm border-blue-200 bg-blue-50/80 dark:border-blue-500/30 dark:bg-blue-950/30"
                    : "rounded-tl-sm border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/80"
                }`}
              >
                <div className="flex items-center justify-between gap-4 mb-1">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {sender.trim()}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">{time}</span>
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {msg}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  function renderRichBody(body: string, docType: ReadingDocument["docType"]) {
    if (part === 6) return renderPart6Body(body);
    if (docType === "CHAT") return renderChatBody(body);

    const blocks = body.split(/\n{2,}/);
    const isArticle = docType === "ARTICLE";

    return (
      <div
        className={`space-y-4 text-[15px] leading-7 text-slate-800 dark:text-slate-200 ${
          isArticle ? "first-letter:text-2xl first-letter:font-bold" : ""
        }`}
      >
        {blocks.map((block, idx) => {
          const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);

          // 1. Détection d'un vrai tableau (tarifs, plannings, lignes de facture)
          const table = parseTableBlock(lines);
          if (table) {
            return (
              <div
                key={idx}
                className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700"
              >
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="bg-slate-100/90 text-slate-700 dark:bg-slate-800/90 dark:text-slate-200">
                      {table.headers.map((h, hi) => (
                        <th
                          key={hi}
                          className="border-b border-slate-200 px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider dark:border-slate-700"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {table.rows.map((row, ri) => (
                      <tr
                        key={ri}
                        className={
                          ri % 2 === 1
                            ? "bg-slate-50/60 dark:bg-slate-900/40"
                            : "bg-white dark:bg-[#111827]"
                        }
                      >
                        {row.map((cell, ci) => {
                          const isNumeric = /^[$€£¥]?\s?[\d,.]+%?$/.test(cell);
                          return (
                            <td
                              key={ci}
                              className={`px-3.5 py-2.5 text-slate-700 dark:text-slate-300 ${
                                isNumeric ? "text-right font-semibold tabular-nums" : ""
                              } ${ci === 0 ? "font-semibold text-slate-900 dark:text-white" : ""}`}
                            >
                              {cell}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }

          // 2. Liste à puces propre
          if (lines.length >= 2 && lines.every((l) => /^[-•*]\s+/.test(l))) {
            return (
              <ul key={idx} className="list-disc pl-5 space-y-1.5 text-sm leading-relaxed">
                {lines.map((l, li) => (
                  <li key={li}>{l.replace(/^[-•*]\s+/, "")}</li>
                ))}
              </ul>
            );
          }

          // 3. Bloc Clé : Valeur structuré (formulaires, bons de commande, factures)
          const kv = parseKeyValueLines(lines);
          if (kv && (docType === "FORM" || docType === "INVOICE" || docType === "SCHEDULE")) {
            return (
              <dl
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm dark:border-slate-800 dark:bg-slate-900/50"
              >
                {kv.map(([k, v], ki) => (
                  <div key={ki} className="flex flex-col">
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {k}
                    </dt>
                    <dd className="font-semibold text-slate-900 dark:text-slate-100">{v}</dd>
                  </div>
                ))}
              </dl>
            );
          }

          // 4. Paragraphe éditorial standard (jamais monospace)
          return (
            <p key={idx} className="whitespace-pre-line">
              {block}
            </p>
          );
        })}
      </div>
    );
  }

  function renderDocumentHeader(doc: ReadingDocument) {
    const Icon = docIcon(doc.docType);
    const metaEntries = doc.metadata ? Object.entries(doc.metadata) : [];

    // En-tête e-mail réaliste (From / To / Date / Subject)
    if (doc.docType === "EMAIL") {
      return (
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/80 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
              <Mail className="h-3.5 w-3.5" />
              {doc.label || "E-mail"}
            </span>
            <span className="text-[11px] font-medium text-slate-400">Boîte de réception</span>
          </div>
          <div className="space-y-1.5 text-sm">
            {metaEntries.map(([k, v]) => (
              <div key={k} className="flex items-baseline gap-2 border-b border-slate-200/60 pb-1 last:border-0 dark:border-slate-800">
                <span className="w-20 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-500">
                  {k}
                </span>
                <span className="font-medium text-slate-900 dark:text-slate-100">{v}</span>
              </div>
            ))}
            {!metaEntries.some(([k]) => k.toLowerCase() === "subject") && (
              <div className="flex items-baseline gap-2">
                <span className="w-20 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Subject
                </span>
                <span className="font-bold text-slate-900 dark:text-white">{doc.title}</span>
              </div>
            )}
          </div>
        </div>
      );
    }

    // En-tête article de presse / journal business
    if (doc.docType === "ARTICLE") {
      return (
        <div className="border-b-2 border-slate-900/15 bg-white px-6 py-5 dark:border-slate-700 dark:bg-[#111827] space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-widest text-blue-700 dark:text-blue-400">
            <span className="inline-flex items-center gap-1.5">
              <Newspaper className="h-3.5 w-3.5" />
              {doc.label || "Business Press"}
            </span>
            {doc.metadata?.Date && <span className="text-slate-500">{doc.metadata.Date}</span>}
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-snug">
            {doc.title}
          </h2>
          {metaEntries.filter(([k]) => k.toLowerCase() !== "date").length > 0 && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              {metaEntries
                .filter(([k]) => k.toLowerCase() !== "date")
                .map(([k, v]) => (
                  <span key={k}>
                    <strong>{k} :</strong> {v}
                  </span>
                ))}
            </div>
          )}
        </div>
      );
    }

    // En-tête facture / formulaire / planning / mémo / notice
    return (
      <div className="border-b border-slate-200 bg-slate-50/90 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/70 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <Icon className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            {doc.label || doc.docType}
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {doc.docType.replace("_", " ")}
          </span>
        </div>

        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
          {doc.title}
        </h2>

        {metaEntries.length > 0 && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 pt-2 text-xs border-t border-slate-200/70 dark:border-slate-800">
            {metaEntries.map(([k, v]) => (
              <div key={k} className="flex gap-1.5">
                <dt className="font-bold text-slate-500 shrink-0">{k}:</dt>
                <dd className="font-medium text-slate-800 dark:text-slate-200">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {documents.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white p-2 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap gap-1.5">
            {documents.map((d, idx) => {
              const active = !stackAll && safeIdx === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setStackAll(false);
                    setActiveDocIdx(idx);
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-blue-600 text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {d.label || `Document ${idx + 1}`}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setStackAll((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              stackAll
                ? "border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200"
                : "border-slate-200 text-slate-600 hover:border-blue-300 dark:border-slate-700 dark:text-slate-300"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{stackAll ? "Vue onglets" : "Tout afficher"}</span>
          </button>
        </div>
      )}

      <div className="space-y-4">
        {visibleDocs.map(({ doc, idx }) => (
          <article
            key={idx}
            className="rounded-2xl border border-slate-200/90 bg-white shadow-sm overflow-hidden dark:border-slate-800 dark:bg-[#111827]"
          >
            {renderDocumentHeader(doc)}
            <div className="p-5 sm:p-6">{renderRichBody(doc.body, doc.docType)}</div>
          </article>
        ))}
      </div>
    </div>
  );
}
