import { clampPlaybackSpeed } from "@/lib/playbackSpeed";

/**
 * The tabs listed under each song on Home, and what clicking one needs to
 * open it. Each tab carries its own saved speed and when it was last played
 * (its own record: a tab play never counts as playing its song).
 */

/** One tab of an in-progress song, as /api/in-progress sends it. */
export interface PracticeTabRef {
  id: string;
  name: string;
  /** Saved practice speed in percent, already resolved (never set → 100). */
  speed: number;
  /** A tab scored in the canvas editor, or an imported Guitar Pro file. */
  kind: "alphatex" | "gp";
  /** When this tab itself was last played (ISO); null = never. Home strikes a chip played today. */
  lastPlayed: string | null;
}

/** A play time as UTC ISO, whether Prisma gave a Date or a test a string; null stays null. Rows and chips share it. */
export const toIso = (d: Date | string | null): string | null => (d === null ? null : new Date(d).toISOString());

/**
 * A song's tabs in the order its Guitar Tabs list shows them: scored tabs by
 * their own sortOrder, then imports in the order they arrived (as
 * `trackTabRows` does). Copies before sorting: the arrays come from Prisma.
 */
export function practiceTabRefs(
  scored: { id: string; name: string; playbackSpeed: number | null; sortOrder: number; lastPlayedAt: Date | string | null }[],
  imports: { id: string; title: string; playbackSpeed: number | null; createdAt: Date | string; lastPlayedAt: Date | string | null }[],
): PracticeTabRef[] {
  const time = (d: Date | string) => new Date(d).getTime();
  return [
    ...[...scored]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((t) => ({
        id: t.id, name: t.name, speed: clampPlaybackSpeed(t.playbackSpeed), kind: "alphatex" as const, lastPlayed: toIso(t.lastPlayedAt),
      })),
    ...[...imports]
      .sort((a, b) => time(a.createdAt) - time(b.createdAt))
      .map((g) => ({
        id: g.id, name: g.title, speed: clampPlaybackSpeed(g.playbackSpeed), kind: "gp" as const, lastPlayed: toIso(g.lastPlayedAt),
      })),
  ];
}

/** The fields of an /api/in-progress item a tab row is opened with. */
export interface PracticeTabSource {
  trackId: string | null;
  jamTrackId: string | null;
  /** A lesson video's tabs open into that video's Guitar Tabs list. */
  bookVideoId: string | null;
  title: string;
  bookName: string | null;
  authorId: string | null;
  bookId: string | null;
  lastPracticed: string | null;
}

/** A tab plus the song it opens into. */
export interface PracticeTabRow extends PracticeTabRef {
  songTitle: string;
  bookName: string | null;
  trackId: string | null;
  jamTrackId: string | null;
  bookVideoId: string | null;
  authorId: string | null;
  bookId: string | null;
  /** When the SONG was last played — never the tab's own play, which is `lastPlayed`. */
  lastPracticed: string | null;
}

export function practiceTabRow(song: PracticeTabSource, tab: PracticeTabRef): PracticeTabRow {
  return {
    ...tab,
    songTitle: song.title,
    bookName: song.bookName,
    trackId: song.trackId,
    jamTrackId: song.jamTrackId,
    bookVideoId: song.bookVideoId,
    authorId: song.authorId,
    bookId: song.bookId,
    lastPracticed: song.lastPracticed,
  };
}

/** A chip's label on Home: a book's figure letter, shown bold, and the rest. */
export interface ChipLabel {
  letter: string | null;
  text: string;
}

const SEPARATORS = /^[\s\-–—:|]+/;

/**
 * A tab's short label for its chip on Home, where the row's title sits right
 * beside it. Home only: the panel and Lessons keep the full name, and no tab
 * is renamed.
 *
 * - The row's title at the front goes: "House of the Rising Sun (Am) - Chords"
 *   → "Chords". Only at a word boundary ("Rock" leaves "Rocking riff"), and a
 *   name that is nothing but the title says "Tab".
 * - A book's figure letter stands apart: "A - Intro" → A, "Intro".
 */
export function chipLabel(name: string, rowTitle: string): ChipLabel {
  let text = name.trim();
  const title = rowTitle.trim();
  if (title && text.toLowerCase().startsWith(title.toLowerCase())) {
    const rest = text.slice(title.length);
    if (rest.trim() === "") return { letter: null, text: "Tab" };
    if (/^[\s\-–—:|]/.test(rest)) text = rest.replace(SEPARATORS, "");
  }
  const figure = /^([A-Z])\s*[-–—]\s+(\S.*)$/.exec(text);
  return figure ? { letter: figure[1], text: figure[2] } : { letter: null, text };
}
