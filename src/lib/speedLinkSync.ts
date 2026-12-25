import { prisma } from "@/lib/prisma";
import {
  speedLinkOwnerOf,
  syncLinkedSpeedWith,
  type SpeedLinkOwner,
  type SpeedLinkState,
  type SpeedLinkStore,
} from "@/lib/speedLinkSyncCore";

const SPEED_SELECT = {
  linkSpeedToTabs: true,
  playbackSpeed: true,
  tabs: { select: { playbackSpeed: true } },
  gpTabs: { select: { playbackSpeed: true } },
} as const;

type OwnerRow = {
  linkSpeedToTabs: boolean;
  playbackSpeed: number | null;
  tabs: { playbackSpeed: number | null }[];
  gpTabs: { playbackSpeed: number | null }[];
} | null;

function toState(row: OwnerRow): SpeedLinkState | null {
  if (!row) return null;
  return {
    linkSpeedToTabs: row.linkSpeedToTabs,
    playbackSpeed: row.playbackSpeed,
    tabSpeeds: [...row.tabs, ...row.gpTabs].map((t) => t.playbackSpeed),
  };
}

const prismaSpeedLinkStore: SpeedLinkStore = {
  async load(owner: SpeedLinkOwner) {
    const where = { where: { id: owner.id }, select: SPEED_SELECT };
    return toState(
      owner.kind === "track"
        ? await prisma.track.findUnique(where)
        : await prisma.bookVideo.findUnique(where),
    );
  },
  async saveSpeed(owner: SpeedLinkOwner, playbackSpeed: number) {
    if (owner.kind === "track") {
      await prisma.track.update({ where: { id: owner.id }, data: { playbackSpeed } });
    } else {
      await prisma.bookVideo.update({ where: { id: owner.id }, data: { playbackSpeed } });
    }
  },
};

/** An exercise's link state and tab speeds, or null when it no longer exists. */
export function loadSpeedLinkState(owner: SpeedLinkOwner): Promise<SpeedLinkState | null> {
  return prismaSpeedLinkStore.load(owner);
}

/**
 * Re-derive a linked lesson track's or lesson video's playback speed from its
 * tabs and store it. Called by every route that saves, adds or removes a tab
 * or an import, with that row (or its owner's id), so the stored speed — and
 * the list's pill — is right wherever the tab was changed (the tabs list or
 * the editor it opens).
 *
 * Writes the column directly rather than through the tempo / video PATCH
 * routes, which treat a speed sent on its own as the user's player control
 * (not stored on a linked exercise with tabs: it lasts until reload).
 *
 * Returns the speed it stored, or null when it did nothing: no owner, the
 * owner is gone, the link is off, or there are no tabs left to follow.
 */
export async function syncLinkedSpeed(row: {
  trackId?: string | null;
  bookVideoId?: string | null;
}): Promise<number | null> {
  return syncLinkedSpeedWith(prismaSpeedLinkStore, speedLinkOwnerOf(row));
}
