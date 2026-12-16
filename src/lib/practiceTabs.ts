import { clampPlaybackSpeed } from "@/lib/playbackSpeed";

/**
 * The Tabs view of Home's "What to Practice Next" card: every tab of the songs
 * being practised, slowest first, so the tab furthest from full tempo is the
 * first one offered. Speed is the only per-tab signal there is: a tab records
 * the speed it was last practised at, but not when (only its song does).
 */

/** One tab of an in-progress song, as /api/in-progress sends it. */
export interface PracticeTabRef {
  id: string;
  name: string;
  /** Saved practice speed in percent, already resolved (never set → 100). */
  speed: number;
  /** A tab scored in the canvas editor, or an imported Guitar Pro file. */
  kind: "alphatex" | "gp";
}

/**
 * A song's tabs in the order its Guitar Tabs list shows them: scored tabs by
 * their own sortOrder, then imports in the order they arrived (as
 * `trackTabRows` does). Copies before sorting: the arrays come from Prisma.
 */
export function practiceTabRefs(
  scored: { id: string; name: string; playbackSpeed: number | null; sortOrder: number }[],
  imports: { id: string; title: string; playbackSpeed: number | null; createdAt: Date | string }[],
): PracticeTabRef[] {
  const time = (d: Date | string) => new Date(d).getTime();
  return [
    ...[...scored]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((t) => ({ id: t.id, name: t.name, speed: clampPlaybackSpeed(t.playbackSpeed), kind: "alphatex" as const })),
    ...[...imports]
      .sort((a, b) => time(a.createdAt) - time(b.createdAt))
      .map((g) => ({ id: g.id, name: g.title, speed: clampPlaybackSpeed(g.playbackSpeed), kind: "gp" as const })),
  ];
}

/** The fields of an /api/in-progress item this view reads. */
export interface PracticeTabSource {
  trackId: string | null;
  jamTrackId: string | null;
  title: string;
  bookName: string | null;
  authorId: string | null;
  bookId: string | null;
  lastPracticed: string | null;
  isRevisit: boolean;
  tabs?: PracticeTabRef[];
}

/** One row of the Tabs view: the tab plus the song it opens into. */
export interface PracticeTabRow extends PracticeTabRef {
  songTitle: string;
  bookName: string | null;
  trackId: string | null;
  jamTrackId: string | null;
  authorId: string | null;
  bookId: string | null;
  lastPracticed: string | null;
}

/**
 * Slowest first. A tie goes to the song played longest ago (never played
 * first), then to the song's own tab order, which the stable sort keeps.
 * Revisit picks are finished songs, not in progress, so they add no tabs.
 */
export function practiceTabRows(items: PracticeTabSource[]): PracticeTabRow[] {
  const played = (iso: string | null) => (iso ? new Date(iso).getTime() : -Infinity);
  const rows: PracticeTabRow[] = items
    .filter((item) => !item.isRevisit)
    .flatMap((item) =>
      (item.tabs ?? []).map((tab) => ({
        ...tab,
        songTitle: item.title,
        bookName: item.bookName,
        trackId: item.trackId,
        jamTrackId: item.jamTrackId,
        authorId: item.authorId,
        bookId: item.bookId,
        lastPracticed: item.lastPracticed,
      })),
    );
  return rows.sort((a, b) => a.speed - b.speed || played(a.lastPracticed) - played(b.lastPracticed));
}
