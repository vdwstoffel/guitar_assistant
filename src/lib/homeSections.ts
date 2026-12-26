import type { PracticeBookCard } from "@/lib/practiceBooks";
import type { PracticeTabRef } from "@/lib/practiceTabs";

/** One /api/in-progress item: a song, lesson video, jam track or YouTube video. */
export interface PracticeItem {
  trackId: string | null;
  jamTrackId: string | null;
  bookVideoId: string | null;
  videoId: string | null;
  title: string;
  bookName: string | null;
  authorId: string | null;
  bookId: string | null;
  lastPracticed: string | null;
  isRevisit: boolean;
  tabs?: PracticeTabRef[];
}

export type HomeSection =
  | { kind: "book"; book: PracticeBookCard }
  | { kind: "other"; items: PracticeItem[] };

/** In-progress jam tracks and YouTube videos: what belongs to no book. */
export function otherPracticeItems(items: PracticeItem[]): PracticeItem[] {
  return items.filter((i) => !i.isRevisit && !i.bookId);
}

/**
 * The order of Home's list. Still to practise today first, then books with
 * nothing in progress (a Start button, complete, or empty), then what was
 * already practised today. Within each tier the books keep the server's
 * order (shuffled once a day); Other comes last in its tier.
 */
export function rankHomeSections(
  books: PracticeBookCard[],
  other: PracticeItem[],
  isDoneToday: (lastPracticed: string | null) => boolean,
): HomeSection[] {
  const tierOfBook = (b: PracticeBookCard) => (!b.now ? 1 : isDoneToday(b.now.lastPracticed) ? 2 : 0);
  const keyed: { section: HomeSection; tier: number; order: number }[] = books.map((book, index) => ({
    section: { kind: "book", book },
    tier: tierOfBook(book),
    order: index,
  }));
  if (other.length > 0) {
    keyed.push({
      section: { kind: "other", items: other },
      tier: other.some((i) => !isDoneToday(i.lastPracticed)) ? 0 : 2,
      order: Infinity,
    });
  }
  return keyed.sort((a, b) => a.tier - b.tier || a.order - b.order).map((k) => k.section);
}
