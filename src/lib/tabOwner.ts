import type { BookVideo, Track } from "@/types";

/**
 * What a tab hangs from.
 *
 * A tab scored in the canvas editor (TrackTab) belongs to exactly one lesson
 * exercise, and an exercise is either an audio track or a lesson video. One
 * table holds both, with one nullable key for each, so a row could carry
 * both or neither; SQLite cannot rule that out, so this does, and the routes
 * that create tabs are its callers.
 *
 * Pure (no Prisma, no React), so the client and the tests can use it too.
 */
export interface TabOwnerLink {
  trackId?: string | null;
  bookVideoId?: string | null;
}

/** An error sentence to send back, or null when the owner is storable. */
export function validateTabOwner(link: TabOwnerLink): string | null {
  // Truthiness, not != null: a form or JSON body can carry "" for "unset".
  const owners = [link.trackId, link.bookVideoId].filter(Boolean).length;
  return owners === 1 ? null : "A tab belongs to one lesson track or one lesson video.";
}

/**
 * The exercise a Guitar Tabs list is open on: a lesson audio track or a
 * lesson video. The list, the editor and the speed link treat them alike;
 * these helpers are the few places they differ.
 */
export type TabOwner = Track | BookVideo;

/** A video carries its file name, which a track does not (as playedRefForItem tells them apart). */
export function isVideoOwner(owner: TabOwner): owner is BookVideo {
  return "filename" in owner;
}

/** The name shown in the list's header; a video may have no title of its own. */
export function tabOwnerTitle(owner: TabOwner): string {
  return isVideoOwner(owner) ? owner.title ?? owner.filename : owner.title;
}

/** A new tab's tempo: the track's, when it has one. A video has none. */
export function tabOwnerTempo(owner: TabOwner): number {
  return isVideoOwner(owner) ? 120 : owner.tempo ?? 120;
}

/** Where the owner's scored tabs are listed and created. */
export function tabsApiPath(owner: TabOwner): string {
  return isVideoOwner(owner)
    ? `/api/books/${owner.bookId}/videos/${owner.id}/tabs`
    : `/api/tracks/${owner.id}/tabs`;
}

/** Where the owner's "link speed to tabs" switch (and speed) is saved. */
export function speedLinkApiPath(owner: TabOwner): string {
  return isVideoOwner(owner)
    ? `/api/books/${owner.bookId}/videos/${owner.id}`
    : `/api/tracks/${owner.id}/tempo`;
}
