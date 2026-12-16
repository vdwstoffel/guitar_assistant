import { prisma } from "@/lib/prisma";
import { linkedTrackSpeed } from "@/lib/speedLink";

/**
 * Re-derive a linked lesson track's playback speed from its tabs and store
 * it. Called by every route that saves, adds or removes a tab, so the stored
 * speed — and the track list's pill — is right wherever the tab was changed
 * (the track's tabs list or the editor it opens).
 *
 * Writes the column directly rather than through the tempo route, which
 * treats a speed write as the user setting it by hand and unlinks.
 *
 * Returns the speed it stored, or null when it did nothing: no track id, the
 * track is gone, the link is off, or the track has no tabs left to follow.
 */
export async function syncLinkedTrackSpeed(
  trackId: string | null | undefined,
): Promise<number | null> {
  if (!trackId) return null;
  const track = await prisma.track.findUnique({
    where: { id: trackId },
    select: {
      linkSpeedToTabs: true,
      playbackSpeed: true,
      tabs: { select: { playbackSpeed: true } },
      gpTabs: { select: { playbackSpeed: true } },
    },
  });
  if (!track?.linkSpeedToTabs) return null;

  const speed = linkedTrackSpeed([
    ...track.tabs.map((t) => t.playbackSpeed),
    ...track.gpTabs.map((g) => g.playbackSpeed),
  ]);
  if (speed === null) return null;

  if (speed !== track.playbackSpeed) {
    await prisma.track.update({ where: { id: trackId }, data: { playbackSpeed: speed } });
  }
  return speed;
}
