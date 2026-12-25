import { clampPlaybackSpeed, DEFAULT_PLAYBACK_SPEED } from "@/lib/playbackSpeed";

// "Link audio speed to tabs": a lesson track whose tabs are excerpts of the
// song, each practised on its own, plays the whole recording at the speed of
// the weakest excerpt. The rule lives here, alone, because the server (which
// stores the result) and the Guitar Tabs list (which pushes it into the open
// player) both apply it and must never disagree.

/**
 * The speed a linked track's recording plays at: its slowest tab, never
 * faster than normal. A tab that was never slowed (NULL) counts as 100%.
 *
 * Capped at 100% because the point is to play along with the record —
 * over-speed drills on a tab should not make the song itself run fast.
 *
 * `null` when there are no tabs: nothing to follow, so the track keeps
 * whatever speed it already has.
 */
export function linkedTrackSpeed(
  speeds: ReadonlyArray<number | null | undefined>,
): number | null {
  if (speeds.length === 0) return null;
  return Math.min(DEFAULT_PLAYBACK_SPEED, ...speeds.map(clampPlaybackSpeed));
}

/**
 * Fired on window when the user switches a track's or video's link off from
 * outside the Guitar Tabs list — clearing its speed pill. The server unlinks
 * on the same save; this tells the page straight away, so the toggle and the
 * player's 🔗 drop without a refetch and the next tab save no longer pulls
 * the speed back. (A speed set with the player's control does not unlink: it
 * lasts until reload.)
 */
export const SPEED_UNLINKED_EVENT = "trackSpeedUnlinked";

export type SpeedUnlinkedDetail = { trackId: string };

export function announceSpeedUnlinked(trackId: string): void {
  window.dispatchEvent(
    new CustomEvent<SpeedUnlinkedDetail>(SPEED_UNLINKED_EVENT, { detail: { trackId } }),
  );
}
