import type { CursorRef } from "@/lib/bookCursor";
import { entryLabel, type PracticeBookCard, type PracticeEntry } from "@/lib/practiceBooks";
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

/** A book still has practice today: it has a Now, and its Revise or Now isn't played yet. */
export function hasRowsLeftToday(book: PracticeBookCard, isDoneToday: (lastPracticed: string | null) => boolean): boolean {
  return !!book.now && [book.revise, book.now].some((e) => e && !isDoneToday(e.lastPracticed));
}

/**
 * The order of Home's list. Still to practise today — a book's Revise or its
 * Now — first, then books with nothing in progress (a Start button, complete,
 * or empty), then what was already practised today. Within each tier the books keep the server's
 * order (shuffled once a day); Other comes last in its tier.
 */
export function rankHomeSections(
  books: PracticeBookCard[],
  other: PracticeItem[],
  isDoneToday: (lastPracticed: string | null) => boolean,
): HomeSection[] {
  const tierOfBook = (b: PracticeBookCard) => (!b.now ? 1 : hasRowsLeftToday(b, isDoneToday) ? 0 : 2);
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

/**
 * The day's fixed order: books as the server shuffled them for today, then
 * Other. Unlike the list's order, finishing a book doesn't move it down, so
 * Next keeps its place (todayRows over these gives the same rows left, in
 * the same order, as over the ranked list: only played rows move).
 */
export function daySections(books: PracticeBookCard[], other: PracticeItem[]): HomeSection[] {
  const sections: HomeSection[] = books.map((book) => ({ kind: "book", book }));
  return other.length > 0 ? [...sections, { kind: "other", items: other }] : sections;
}

/**
 * One row of today's practice: a book's Revise or Now, or an Other item.
 * The user goes through every book's Revise and Now each day (2026-12-27).
 */
export type TodayRow =
  | { kind: "book"; role: "revise" | "now"; bookId: string; bookName: string; entry: PracticeEntry; played: boolean }
  | { kind: "other"; item: PracticeItem; played: boolean };

/**
 * Today's rows in the list's order: each book with a Now gives its Revise
 * (if any) then its Now; then the Other items. A book with no Now (a Start
 * button, complete, empty) gives nothing. Played = struck through on Home.
 */
export function todayRows(sections: HomeSection[], isDoneToday: (lastPracticed: string | null) => boolean): TodayRow[] {
  return sections.flatMap((section): TodayRow[] => {
    if (section.kind === "other") {
      return section.items.map((item) => ({ kind: "other", item, played: isDoneToday(item.lastPracticed) }));
    }
    const { book } = section;
    if (!book.now) return [];
    const row = (role: "revise" | "now", entry: PracticeEntry): TodayRow => ({
      kind: "book", role, bookId: book.id, bookName: book.name, entry, played: isDoneToday(entry.lastPracticed),
    });
    return book.revise ? [row("revise", book.revise), row("now", book.now)] : [row("now", book.now)];
  });
}

/**
 * Next: the first row not played today after the one on screen, wrapping
 * round — so a row skipped (loaded, not played) comes back only after the
 * rest. With no row of today's on screen, the first not played. An Other
 * item is never on screen (it opens its own page).
 */
export function nextTodayRow(rows: TodayRow[], isOnScreen: (ref: CursorRef) => boolean): TodayRow | null {
  const here = rows.findIndex((r) => r.kind === "book" && isOnScreen({ kind: r.entry.kind, id: r.entry.id }));
  const after = here < 0 ? rows : [...rows.slice(here + 1), ...rows.slice(0, here)];
  return after.find((r) => !r.played) ?? null;
}

/** A row's name: a book row's entry (a tab book's chapter first), an Other item's title. */
export function todayRowLabel(row: TodayRow): string {
  return row.kind === "book" ? entryLabel(row.entry) : row.item.title;
}

/** Opens a row exactly as its row in the list does. */
export function openTodayRow(
  row: TodayRow,
  open: { onSelect(bookId: string, ref: CursorRef): void; onGoToOther(item: PracticeItem): void },
): void {
  if (row.kind === "book") open.onSelect(row.bookId, { kind: row.entry.kind, id: row.entry.id });
  else open.onGoToOther(row.item);
}
