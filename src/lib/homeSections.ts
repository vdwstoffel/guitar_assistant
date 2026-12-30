import type { CursorRef } from "@/lib/bookCursor";
import { entryLabel, type PracticeBookCard, type PracticeEntry } from "@/lib/practiceBooks";
import { chipLabel, practiceTabRow, type PracticeTabRef, type PracticeTabRow } from "@/lib/practiceTabs";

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

type IsDoneToday = (lastPracticed: string | null) => boolean;

/** Done for today: the recording (or video, jam track…) played today, and every one of its tabs too. */
function doneToday(lastPracticed: string | null, tabs: PracticeTabRef[], isDoneToday: IsDoneToday): boolean {
  return isDoneToday(lastPracticed) && tabs.every((t) => isDoneToday(t.lastPlayed));
}

/** A book still has practice today: it has a Now, and its Revise or Now — recording or a tab — isn't played yet. */
export function hasRowsLeftToday(book: PracticeBookCard, isDoneToday: IsDoneToday): boolean {
  return !!book.now && [book.revise, book.now].some((e) => e && !doneToday(e.lastPracticed, e.tabs, isDoneToday));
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
      tier: other.some((i) => !doneToday(i.lastPracticed, i.tabs ?? [], isDoneToday)) ? 0 : 2,
      order: Infinity,
    });
  }
  return keyed.sort((a, b) => a.tier - b.tier || a.order - b.order).map((k) => k.section);
}

/**
 * The day's fixed order: books as the server shuffled them for today, then
 * Other. Unlike the list's order, finishing a book doesn't move it down, so
 * Next keeps its place (todayRows over these gives the same rows left, in
 * the same order, as over the ranked list: only rows done today move).
 */
export function daySections(books: PracticeBookCard[], other: PracticeItem[]): HomeSection[] {
  const sections: HomeSection[] = books.map((book) => ({ kind: "book", book }));
  return other.length > 0 ? [...sections, { kind: "other", items: other }] : sections;
}

/**
 * One row of today's practice: a book's Revise or Now, or an Other item.
 * The user goes through every book's Revise and Now each day (2026-12-27),
 * and every tab on them (2026-12-29).
 * - played: the recording/video/jam track was played today (Home strikes the row).
 * - done: played, and every tab on the row too — only then is it off "left today".
 */
export type TodayRow =
  | {
      kind: "book"; role: "revise" | "now"; bookId: string; bookName: string; authorId: string | null;
      entry: PracticeEntry; played: boolean; done: boolean;
    }
  | { kind: "other"; item: PracticeItem; played: boolean; done: boolean };

/** A row's tabs, as its chips show them. */
export function rowTabs(row: TodayRow): PracticeTabRef[] {
  return row.kind === "book" ? row.entry.tabs : (row.item.tabs ?? []);
}

/** A row's title as its chips shorten against it. */
function rowTitle(row: TodayRow): string {
  return row.kind === "book" ? row.entry.title : row.item.title;
}

/**
 * Today's rows in the list's order: each book with a Now gives its Revise
 * (if any) then its Now; then the Other items. A book with no Now (a Start
 * button, complete, empty) gives nothing.
 */
export function todayRows(sections: HomeSection[], isDoneToday: IsDoneToday): TodayRow[] {
  return sections.flatMap((section): TodayRow[] => {
    if (section.kind === "other") {
      return section.items.map((item) => ({
        kind: "other", item, played: isDoneToday(item.lastPracticed), done: doneToday(item.lastPracticed, item.tabs ?? [], isDoneToday),
      }));
    }
    const { book } = section;
    if (!book.now) return [];
    const row = (role: "revise" | "now", entry: PracticeEntry): TodayRow => ({
      kind: "book", role, bookId: book.id, bookName: book.name, authorId: book.authorId, entry,
      played: isDoneToday(entry.lastPracticed), done: doneToday(entry.lastPracticed, entry.tabs, isDoneToday),
    });
    return book.revise ? [row("revise", book.revise), row("now", book.now)] : [row("now", book.now)];
  });
}

