/**
 * Which parent an imported Guitar Pro file hangs from.
 *
 * Four states are valid: a jam track's second source, one of a lesson
 * track's tabs, one of a lesson video's tabs, or none — a standalone import
 * listed under Jam Tracks. Two or more at once is not: the file would be
 * several different things, and the lists that filter on one parent would
 * each claim it.
 *
 * SQLite cannot express mutually-exclusive nullable foreign keys, so this is
 * the enforcement, and the routes are the only callers.
 */
export interface GpParentLink {
  jamTrackId?: string | null;
  trackId?: string | null;
  bookVideoId?: string | null;
}

function parentCount(link: GpParentLink): number {
  // Truthiness: FormData yields "" for a field that was appended empty.
  return [link.jamTrackId, link.trackId, link.bookVideoId].filter(Boolean).length;
}

/** An error sentence to send back, or null when the link is storable. */
export function validateGpParent(link: GpParentLink): string | null {
  if (parentCount(link) > 1) {
    return "A Guitar Pro file belongs to at most one jam track, lesson track or lesson video.";
  }
  return null;
}

/**
 * Whether this import stands on its own, which is what the Jam Tracks list
 * shows as a top-level entry.
 *
 * Every parent is checked, not just the jam track: an import attached to a
 * lesson track or video belongs in that exercise's tabs list and nowhere else.
 */
export function isStandaloneGpSong(song: GpParentLink): boolean {
  return parentCount(song) === 0;
}
