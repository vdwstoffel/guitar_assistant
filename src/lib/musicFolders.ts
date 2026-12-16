/**
 * Top-level folders under music/ that belong to an app feature, not to an
 * author. Everything else at that level is an Author/Book tree for Lessons.
 *
 * The library scan turns every other top-level folder into an author, rewrites
 * its files' tags and renames them to "XX - Title.ext". A feature that writes
 * into music/ must take its folder name from here, or the next scan will make
 * its files into lessons and move them out from under the paths it stored.
 */
export const JAM_TRACKS_FOLDER = "JamTracks";
export const RIFFS_FOLDER = "Riffs";
export const BACKING_TRACKS_FOLDER = "BackingTracks";
export const GP_FOLDER = "GpSongs";
export const VIDEOS_FOLDER = "Videos";
export const RECORDINGS_FOLDER = "Recordings";

const APP_FOLDERS: ReadonlySet<string> = new Set([
  JAM_TRACKS_FOLDER,
  RIFFS_FOLDER,
  BACKING_TRACKS_FOLDER,
  GP_FOLDER,
  VIDEOS_FOLDER,
  RECORDINGS_FOLDER,
]);

/** Whether a top-level music/ folder is an author's, i.e. the scan may read it. */
export function isAuthorFolder(name: string): boolean {
  return !APP_FOLDERS.has(name);
}
