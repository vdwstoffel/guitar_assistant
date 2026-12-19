import { clampPlaybackSpeed } from "@/lib/playbackSpeed";
import type { BarRange } from "./sections";

/**
 * A saved section's own practice speed, as the request body gave it.
 *
 * A number is stored clamped like every other saved speed; null clears it,
 * so the section plays at the song's speed again; anything else — absent, or
 * not a number — leaves the column untouched.
 */
export function sectionSpeedFromBody(value: unknown): number | null | undefined {
  if (value === null) return null;
  if (typeof value !== "number" || Number.isNaN(value)) return undefined;
  return clampPlaybackSpeed(value);
}

/**
 * The speed to switch to when a section is picked. A section made before
 * sections had speeds has none of its own, and plays at the song's.
 */
export function speedForSection(
  section: { playbackSpeed: number | null },
  songSpeed: number,
): number {
  return clampPlaybackSpeed(section.playbackSpeed ?? songSpeed);
}

/**
 * Where a speed change is saved, which follows what is being played.
 *
 * A saved section keeps its own speed, so each riff can be worked up on its
 * own. An unsaved dragged range saves nowhere yet: it is a riff about to be
 * named, and saving it records the speed then — writing it to the song
 * instead would quietly slow the whole song down. Only with nothing picked
 * does the change belong to the song.
 */
export type SpeedOwner =
  | { kind: "section"; id: string }
  | { kind: "selection" }
  | { kind: "song" };

export function speedOwner(activeSectionId: string | null, draggedRange: BarRange | null): SpeedOwner {
  if (activeSectionId) return { kind: "section", id: activeSectionId };
  if (draggedRange) return { kind: "selection" };
  return { kind: "song" };
}
