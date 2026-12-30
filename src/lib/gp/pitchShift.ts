/**
 * Shifting a Guitar Pro score's playback by whole semitones, so a song
 * written in another tuning sounds in yours: South of Heaven is in E♭, and
 * +1 makes it sound in E standard while the tab still shows the same frets.
 *
 * Playback only. The notation is untouched and nothing is saved — it is a
 * setting for this sitting (guitar unplugged rather than through a pitch
 * pedal), not a fact about the song.
 */

export const MIN_PITCH = -12;
export const MAX_PITCH = 12;

/** A whole number of semitones within an octave either way. */
export function clampPitch(semitones: number): number {
  if (!Number.isFinite(semitones)) return 0;
  return Math.min(MAX_PITCH, Math.max(MIN_PITCH, Math.round(semitones)));
}

/** "+1", "−2" (a real minus sign), or "0". */
export function pitchLabel(semitones: number): string {
  if (semitones > 0) return `+${semitones}`;
  if (semitones < 0) return `−${-semitones}`;
  return "0";
}

/**
 * The parts a shift applies to. Drums are left out: a percussion note's
 * number picks which drum sounds, so shifting it would swap the kick for
 * another drum rather than raise anything. alphaTab's synth skips channel 9
 * for notes already sounding but not for new ones, so this is on us.
 */
export function pitchedTracks<T extends { isPercussion: boolean }>(tracks: readonly T[] | null | undefined): T[] {
  return (tracks ?? []).filter((track) => !track.isPercussion);
}
