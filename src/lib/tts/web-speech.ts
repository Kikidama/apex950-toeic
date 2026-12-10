import type { AccentCode, AudioSegment } from "./types";

const ACCENT_TO_BCP47: Record<AccentCode, string> = {
  US: "en-US",
  UK: "en-GB",
  AU: "en-AU",
  CA: "en-CA",
};

/**
 * Dernier secours côté navigateur (Web Speech API) si le serveur TTS / réseau est indisponible.
 */
export function speakSegmentsWebSpeech(
  segments: AudioSegment[],
  callbacks: { onEnd?: () => void; onError?: (err: string) => void } = {}
): () => void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    callbacks.onError?.("Web Speech API indisponible dans ce navigateur.");
    return () => {};
  }

  let cancelled = false;
  window.speechSynthesis.cancel();
  const voices = window.speechSynthesis.getVoices();

  function pickBrowserVoice(accent: AccentCode, gender: "male" | "female") {
    const lang = ACCENT_TO_BCP47[accent];
    const matching = voices.filter((v) =>
      v.lang.toLowerCase().startsWith(lang.toLowerCase())
    );
    if (matching.length > 0) {
      return matching[gender === "male" && matching.length > 1 ? 1 : 0];
    }
    return voices.find((v) => v.lang.toLowerCase().startsWith("en")) ?? null;
  }

  let index = 0;
  function speakNext() {
    if (cancelled) return;
    if (index >= segments.length) {
      callbacks.onEnd?.();
      return;
    }
    const seg = segments[index++];
    const utter = new SpeechSynthesisUtterance(seg.text);
    utter.lang = ACCENT_TO_BCP47[seg.accent];
    utter.rate = 0.96;
    const voice = pickBrowserVoice(seg.accent, seg.gender);
    if (voice) utter.voice = voice;

    utter.onend = () => {
      if (cancelled) return;
      const pause = seg.pauseAfterMs ?? 500;
      setTimeout(speakNext, pause);
    };
    utter.onerror = () => {
      if (!cancelled) callbacks.onError?.("Erreur Web Speech API.");
    };
    window.speechSynthesis.speak(utter);
  }

  speakNext();

  return () => {
    cancelled = true;
    window.speechSynthesis.cancel();
  };
}
