import { orderBookItems, type CursorBook, type CursorTab, type CursorTrack } from "@/lib/bookCursor";
import type { Book, Chapter, Marker, Track, TrackTab } from "@/types";

/**
 * A name reduced to the exercise it stands for: "Ex 025", "Example 25"
 * and "25" are all "25". Names that are not an exercise number stay as
 * they are (lower-cased), so "Section 1" never matches "1".
 */
export function exerciseKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/^(?:example|figure|fig\.?|ex\.?)\s+/, "")
    .replace(/\d+/g, (digits) => String(Number(digits)));
}

/** The first marker (by time) for the same exercise as the tab's name. */
export function markerForTab(tabName: string, markers: Marker[]): Marker | null {
  const key = exerciseKey(tabName);
  return [...markers].sort((a, b) => a.timestamp - b.timestamp).find((m) => exerciseKey(m.name) === key) ?? null;
}

export interface TabBookRow {
  tab: TrackTab;
  track: Track;
  page: number | null;
  marker: Marker | null;
}

const cursorTab = (t: TrackTab): CursorTab => ({
  id: t.id, name: t.name, sortOrder: t.sortOrder,
  completed: t.completed ?? false, inProgress: t.inProgress ?? false, completedAt: t.completedAt ?? null,
  chapterId: t.chapterId ?? null,
});

const cursorTrack = (t: Track): CursorTrack => ({
  id: t.id, title: t.title, trackNumber: t.trackNumber,
  completed: t.completed ?? false, inProgress: t.inProgress ?? false, completedAt: null,
  tabs: (t.tabs ?? []).map(cursorTab),
});

/** A tab book's rows, in the order the practice cursor walks them (chapter by chapter). */
export function tabBookRows(book: Book): TabBookRow[] {
  const chapters = book.chapters ?? [];
  const cursorBook: CursorBook = {
    practiseFromTabs: true,
    chapters: chapters.map((ch) => ({ id: ch.id, sortOrder: ch.sortOrder, tracks: ch.tracks.map(cursorTrack), videos: [] })),
    tracks: book.tracks.map(cursorTrack),
    videos: [],
  };
  const owners = [...book.tracks, ...chapters.flatMap((ch) => ch.tracks)];
  const byTab = new Map<string, { tab: TrackTab; track: Track }>();
  for (const track of owners) for (const tab of track.tabs ?? []) byTab.set(tab.id, { tab, track });
  return orderBookItems(cursorBook).flatMap((item) => {
    const found = item.kind === "tab" ? byTab.get(item.id) : undefined;
    if (!found) return [];
    const { tab, track } = found;
    return [{ tab, track, page: tab.pdfPage ?? track.pdfPage ?? null, marker: markerForTab(tab.name, track.markers ?? []) }];
  });
}

export interface TabBookGroup {
  chapter: Chapter | null;
  rows: TabBookRow[];
}

/**
 * A tab book's rows by chapter: every chapter in order, empty ones too, then
 * the uncategorized rows (only when there are some). A tab whose chapter is
 * not one of the book's is uncategorized.
 */
export function tabBookGroups(book: Book): TabBookGroup[] {
  const chapters = [...(book.chapters ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const rows = tabBookRows(book);
  const groups: TabBookGroup[] = chapters.map((chapter) => ({
    chapter,
    rows: rows.filter((r) => r.tab.chapterId === chapter.id),
  }));
  const known = new Set(chapters.map((ch) => ch.id));
  const loose = rows.filter((r) => !r.tab.chapterId || !known.has(r.tab.chapterId));
  return loose.length > 0 ? [...groups, { chapter: null, rows: loose }] : groups;
}

/** A tab book's progress: its tab items completed, out of all of them. Recordings don't count. */
export function tabBookProgress(rows: TabBookRow[]): { completedItems: number; totalItems: number } {
  return { completedItems: rows.filter((r) => r.tab.completed).length, totalItems: rows.length };
}

/**
 * A tab book's count on the library grid, from its tracks as the library
 * reads them: its scored tabs completed, out of all of them — the items
 * its Lessons header counts. Recordings don't count.
 */
export function tabBookCounts(tracks: { tabs: { completed: boolean }[] }[]): { completedCount: number; totalCount: number } {
  const tabs = tracks.flatMap((t) => t.tabs);
  return { completedCount: tabs.filter((t) => t.completed).length, totalCount: tabs.length };
}
