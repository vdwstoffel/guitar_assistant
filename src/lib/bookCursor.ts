import { compareTracksInBook, compareVideosInBook } from "@/lib/bookOrder";

/**
 * Where the user is in a book they are working through, without the
 * database — `bookCursorSync.ts` applies these rules, `bookCursorPrisma.ts`
 * plugs Prisma in. Kept Prisma-free so the rules run in host tests.
 *
 * An item is a lesson track, or a lesson video whose audio was never
 * extracted: a video with an extracted track is one exercise, and its track
 * stands for it (the two already keep completed / in-progress in step).
 *
 * In a tab book (`practiseFromTabs`) the items are instead the scored tabs
 * of its tracks: a track gives none of its own. A tab sits in the chapter
 * its own `chapterId` names (never its recording's), in recording order.
 *
 * Lessons may have several items in progress at once — similar exercises
 * are often practised together. Home shows only the first of them ("Now").
 * Nothing here ever plans to clear an in-progress flag: the plans only add
 * one, after the last in-progress item is completed or when a book is
 * started with nothing picked.
 */

export type CursorKind = "track" | "video" | "tab";

export interface CursorRef {
  kind: CursorKind;
  id: string;
}

export interface CursorTab {
  id: string;
  name: string;
  sortOrder: number;
  completed: boolean;
  inProgress: boolean;
  completedAt: Date | string | null;
  /** Tab books: the chapter this exercise is listed under; null = uncategorized. */
  chapterId?: string | null;
}

export interface CursorTrack {
  id: string;
  title: string;
  trackNumber: number;
  completed: boolean;
  inProgress: boolean;
  completedAt: Date | string | null;
  tabs?: CursorTab[];
}

export interface CursorVideo {
  id: string;
  title: string | null;
  filename: string;
  trackNumber: number | null;
  sortOrder: number;
  completed: boolean;
  inProgress: boolean;
  completedAt: Date | string | null;
  extractedTrackId: string | null;
}

/** A book's items; `tracks` and `videos` at the top level are the uncategorized ones. */
export interface CursorBook {
  chapters: { id?: string; sortOrder: number; tracks: CursorTrack[]; videos: CursorVideo[] }[];
  tracks: CursorTrack[];
  videos: CursorVideo[];
  practiseFromTabs?: boolean;
}

export interface CursorItem extends CursorRef {
  title: string;
  completed: boolean;
  inProgress: boolean;
  /** Milliseconds since the epoch; null for items finished before dates were kept. */
  completedAt: number | null;
}

export interface BookPracticeState {
  /** The first in-progress item: what Home shows. */
  now: CursorItem | null;
  /** The last one finished, for revision. */
  revise: CursorItem | null;
  /** Nothing in progress but work left: the item a Start button picks. */
  startTarget: CursorItem | null;
  /** Every item is completed (and there is at least one). */
  complete: boolean;
}

export const sameRef = (a: CursorRef, b: CursorRef) => a.kind === b.kind && a.id === b.id;

const millis = (d: Date | string | null): number | null => (d === null ? null : new Date(d).getTime());

const fromTrack = (t: CursorTrack): CursorItem => ({
  kind: "track", id: t.id, title: t.title,
  completed: t.completed, inProgress: t.inProgress, completedAt: millis(t.completedAt),
});

const fromTab = (t: CursorTab): CursorItem => ({
  kind: "tab", id: t.id, title: t.name,
  completed: t.completed, inProgress: t.inProgress, completedAt: millis(t.completedAt),
});

const fromVideo = (v: CursorVideo): CursorItem => ({
  kind: "video", id: v.id, title: v.title ?? v.filename,
  completed: v.completed, inProgress: v.inProgress, completedAt: millis(v.completedAt),
});

/** One group's items: tracks, then the videos that stand on their own. */
function groupItems(tracks: CursorTrack[], videos: CursorVideo[]): CursorItem[] {
  return [
    ...[...tracks].sort(compareTracksInBook).map(fromTrack),
    ...videos.filter((v) => !v.extractedTrackId).sort(compareVideosInBook).map(fromVideo),
  ];
}

const standaloneVideos = (videos: CursorVideo[]): CursorItem[] =>
  videos.filter((v) => !v.extractedTrackId).sort(compareVideosInBook).map(fromVideo);

