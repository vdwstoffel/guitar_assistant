"use client";

import { MIN_PITCH, MAX_PITCH, clampPitch, pitchLabel } from "@/lib/gp/pitchShift";

interface PitchControlProps {
  /** Semitones the score plays above (+) or below (−) the file. */
  semitones: number;
  onChange: (semitones: number) => void;
  disabled?: boolean;
}

const STEP_BUTTON =
  "w-6 h-6 flex items-center justify-center bg-gray-700 hover:bg-gray-600 text-gray-300 hover:text-white rounded text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed";

/**
 * Playback pitch in semitones — for playing a song written in another tuning
 * on a guitar left in yours. The value doubles as a reset: click it to go
 * back to the file's own pitch. Lit while shifted, so a song never quietly
 * plays in the wrong key.
 */
export default function PitchControl({ semitones, onChange, disabled = false }: PitchControlProps) {
  const shifted = semitones !== 0;
  return (
    <div
      className="flex items-center gap-1"
      title="Shift playback by semitones; the tab keeps its frets. E.g. +1 plays a ½-step-down song in E standard."
    >
      <span className="text-gray-400 text-xs select-none">Pitch</span>
      <button
        type="button"
        disabled={disabled || semitones <= MIN_PITCH}
        onClick={() => onChange(clampPitch(semitones - 1))}
        aria-label="Pitch down a semitone"
        className={STEP_BUTTON}
      >
        −
      </button>
      <button
        type="button"
        disabled={disabled || !shifted}
        onClick={() => onChange(0)}
        aria-label={shifted ? `Pitch ${pitchLabel(semitones)} semitones; reset to the file's pitch` : "Pitch at the file's own"}
        className={`min-w-[2rem] px-1.5 py-0.5 rounded text-xs font-medium tabular-nums disabled:cursor-default ${
          shifted ? "bg-amber-600 text-white hover:bg-amber-500" : "bg-gray-700 text-gray-400"
        }`}
      >
        {pitchLabel(semitones)}
      </button>
      <button
        type="button"
        disabled={disabled || semitones >= MAX_PITCH}
        onClick={() => onChange(clampPitch(semitones + 1))}
        aria-label="Pitch up a semitone"
        className={STEP_BUTTON}
      >
        +
      </button>
    </div>
  );
}
