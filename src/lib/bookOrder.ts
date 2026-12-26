/**
 * The order a book's exercises run in, shared by the Lessons lists and the
 * Home practice rules (lib/bookCursor) so the two always agree on what comes
 * "next".
 *
 * Tracks run by track number, videos by track number or else sort order.
 * Books often give two exercises the same number ("Example 75 – Part 1" and
 * "Part 2", a Fast and a Slow take of one example); those break by title,
 * reading the numbers in it as numbers, so Part 2 comes before Part 10. The
 * database has no order of its own to fall back on for them.
 */

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function compareTitles(a: string, b: string): number {
  return collator.compare(a, b);
}

export function compareTracksInBook(
  a: { trackNumber: number; title: string },
  b: { trackNumber: number; title: string },
): number {
  return (a.trackNumber || 0) - (b.trackNumber || 0) || compareTitles(a.title, b.title);
}

type VideoOrderFields = { trackNumber: number | null; sortOrder: number; title: string | null; filename: string };

export function compareVideosInBook(a: VideoOrderFields, b: VideoOrderFields): number {
  const number = (v: VideoOrderFields) => v.trackNumber || v.sortOrder || 0;
  return number(a) - number(b) || compareTitles(a.title ?? a.filename, b.title ?? b.filename);
}
