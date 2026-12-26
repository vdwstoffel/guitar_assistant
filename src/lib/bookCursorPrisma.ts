import type { Prisma } from "@/generated/prisma/client";
import type { CursorBook, CursorRef } from "@/lib/bookCursor";
import type { BookCursorStore } from "@/lib/bookCursorSync";

/**
 * The Prisma side of lib/bookCursorSync. Routes call it inside
 * `prisma.$transaction(async (tx) => ...)`, so a completion and the item it
 * marks next land together.
 */

const TRACK_FIELDS = {
  id: true, title: true, trackNumber: true, completed: true, inProgress: true, completedAt: true,
  tabs: { select: { id: true, name: true, sortOrder: true, completed: true, inProgress: true, completedAt: true, chapterId: true } },
} as const;

const VIDEO_FIELDS = {
  id: true, title: true, filename: true, trackNumber: true, sortOrder: true,
  completed: true, inProgress: true, completedAt: true,
  extractedTrack: { select: { id: true } },
} as const;

type VideoRow = {
  id: string; title: string | null; filename: string; trackNumber: number | null; sortOrder: number;
  completed: boolean; inProgress: boolean; completedAt: Date | null; extractedTrack: { id: string } | null;
};

const flattenVideo = ({ extractedTrack, ...rest }: VideoRow) => ({ ...rest, extractedTrackId: extractedTrack?.id ?? null });

export function prismaBookCursorStore(db: Prisma.TransactionClient): BookCursorStore {
  const loadBook = async (bookId: string): Promise<{ inProgress: boolean; book: CursorBook } | null> => {
    const row = await db.book.findUnique({
      where: { id: bookId },
      select: {
        inProgress: true,
        practiseFromTabs: true,
        tracks: { where: { chapterId: null }, select: TRACK_FIELDS },
        videos: { where: { chapterId: null }, select: VIDEO_FIELDS },
        chapters: { select: { id: true, sortOrder: true, tracks: { select: TRACK_FIELDS }, videos: { select: VIDEO_FIELDS } } },
      },
    });
    if (!row) return null;
    return {
      inProgress: row.inProgress,
      book: {
        practiseFromTabs: row.practiseFromTabs,
        tracks: row.tracks,
        videos: row.videos.map(flattenVideo),
        chapters: row.chapters.map((ch) => ({ id: ch.id, sortOrder: ch.sortOrder, tracks: ch.tracks, videos: ch.videos.map(flattenVideo) })),
      },
    };
  };

  const bookIdOf = async (ref: CursorRef): Promise<string | null> => {
    if (ref.kind === "tab") {
      const tab = await db.trackTab.findUnique({
        where: { id: ref.id },
        select: { track: { select: { bookId: true } }, bookVideo: { select: { bookId: true } } },
      });
      return tab?.track?.bookId ?? tab?.bookVideo?.bookId ?? null;
    }
    const row = ref.kind === "track"
      ? await db.track.findUnique({ where: { id: ref.id }, select: { bookId: true } })
      : await db.bookVideo.findUnique({ where: { id: ref.id }, select: { bookId: true } });
    return row?.bookId ?? null;
  };

  /**
   * Writes one progress change to an item and to its partner — a track's
   * source video, or a video's extracted track — as the progress routes
   * already keep them in step; a tab has no partner. updateMany for the partner: it may be gone,
   * and a throw would abort the whole transaction.
   */
  const write = async (ref: CursorRef, data: { completed: boolean; inProgress: boolean; completedAt?: Date }) => {
    if (ref.kind === "tab") {
      await db.trackTab.update({ where: { id: ref.id }, data });
    } else if (ref.kind === "track") {
      const track = await db.track.update({ where: { id: ref.id }, data, select: { sourceVideoId: true } });
      if (track.sourceVideoId) await db.bookVideo.updateMany({ where: { id: track.sourceVideoId }, data });
    } else {
      await db.bookVideo.update({ where: { id: ref.id }, data });
      await db.track.updateMany({ where: { sourceVideoId: ref.id }, data });
    }
  };

  return {
    async loadBookOf(ref) {
      const bookId = await bookIdOf(ref);
      if (!bookId) return null;
      const loaded = await loadBook(bookId);
      return loaded ? { bookId, ...loaded } : null;
    },
    loadBook,
    markInProgress: (ref) => write(ref, { inProgress: true, completed: false }),
    markCompleted: (ref) => write(ref, { completed: true, inProgress: false, completedAt: new Date() }),
  };
}