/** One thing to play today: a row's recording (tab null) or one of its tabs. */
export interface TodayStep {
  row: TodayRow;
  tab: PracticeTabRef | null;
}

/**
 * Next: the first thing not played today after the one on screen, wrapping
 * round. Each row gives its recording, then its tabs in chip order — so
 * Next finishes a row's tabs before moving on, and anything skipped comes
 * back only after the rest. On screen = the book row loaded (or whose tab
 * is open); `openTabId` says which of its tabs is open, if one is. With
 * nothing of today's on screen, the first thing not played. An Other item
 * is never on screen (it opens its own page).
 */
export function nextTodayStep(
  rows: TodayRow[],
  isOnScreen: (ref: CursorRef) => boolean,
  openTabId: string | null,
  isDoneToday: IsDoneToday,
): TodayStep | null {
  const steps = rows.flatMap((row) => [
    { step: { row, tab: null } as TodayStep, played: row.played },
    ...rowTabs(row).map((tab) => ({ step: { row, tab } as TodayStep, played: isDoneToday(tab.lastPlayed) })),
  ]);
  const hereRow = rows.find((r) => r.kind === "book" && isOnScreen({ kind: r.entry.kind, id: r.entry.id }));
  const hereTab = hereRow && openTabId !== null ? rowTabs(hereRow).find((t) => t.id === openTabId) ?? null : null;
  const here = hereRow ? steps.findIndex(({ step }) => step.row === hereRow && step.tab === hereTab) : -1;
  const after = here < 0 ? steps : [...steps.slice(here + 1), ...steps.slice(0, here)];
  return after.find((s) => !s.played)?.step ?? null;
}

/** A row's name: a book row's entry (a tab book's chapter first), an Other item's title. */
export function todayRowLabel(row: TodayRow): string {
  return row.kind === "book" ? entryLabel(row.entry) : row.item.title;
}

/** What opening one of a row's tabs needs: the tab plus the song it opens into. */
export function todayTabRow(row: TodayRow, tab: PracticeTabRef): PracticeTabRow {
  if (row.kind === "other") return practiceTabRow(row.item, tab);
  const { entry } = row;
  return practiceTabRow(
    {
      trackId: entry.kind === "track" ? entry.id : null,
      jamTrackId: null,
      bookVideoId: entry.kind === "video" ? entry.id : null,
      title: entry.title,
      bookName: row.bookName,
      authorId: row.authorId,
      bookId: row.bookId,
      lastPracticed: entry.lastPracticed,
    },
    tab,
  );
}

/** A step's name for Next: the row's, plus the chip's short label for a tab. */
export function todayStepLabel(step: TodayStep): string {
  const row = todayRowLabel(step.row);
  if (!step.tab) return row;
  const { letter, text } = chipLabel(step.tab.name, rowTitle(step.row));
  return `${row} · ${letter ? `${letter} ` : ""}${text}`;
}

/** Opens a step: a recording as its row in the list does, a tab as its chip does. */
export function openTodayStep(
  step: TodayStep,
  open: { onSelect(bookId: string, ref: CursorRef): void; onGoToOther(item: PracticeItem): void; onGoToTab(row: PracticeTabRow): void },
): void {
  if (step.tab) open.onGoToTab(todayTabRow(step.row, step.tab));
  else openTodayRow(step.row, open);
}

/** Opens a row exactly as its row in the list does. */
export function openTodayRow(
  row: TodayRow,
  open: { onSelect(bookId: string, ref: CursorRef): void; onGoToOther(item: PracticeItem): void },
): void {
  if (row.kind === "book") open.onSelect(row.bookId, { kind: row.entry.kind, id: row.entry.id });
  else open.onGoToOther(row.item);
}
