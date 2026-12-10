"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  Headphones,
  Loader2,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ACCENT_LABELS, type AccentCode, type AudioSegment } from "@/lib/tts/types";
import { speakSegmentsWebSpeech } from "@/lib/tts/web-speech";

export interface ExamQuestionAudioItem {
  index: number; // 1..3
  label: string; // e.g. "Question 1/3" or "Q32"
  prompt: string;
  audioUrl: string | null;
  accent?: AccentCode | null;
}

interface AudioPlayerProps {
  segments: AudioSegment[];
  cachedUrl?: string | null;
  cachePrefix?: string;
  accent?: AccentCode | null;
  strictOnePlay?: boolean;
  canRevealTranscript?: boolean;
  autoResetKey: string;
  onPlayCountChange?: (count: number) => void;
  /** En mode examen Parts 3-4 : lit chaque question à l'oral après l'audio principal + pause (8 s par défaut) */
  examQuestionAudios?: ExamQuestionAudioItem[];
  questionPauseSec?: number;
  onExamSequenceComplete?: () => void;
}

type ExamPhase =
  | { kind: "idle" }
  | { kind: "main" }
  | { kind: "question_audio"; qIdx: number }
  | { kind: "question_pause"; qIdx: number; remainingSec: number }
  | { kind: "done" };

