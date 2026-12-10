import { z } from "zod";

export const AccentCodeSchema = z.enum(["US", "UK", "AU", "CA"]);
export type AccentCode = z.infer<typeof AccentCodeSchema>;

export const SpeakerGenderSchema = z.enum(["male", "female"]);
export type SpeakerGender = z.infer<typeof SpeakerGenderSchema>;

export const AudioSegmentSchema = z.object({
  speaker: z.string().optional(),
  gender: SpeakerGenderSchema.default("female"),
  accent: AccentCodeSchema.default("US"),
  voiceVariant: z.number().int().min(0).max(2).optional(),
  text: z.string().min(1),
  pauseAfterMs: z.number().int().min(0).max(4000).optional(),
});
export type AudioSegment = z.infer<typeof AudioSegmentSchema>;

export const EDGE_NEURAL_VOICES: Record<AccentCode, Record<SpeakerGender, string[]>> = {
  US: {
    male: ["en-US-AndrewNeural", "en-US-BrianNeural", "en-US-GuyNeural"],
    female: ["en-US-AvaNeural", "en-US-EmmaNeural", "en-US-JennyNeural"],
  },
  UK: {
    male: ["en-GB-RyanNeural", "en-GB-ThomasNeural"],
    female: ["en-GB-SoniaNeural", "en-GB-LibbyNeural"],
  },
  AU: {
    male: ["en-AU-WilliamNeural"],
    female: ["en-AU-NatashaNeural"],
  },
  CA: {
    male: ["en-CA-LiamNeural"],
    female: ["en-CA-ClaraNeural"],
  },
};

export const OPENAI_VOICES: Record<SpeakerGender, string[]> = {
  male: ["onyx", "echo", "ash"],
  female: ["nova", "shimmer", "alloy"],
};

export function pickEdgeVoice(
  accent: AccentCode,
  gender: SpeakerGender,
  variant = 0
): string {
  const pool = EDGE_NEURAL_VOICES[accent]?.[gender] ?? EDGE_NEURAL_VOICES.US.female;
  return pool[variant % pool.length];
}

export const ACCENT_LABELS: Record<AccentCode, string> = {
  US: "Américain (US)",
  UK: "Britannique (UK)",
  AU: "Australien (AUS)",
  CA: "Canadien (CAN)",
};