/** Tab books: each chapter's own tabs (from every track), its videos, then the uncategorized ones. */
function tabBookItems(book: CursorBook): CursorItem[] {
  const chapters = [...book.chapters].sort((a, b) => a.sortOrder - b.sortOrder);
  const known = new Set(chapters.flatMap((ch) => (ch.id === undefined ? [] : [ch.id])));
  const tracks = [...book.chapters.flatMap((ch) => ch.tracks), ...book.tracks].sort(compareTracksInBook);
  const tabsWhere = (keep: (chapterId: string | null) => boolean): CursorItem[] =>
    tracks.flatMap((tr) =>
      [...(tr.tabs ?? [])].filter((x) => keep(x.chapterId ?? null)).sort((a, b) => a.sortOrder - b.sortOrder).map(fromTab),
    );
  return [
    ...chapters.flatMap((ch) => [
      ...tabsWhere((id) => id !== null && id === ch.id),
      ...standaloneVideos(ch.videos),
    ]),
    ...tabsWhere((id) => id === null || !known.has(id)),
    ...standaloneVideos(book.videos),
  ];
}

/** Every item in the order Lessons lists them: chapters first, then the uncategorized ones. */
export function orderBookItems(book: CursorBook): CursorItem[] {
  if (book.practiseFromTabs === true) return tabBookItems(book);
  return [
    ...[...book.chapters].sort((a, b) => a.sortOrder - b.sortOrder).flatMap((ch) => groupItems(ch.tracks, ch.videos)),
    ...groupItems(book.tracks, book.videos),
  ];
}

/**
 * Turning a book into a tab book: each in-progress track hands its flag to
 * its first unfinished tab, unless one of its tabs is already in progress.
 */
export function planSwitchToTabs(book: CursorBook): CursorRef[] {
  const tracks = [...book.chapters.flatMap((ch) => ch.tracks), ...book.tracks];
  return tracks.flatMap((tr): CursorRef[] => {
    if (!tr.inProgress) return [];
    const tabs = [...(tr.tabs ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
    if (tabs.some((x) => x.inProgress)) return [];
    const first = tabs.find((x) => !x.completed);
    return first ? [{ kind: "tab", id: first.id }] : [];
  });
}

/** The item a ref counts as: a video whose audio was extracted counts as that track. */
export function representativeRef(book: CursorBook, ref: CursorRef): CursorRef {
  if (ref.kind !== "video") return ref; // tracks and tabs stand for themselves
  const video = [...book.videos, ...book.chapters.flatMap((ch) => ch.videos)].find((v) => v.id === ref.id);
  return video?.extractedTrackId ? { kind: "track", id: video.extractedTrackId } : ref;
}

export function nowOf(items: CursorItem[]): CursorItem | null {
  return items.find((i) => i.inProgress) ?? null;
}

export function firstUnfinished(items: CursorItem[]): CursorItem | null {
  return items.find((i) => !i.completed) ?? null;
}

/**
 * The last item finished: the latest completion date. Most items finished
 * before dates were kept have none, so a book with no dated completion
 * falls back to the nearest completed item before Now (or before the first
 * unfinished one), or its last item once it is finished.
 */
export function reviseOf(items: CursorItem[]): CursorItem | null {
  let latest: CursorItem | null = null;
  for (const item of items) {
    if (!item.completed || item.completedAt === null) continue;
    // `>=` so a later item in book order wins a tie.
    if (!latest || item.completedAt >= (latest.completedAt as number)) latest = item;
  }
  if (latest) return latest;

  const anchor = nowOf(items) ?? firstUnfinished(items);
  const before = anchor ? items.slice(0, items.indexOf(anchor)) : items;
  for (let i = before.length - 1; i >= 0; i--) {
    if (before[i].completed) return before[i];
  }
  return null;
}

const ref = (item: CursorItem): CursorRef => ({ kind: item.kind, id: item.id });

/** Starting a book with nothing picked picks its first unfinished item. */
export function planMarkBook(items: CursorItem[]): CursorRef[] {
  if (items.some((i) => i.inProgress)) return [];
  const first = firstUnfinished(items);
  return first ? [ref(first)] : [];
}

/**
 * What to mark after `completed` was completed (`items` already show it
 * completed). Another item still in progress means nothing new: Home moves
 * on to it. Otherwise the next unfinished item after the completed one, or
 * the first unfinished item anywhere (picking up skipped ones).
 */
export function planAfterComplete(items: CursorItem[], completed: CursorRef): CursorRef[] {
  if (items.some((i) => i.inProgress)) return [];
  const index = items.findIndex((i) => sameRef(i, completed));
  const next = (index === -1 ? undefined : items.slice(index + 1).find((i) => !i.completed)) ?? firstUnfinished(items);
  return next ? [ref(next)] : [];
}

export function bookPracticeState(items: CursorItem[]): BookPracticeState {
  const now = nowOf(items);
  const complete = items.length > 0 && items.every((i) => i.completed);
  return {
    now,
    revise: reviseOf(items),
    startTarget: !now && !complete ? firstUnfinished(items) : null,
    complete,
  };
}