export function AudioPlayer({
  segments,
  cachedUrl,
  cachePrefix,
  accent,
  strictOnePlay = false,
  canRevealTranscript = false,
  autoResetKey,
  onPlayCountChange,
  examQuestionAudios,
  questionPauseSec = 8,
  onExamSequenceComplete,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stopWebSpeechRef = useRef<(() => void) | null>(null);
  const pauseTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const briefTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const examPhaseRef = useRef<ExamPhase>({ kind: "idle" });

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(cachedUrl ?? null);
  const [providerLabel, setProviderLabel] = useState<string>(
    cachedUrl ? "MP3 en cache (Edge Neural)" : "Edge Neural TTS"
  );
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playsCount, setPlaysCount] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [usingFallback, setUsingFallback] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [muted, setMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [examPhase, setExamPhase] = useState<ExamPhase>({ kind: "idle" });

  const hasExamReadout = Boolean(strictOnePlay && examQuestionAudios && examQuestionAudios.length > 0);

  const updateExamPhase = useCallback((next: ExamPhase) => {
    examPhaseRef.current = next;
    setExamPhase(next);
  }, []);

  const clearTimers = useCallback(() => {
    if (pauseTimerRef.current) {
      clearInterval(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (briefTimeoutRef.current) {
      clearTimeout(briefTimeoutRef.current);
      briefTimeoutRef.current = null;
    }
  }, []);

  // Détermine les accents distincts présents dans le script audio
  const accentBadgeText = useMemo(() => {
    const unique = Array.from(new Set(segments.map((s) => s.accent).filter(Boolean)));
    if (unique.length >= 2) {
      return `Accents mixtes (${unique.join(" / ")})`;
    }
    if (unique.length === 1) {
      return ACCENT_LABELS[unique[0]];
    }
    return accent ? ACCENT_LABELS[accent] : "Audio TOEIC";
  }, [segments, accent]);

  // Reset propre à chaque changement de question / dialogue
  useEffect(() => {
    clearTimers();
    stopWebSpeechRef.current?.();
    stopWebSpeechRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setResolvedUrl(cachedUrl ?? null);
    setProviderLabel(cachedUrl ? "MP3 en cache (Edge Neural)" : "Edge Neural TTS");
    setLoadingAudio(false);
    setPlaying(false);
    setPlaysCount(0);
    setCurrentTime(0);
    setDuration(0);
    setUsingFallback(false);
    setShowTranscript(false);
    setErrorMsg(null);
    updateExamPhase({ kind: "idle" });
  }, [autoResetKey, cachedUrl, clearTimers, updateExamPhase]);

  useEffect(() => {
    return () => {
      clearTimers();
      stopWebSpeechRef.current?.();
    };
  }, [clearTimers]);

  const sequenceActive =
    examPhase.kind === "main" ||
    examPhase.kind === "question_audio" ||
    examPhase.kind === "question_pause";

  const locked = strictOnePlay && playsCount >= 1 && !playing && !sequenceActive;

  const ensureAudioUrl = useCallback(async (): Promise<string | null> => {
    if (resolvedUrl) return resolvedUrl;
    return null;
  }, [resolvedUrl]);

  // Lecture séquentielle des questions Parts 3-4 en mode examen + pause 8 s entre chaque question
  const startQuestionPause = useCallback(
    (qIdx: number) => {
      clearTimers();
      let remaining = questionPauseSec;
      updateExamPhase({ kind: "question_pause", qIdx, remainingSec: remaining });
      pauseTimerRef.current = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearTimers();
          if (examQuestionAudios && qIdx + 1 < examQuestionAudios.length) {
            void playExamQuestionAt(qIdx + 1);
          } else {
            updateExamPhase({ kind: "done" });
            setPlaying(false);
            onExamSequenceComplete?.();
          }
        } else {
          updateExamPhase({ kind: "question_pause", qIdx, remainingSec: remaining });
        }
      }, 1000);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clearTimers, questionPauseSec, examQuestionAudios, onExamSequenceComplete, updateExamPhase]
  );

  const playExamQuestionAt = useCallback(
    async (qIdx: number) => {
      if (!examQuestionAudios || qIdx >= examQuestionAudios.length) {
        updateExamPhase({ kind: "done" });
        setPlaying(false);
        onExamSequenceComplete?.();
        return;
      }

      const qItem = examQuestionAudios[qIdx];
      updateExamPhase({ kind: "question_audio", qIdx });
      setPlaying(true);

      const url = qItem.audioUrl;

      const audio = audioRef.current;
      if (url && audio) {
        audio.src = url;
        audio.currentTime = 0;
        try {
          await audio.play();
          return;
        } catch {
          // fallback ci-dessous
        }
      }

      // Si l'élément audio est muet (tests automatisés), ne pas lancer Web Speech bruyant
      if (audio && (audio.muted || audio.volume === 0)) {
        startQuestionPause(qIdx);
        return;
      }

      stopWebSpeechRef.current = speakSegmentsWebSpeech(
        [
          {
            speaker: "Narrator",
            gender: "female",
            accent: qItem.accent ?? accent ?? "US",
            text: qItem.prompt,
          },
        ],
        {
          onEnd: () => startQuestionPause(qIdx),
          onError: () => startQuestionPause(qIdx),
        }
      );
    },
    [
      examQuestionAudios,
      accent,
      cachePrefix,
      onExamSequenceComplete,
      startQuestionPause,
      updateExamPhase,
    ]
  );

  const handleAudioEnded = useCallback(() => {
    const phase = examPhaseRef.current;
    if (hasExamReadout && phase.kind === "main") {
      // Petite respiration 1,2 s après le dialogue/monologue avant Question 1
      briefTimeoutRef.current = setTimeout(() => {
        void playExamQuestionAt(0);
      }, 1200);
      return;
    }
    if (hasExamReadout && phase.kind === "question_audio") {
      startQuestionPause(phase.qIdx);
      return;
    }
    setPlaying(false);
    if (strictOnePlay) {
      updateExamPhase({ kind: "done" });
      onExamSequenceComplete?.();
    }
  }, [
    hasExamReadout,
    playExamQuestionAt,
    startQuestionPause,
    strictOnePlay,
    updateExamPhase,
    onExamSequenceComplete,
  ]);

  const startWebSpeechFallback = useCallback(() => {
    setUsingFallback(true);
    setProviderLabel("Web Speech API (secours)");
    setPlaying(true);
    if (hasExamReadout) updateExamPhase({ kind: "main" });
    const nextCount = playsCount + 1;
    setPlaysCount(nextCount);
    onPlayCountChange?.(nextCount);
    stopWebSpeechRef.current = speakSegmentsWebSpeech(segments, {
      onEnd: () => {
        if (hasExamReadout) {
          briefTimeoutRef.current = setTimeout(() => {
            void playExamQuestionAt(0);
          }, 1200);
        } else {
          setPlaying(false);
        }
      },
      onError: (msg) => {
        setPlaying(false);
        setErrorMsg(msg);
      },
    });
  }, [playsCount, onPlayCountChange, segments, hasExamReadout, playExamQuestionAt, updateExamPhase]);

  const handlePlayPause = useCallback(async () => {
    if (loadingAudio) return;

    if (playing || sequenceActive) {
      if (strictOnePlay) return; // En conditions examen, pas de pause arbitraire
      if (usingFallback) {
        stopWebSpeechRef.current?.();
        setPlaying(false);
      } else if (audioRef.current) {
        audioRef.current.pause();
        setPlaying(false);
      }
      return;
    }

    if (locked) return;

    const url = await ensureAudioUrl();
    if (!url) {
      startWebSpeechFallback();
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;

    if (audio.src !== new URL(url, window.location.origin).href) {
      audio.src = url;
    }
    try {
      if (strictOnePlay) updateExamPhase({ kind: "main" });
      await audio.play();
      setPlaying(true);
      if (audio.currentTime < 0.2) {
        const nextCount = playsCount + 1;
        setPlaysCount(nextCount);
        onPlayCountChange?.(nextCount);
      }
    } catch {
      startWebSpeechFallback();
    }
  }, [
    loadingAudio,
    playing,
    sequenceActive,
    strictOnePlay,
    usingFallback,
    locked,
    ensureAudioUrl,
    startWebSpeechFallback,
    playsCount,
    onPlayCountChange,
    updateExamPhase,
  ]);

  const handleReplay = useCallback(async () => {
    if (strictOnePlay || loadingAudio) return;
    if (usingFallback) {
      stopWebSpeechRef.current?.();
      startWebSpeechFallback();
      return;
    }
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      await handlePlayPause();
    }
  }, [strictOnePlay, loadingAudio, usingFallback, startWebSpeechFallback, handlePlayPause]);

  // Raccourci Espace (en mode entraînement uniquement)
  useEffect(() => {
    if (strictOnePlay) return;
    function onKey(e: KeyboardEvent) {
      if (
        e.code === "Space" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        void handlePlayPause();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [strictOnePlay, handlePlayPause]);

  const hasFiniteDuration = Number.isFinite(duration) && duration > 0;
  const progressPct = hasFiniteDuration
    ? Math.min(100, Math.round((currentTime / duration) * 100))
    : 0;

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827] space-y-3.5">
      <audio
        ref={audioRef}
        muted={muted}
        preload="none"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onEnded={handleAudioEnded}
        onError={() => {
          setPlaying(false);
          setErrorMsg("Fichier audio indisponible, bascule Web Speech au prochain clic.");
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 px-2.5 py-1 font-bold text-sky-700 border border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30">
            <Headphones className="h-3.5 w-3.5" />
            <span>{accentBadgeText}</span>
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
            {providerLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500">
          {strictOnePlay ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-amber-800 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">
              <Lock className="h-3 w-3" />
              1 écoute max ({playsCount}/1)
              {hasExamReadout ? ` · questions lues (+${questionPauseSec} s)` : ""}
            </span>
          ) : (
            <span>Écoutes : {playsCount}</span>
          )}
        </div>
      </div>

      {/* Contrôles audio */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handlePlayPause}
          disabled={loadingAudio || locked || (strictOnePlay && sequenceActive)}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-xs transition ${
            locked
              ? "bg-slate-200 text-slate-400 cursor-not-allowed dark:bg-slate-800"
              : "bg-blue-600 text-white hover:bg-blue-700"
          }`}
          aria-label={playing ? "Pause" : "Lire l'audio"}
        >
          {loadingAudio ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : playing || sequenceActive ? (
            <Pause className="h-5 w-5" />
          ) : (
            <Play className="h-5 w-5 fill-current ml-0.5" />
          )}
        </button>

        <div className="flex-1 space-y-1.5">
          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-150 ${
                examPhase.kind === "question_pause"
                  ? "bg-amber-500"
                  : playing
                    ? "bg-blue-600"
                    : "bg-blue-500/70"
              }`}
              style={{
                width: `${
                  examPhase.kind === "question_pause"
                    ? Math.round(((questionPauseSec - examPhase.remainingSec) / questionPauseSec) * 100)
                    : usingFallback && playing
                      ? 60
                      : progressPct
                }%`,
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
            <span>
              {loadingAudio
                ? "Synthèse Edge Neural TTS..."
                : examPhase.kind === "question_audio" && examQuestionAudios
                  ? `Lecture ${examQuestionAudios[examPhase.qIdx]?.label ?? `Q${examPhase.qIdx + 1}`}...`
                  : examPhase.kind === "question_pause" && examQuestionAudios
                    ? `Pause réponse ${examQuestionAudios[examPhase.qIdx]?.label ?? `Q${examPhase.qIdx + 1}`} · ${examPhase.remainingSec} s`
                    : usingFallback
                      ? playing
                        ? "Lecture Web Speech..."
                        : "Prêt (Web Speech)"
                      : `${String(Math.floor(currentTime / 60)).padStart(2, "0")}:${String(
                          Math.floor(currentTime % 60)
                        ).padStart(2, "0")}`}
            </span>
            <span>
              {examPhase.kind === "question_pause"
                ? `00:0${examPhase.remainingSec}`
                : hasFiniteDuration
                  ? `${String(Math.floor(duration / 60)).padStart(2, "0")}:${String(
                      Math.floor(duration % 60)
                    ).padStart(2, "0")}`
                  : playing
                    ? "En lecture..."
                    : locked
                      ? "Écoute terminée"
                      : "Cliquer pour écouter"}
            </span>
          </div>
        </div>

        {!strictOnePlay && playsCount > 0 && (
          <button
            type="button"
            onClick={handleReplay}
            title="Réécouter depuis le début"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:text-slate-300"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Bandeau d'état lecture des questions en mode examen Parts 3-4 */}
      {hasExamReadout && (examPhase.kind === "question_audio" || examPhase.kind === "question_pause") && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-2 text-xs text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
          <div className="flex items-center gap-2 font-semibold">
            <Timer className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>
              {examPhase.kind === "question_audio"
                ? `Lecture orale : ${examQuestionAudios?.[examPhase.qIdx]?.label}`
                : `Temps de réponse (${examQuestionAudios?.[examPhase.qIdx]?.label}) : ${examPhase.remainingSec} s`}
            </span>
          </div>
          <span className="font-mono text-[11px] opacity-80">
            {examPhase.qIdx + 1}/{examQuestionAudios?.length ?? 3}
          </span>
        </div>
      )}

      {errorMsg && <p className="text-xs text-amber-700 dark:text-amber-300">{errorMsg}</p>}

      {/* Transcription STRICTEMENT masquée avant validation de la réponse */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        {canRevealTranscript ? (
          <button
            type="button"
            onClick={() => setShowTranscript((s) => !s)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{showTranscript ? "Masquer la transcription" : "Afficher la transcription"}</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
            <Lock className="h-3 w-3" />
            <span>Transcription verrouillée jusqu&apos;à la validation de ta réponse</span>
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            const next = !muted;
            setMuted(next);
            if (audioRef.current) {
              audioRef.current.muted = next;
              audioRef.current.volume = next ? 0 : 1;
            }
          }}
          aria-label={muted ? "Réactiver le son" : "Couper le son"}
          title={muted ? "Son coupé (cliquer pour réactiver)" : "Couper le son"}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition"
        >
          {muted ? <VolumeX className="h-3.5 w-3.5 text-amber-600" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>
      </div>

      {canRevealTranscript && showTranscript && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2 text-xs sm:text-sm dark:border-slate-800 dark:bg-slate-900/60">
          {segments.map((seg, i) => (
            <p key={i} className="leading-relaxed text-slate-700 dark:text-slate-200">
              {seg.speaker && (
                <strong className="text-slate-900 dark:text-white mr-1.5">
                  {seg.speaker} ({seg.accent}) :
                </strong>
              )}
              <span>{seg.text}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
