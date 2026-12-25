// A lesson video's number and title come from its filename
// ("001 - Power Chords 1.mp4" → 1, "Power Chords 1"). The library scan and
// both upload routes use these, so a video gets the same number, title and
// place in its book however it arrived.

const LEADING_NUMBER = /^(\d+)[\s\-_.]*/;

/** The filename's leading number, or null when it has none. */
export function videoNumberFromFilename(filename: string): number | null {
  const match = filename.match(LEADING_NUMBER);
  if (!match) return null;
  const num = parseInt(match[1], 10);
  return Number.isNaN(num) ? null : num;
}

/** The filename without its extension and leading number; the bare name when nothing else is left. */
export function videoTitleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, "");
  const withoutNumber = withoutExt.replace(LEADING_NUMBER, "");
  return withoutNumber.trim() || withoutExt;
}

/**
 * Title, number and list position for an uploaded video. A numbered video
 * sits at its number (the scan's rule: sortOrder = trackNumber), so videos
 * uploaded in any order land in book order; an unnumbered one goes after the
 * book's last video.
 */
export function uploadedVideoFields(
  filename: string,
  lastSortOrder: number | null,
): { title: string; trackNumber: number | null; sortOrder: number } {
  const trackNumber = videoNumberFromFilename(filename);
  return {
    title: videoTitleFromFilename(filename),
    trackNumber,
    sortOrder: trackNumber ?? (lastSortOrder ?? -1) + 1,
  };
}
