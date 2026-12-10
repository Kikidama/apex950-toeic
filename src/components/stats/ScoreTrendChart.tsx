import Link from "next/link";
import { ArrowRight, TrendingUp } from "lucide-react";

export interface ScorePoint {
  id: string;
  label: string;
  mode: string;
  central: number;
  min: number;
  max: number;
}

export function ScoreTrendChart({
  points,
  targetScore = 950,
}: {
  points: ScorePoint[];
  targetScore?: number;
}) {
  if (points.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center dark:border-slate-800 dark:bg-slate-900/40 space-y-3">
        <TrendingUp className="mx-auto h-7 w-7 text-slate-400" />
        <div>
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Aucune courbe d&apos;évolution /990 disponible
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            La courbe trace uniquement tes diagnostics et tests blancs complets (jamais une série d&apos;une seule partie).
          </p>
        </div>
        <Link
          href="/exam/diagnostic"
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition"
        >
          <span>Lancer le test diagnostic initial</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  const width = 680;
  const height = 220;
  const padL = 44;
  const padR = 24;
  const padT = 20;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yMin = 300;
  const yMax = 990;
  const toY = (score: number) =>
    padT + plotH - ((Math.max(yMin, Math.min(yMax, score)) - yMin) / (yMax - yMin)) * plotH;
  const toX = (idx: number) =>
    points.length === 1 ? padL + plotW / 2 : padL + (idx / (points.length - 1)) * plotW;

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${toX(i).toFixed(1)} ${toY(p.central).toFixed(1)}`)
    .join(" ");

  const bandTop = points.map((p, i) => `${toX(i).toFixed(1)},${toY(p.max).toFixed(1)}`);
  const bandBot = [...points]
    .reverse()
    .map((p, ri) => `${toX(points.length - 1 - ri).toFixed(1)},${toY(p.min).toFixed(1)}`);
  const bandPoints = [...bandTop, ...bandBot].join(" ");

  return (
    <div className="space-y-2">
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto min-w-[460px]">
          {/* Lignes de grille horizontales (sans doublon ni chevauchement avec l'objectif) */}
          {[
            ...[400, 600, 800].filter((t) => Math.abs(t - targetScore) >= 35),
            targetScore,
          ]
            .sort((a, b) => a - b)
            .map((tick) => {
            const y = toY(tick);
            const isTarget = tick === targetScore;
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke={isTarget ? "#2563eb" : "currentColor"}
                  strokeOpacity={isTarget ? 0.55 : 0.12}
                  strokeDasharray={isTarget ? "5 4" : undefined}
                  strokeWidth={isTarget ? 1.5 : 1}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[10px]"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Bande de fourchette conservatrice */}
          {points.length >= 2 && (
            <polygon points={bandPoints} fill="#2563eb" fillOpacity="0.12" />
          )}

          {/* Barres d'erreur verticales par point */}
          {points.map((p, i) => (
            <line
              key={`err-${p.id}`}
              x1={toX(i)}
              y1={toY(p.min)}
              x2={toX(i)}
              y2={toY(p.max)}
              stroke="#2563eb"
              strokeOpacity="0.45"
              strokeWidth="2"
            />
          ))}

          {/* Courbe centrale */}
          {points.length >= 2 && (
            <path d={linePath} fill="none" stroke="#2563eb" strokeWidth="2.5" />
          )}

          {/* Points et étiquettes */}
          {points.map((p, i) => (
            <g key={p.id}>
              <circle
                cx={toX(i)}
                cy={toY(p.central)}
                r="5"
                fill="#2563eb"
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text
                x={toX(i)}
                y={toY(p.max) - 6}
                textAnchor="middle"
                className="fill-blue-700 dark:fill-blue-300 font-mono text-[10px] font-bold"
              >
                {p.min}–{p.max}
              </text>
              <text
                x={toX(i)}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500 text-[10px]"
              >
                {p.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Ligne pointillée bleue = objectif {targetScore}/990. Chaque barre verticale représente la fourchette conservatrice (min–max).
      </p>
    </div>
  );
}
