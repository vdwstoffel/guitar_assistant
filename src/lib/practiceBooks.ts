import {
  bookPracticeState,
  orderBookItems,
  type CursorItem,
  type CursorKind,
  type CursorTab,
  type CursorTrack,
  type CursorVideo,
} from "@/lib/bookCursor";
import { clampPlaybackSpeed } from "@/lib/playbackSpeed";
import { practiceTabRefs, type PracticeTabRef } from "@/lib/practiceTabs";

/**
 * What Home's list shows for each book being worked through (GET
 * /api/practice-books): its Now and Revise items, or the item a Start button
 * would pick, or that it is complete. The route loads the rows; this turns
 * them into the card, so the shaping is tested without the database.
 */

/** A Now or Revise row: enough to label it, open its tabs, and select it. */
export interface PracticeEntry {
  kind: CursorKind;
  id: string;
  title: string;
  pdfPage: number | null;
  /** The speed its recording or video plays at, in percent (never set → 100). */
  speed: number;
  tabs: PracticeTabRef[];
  lastPracticed: string | null;
  /** A tab entry's recording (its tab plays beside it); null for a track or video. */
  trackId: string | null;
  /** A tab book's exercise: the chapter it is listed under, when it has one. */
  chapter?: string;
}

/** A row's name as Home writes it: a tab book's exercise behind its chapter ("The Left Hand · 3"). */
export function entryLabel(entry: PracticeEntry): string {
  return entry.chapter ? `${entry.chapter} · ${entry.title}` : entry.title;
}

export interface PracticeBookCard {
  id: string;
  name: string;
  authorId: string;
  authorName: string;
  coverTrackPath: string | null;
  customCoverPath: string | null;
  completedCount: number;
  totalCount: number;
  now: PracticeEntry | null;
  revise: PracticeEntry | null;
  startTarget: { kind: CursorKind; id: string; title: string } | null;
  complete: boolean;
}

type ScoredTab = { id: string; name: string; playbackSpeed: number | null; sortOrder: number };
type GpTab = { id: string; title: string; playbackSpeed: number | null; createdAt: Date | string };

/** A scored tab, with what a tab book's Now row shows. */
export interface PracticeSourceTab extends CursorTab {
  playbackSpeed: number | null;
  pdfPage: number | null;
  lastPlayedAt: Date | string | null;
}

export interface PracticeSourceTrack extends CursorTrack {
  pdfPage: number | null;
  playbackSpeed: number | null;
  lastPlayedAt: Date | string | null;
  /** When the video this track's audio came from was last played, if it has one. */
  sourceVideoLastPlayedAt: Date | string | null;
  tabs: PracticeSourceTab[];
  gpTabs: GpTab[];
}

export interface PracticeSourceVideo extends CursorVideo {
  pdfPage: number | null;
  playbackSpeed: number | null;
  lastPlayedAt: Date | string | null;
  tabs: ScoredTab[];
  gpTabs: GpTab[];
}

export interface PracticeSourceBook {
  id: string;
  name: string;
  authorId: string;
  authorName: string;
  coverPath: string | null;
  firstTrackPath: string | null;
  chapters: { id?: string; name?: string; sortOrder: number; tracks: PracticeSourceTrack[]; videos: PracticeSourceVideo[] }[];
  tracks: PracticeSourceTrack[];
  videos: PracticeSourceVideo[];
  practiseFromTabs: boolean;
}

const iso = (d: Date | string | null): string | null => (d === null ? null : new Date(d).toISOString());

/** The later of two play times — a track and the video its audio came from count as one exercise. */
function later(a: Date | string | null, b: Date | string | null): string | null {
  if (a === null || b === null) return iso(a ?? b);
  return new Date(a).getTime() >= new Date(b).getTime() ? iso(a) : iso(b);
}

export function shapePracticeBook(src: PracticeSourceBook): PracticeBookCard {
  const items = orderBookItems(src);
  const state = bookPracticeState(items);

  const tracks = new Map([...src.tracks, ...src.chapters.flatMap((ch) => ch.tracks)].map((t) => [t.id, t]));
  const videos = new Map([...src.videos, ...src.chapters.flatMap((ch) => ch.videos)].map((v) => [v.id, v]));

  const chapterNames = new Map(src.chapters.flatMap((ch) => (ch.id && ch.name ? [[ch.id, ch.name] as const] : [])));
  const tabOwners = new Map<string, { tab: PracticeSourceTab; track: PracticeSourceTrack }>();
  if (src.practiseFromTabs) for (const t of tracks.values()) for (const tab of t.tabs) tabOwners.set(tab.id, { tab, track: t });

  const entry = (item: CursorItem | null): PracticeEntry | null => {
    if (!item) return null;
    if (item.kind === "tab") {
      const { tab, track } = tabOwners.get(item.id)!;
      const chapter = tab.chapterId ? chapterNames.get(tab.chapterId) : undefined;
      return {
        kind: "tab", id: tab.id, title: tab.name, pdfPage: tab.pdfPage ?? track.pdfPage,
        speed: clampPlaybackSpeed(tab.playbackSpeed), tabs: [],
        lastPracticed: iso(tab.lastPlayedAt), trackId: track.id,
        ...(chapter ? { chapter } : {}),
      };
    }
    if (item.kind === "track") {
      const t = tracks.get(item.id)!;
      return {
        kind: "track", id: t.id, title: t.title, pdfPage: t.pdfPage, speed: clampPlaybackSpeed(t.playbackSpeed),
        tabs: practiceTabRefs(t.tabs, t.gpTabs),
        lastPracticed: later(t.lastPlayedAt, t.sourceVideoLastPlayedAt), trackId: null,
      };
    }
    const v = videos.get(item.id)!;
    return {
      kind: "video", id: v.id, title: item.title, pdfPage: v.pdfPage, speed: clampPlaybackSpeed(v.playbackSpeed),
      tabs: practiceTabRefs(v.tabs, v.gpTabs),
      lastPracticed: iso(v.lastPlayedAt), trackId: null,
    };
  };

  return {
    id: src.id,
    name: src.name,
    authorId: src.authorId,
    authorName: src.authorName,
    coverTrackPath: src.firstTrackPath,
    customCoverPath: src.coverPath,
    completedCount: items.filter((i) => i.completed).length,
    totalCount: items.length,
    now: entry(state.now),
    revise: entry(state.revise),
    startTarget: state.startTarget
      ? { kind: state.startTarget.kind, id: state.startTarget.id, title: state.startTarget.title }
      : null,
    complete: state.complete,
  };
}
