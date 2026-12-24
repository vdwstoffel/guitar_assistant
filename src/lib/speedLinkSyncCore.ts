import { linkedTrackSpeed } from "@/lib/speedLink";

/**
 * The part of "link speed to tabs" that runs on the server, without the
 * database: which exercise a tab belongs to, and what to store when one of
 * its tabs changes. `speedLinkSync.ts` plugs Prisma in; this file stays free
 * of it so the rule can be tested on the host, where the generated client
 * (built for the container) will not load.
 *
 * An exercise is a lesson audio track or a lesson video. Both follow the same
 * rule, `linkedTrackSpeed`.
 */

export type SpeedLinkOwner = { kind: "track" | "video"; id: string };

/** The owner a tab or import row names, or null when it names neither. */
export function speedLinkOwnerOf(row: {
  trackId?: string | null;
  bookVideoId?: string | null;
}): SpeedLinkOwner | null {
  if (row.trackId) return { kind: "track", id: row.trackId };
  if (row.bookVideoId) return { kind: "video", id: row.bookVideoId };
  return null;
}

/** What the rule needs to know about an exercise. */
export interface SpeedLinkState {
  linkSpeedToTabs: boolean;
  playbackSpeed: number | null;
  /** Every tab's saved speed, scored and imported alike. */
  tabSpeeds: (number | null)[];
}

export interface SpeedLinkStore {
  /** Null when the exercise no longer exists. */
  load(owner: SpeedLinkOwner): Promise<SpeedLinkState | null>;
  saveSpeed(owner: SpeedLinkOwner, speed: number): Promise<void>;
}

/**
 * Re-derive a linked exercise's playback speed from its tabs and store it.
 *
 * Returns the speed it settled on, or null when it did nothing: no owner,
 * the owner is gone, the link is off, or there are no tabs left to follow.
 * Writes only when the speed actually moved.
 */
export async function syncLinkedSpeedWith(
  store: SpeedLinkStore,
  owner: SpeedLinkOwner | null,
): Promise<number | null> {
  if (!owner) return null;
  const state = await store.load(owner);
  if (!state?.linkSpeedToTabs) return null;

  const speed = linkedTrackSpeed(state.tabSpeeds);
  if (speed === null) return null;

  if (speed !== state.playbackSpeed) await store.saveSpeed(owner, speed);
  return speed;
}
