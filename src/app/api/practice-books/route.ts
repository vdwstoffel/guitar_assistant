import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createDailyRandom, shuffleInPlace } from "@/lib/dailyRandom";
import { shapePracticeBook } from "@/lib/practiceBooks";

// Enough to order a book's items, label Now and Revise, and list their tabs;
// the full track or video loads when Home selects it.
const TABS = {
  select: {
    id: true, name: true, playbackSpeed: true, sortOrder: true,
    pdfPage: true, completed: true, inProgress: true, completedAt: true, lastPlayedAt: true, chapterId: true,
  },
} as const;
const GP_TABS = { select: { id: true, title: true, playbackSpeed: true, createdAt: true, lastPlayedAt: true } } as const;
const TRACK = {
  id: true, title: true, trackNumber: true, completed: true, inProgress: true, completedAt: true,
  pdfPage: true, playbackSpeed: true, lastPlayedAt: true, filePath: true,
  sourceVideo: { select: { lastPlayedAt: true } },
  tabs: TABS, gpTabs: GP_TABS,
} as const;
const VIDEO = {
  id: true, title: true, filename: true, trackNumber: true, sortOrder: true,
  completed: true, inProgress: true, completedAt: true, pdfPage: true, playbackSpeed: true, lastPlayedAt: true,
  extractedTrack: { select: { id: true } },
  tabs: TABS, gpTabs: GP_TABS,
} as const;

type TrackRow = {
  id: string; title: string; trackNumber: number; completed: boolean; inProgress: boolean; completedAt: Date | null;
  pdfPage: number | null; playbackSpeed: number | null; lastPlayedAt: Date | null; filePath: string;
  sourceVideo: { lastPlayedAt: Date | null } | null;
  tabs: {
    id: string; name: string; playbackSpeed: number | null; sortOrder: number; pdfPage: number | null;
    completed: boolean; inProgress: boolean; completedAt: Date | null; lastPlayedAt: Date | null;
    chapterId: string | null;
  }[];
  gpTabs: { id: string; title: string; playbackSpeed: number | null; createdAt: Date; lastPlayedAt: Date | null }[];
};
type VideoRow = Omit<TrackRow, "trackNumber" | "filePath" | "sourceVideo" | "title"> & {
  title: string | null; filename: string; trackNumber: number | null; sortOrder: number;
  extractedTrack: { id: string } | null;
};

// filePath only picks the cover track; the card does not need it per item.
const toTrack = (row: TrackRow) => {
  const { sourceVideo, ...t } = row;
  return { ...t, sourceVideoLastPlayedAt: sourceVideo?.lastPlayedAt ?? null };
};
const toVideo = ({ extractedTrack, ...v }: VideoRow) => ({ ...v, extractedTrackId: extractedTrack?.id ?? null });

/**
 * GET — every book marked In Progress, as Home's list shows it: Now, Revise,
 * the Start target or "complete" (lib/practiceBooks). Shuffled once a day,
 * like /api/in-progress; Home moves books already practised today down.
 */
export async function GET() {
  try {
    const books = await prisma.book.findMany({
      where: { inProgress: true },
      select: {
        id: true, name: true, authorId: true, coverPath: true, practiseFromTabs: true,
        author: { select: { name: true } },
        tracks: { where: { chapterId: null }, select: TRACK },
        videos: { where: { chapterId: null }, select: VIDEO },
        chapters: { select: { id: true, name: true, sortOrder: true, tracks: { select: TRACK }, videos: { select: VIDEO } } },
      },
    });

    const cards = books.map((b) => {
      const allTracks = [...b.tracks, ...b.chapters.flatMap((ch) => ch.tracks)];
      const firstTrack = allTracks.reduce<TrackRow | null>(
        (first, t) => (!first || t.trackNumber < first.trackNumber ? t : first),
        null,
      );
      return shapePracticeBook({
        id: b.id,
        name: b.name,
        authorId: b.authorId,
        authorName: b.author.name,
        coverPath: b.coverPath,
        practiseFromTabs: b.practiseFromTabs,
        firstTrackPath: firstTrack?.filePath ?? null,
        tracks: b.tracks.map(toTrack),
        videos: b.videos.map(toVideo),
        chapters: b.chapters.map((ch) => ({
          id: ch.id,
          name: ch.name,
          sortOrder: ch.sortOrder,
          tracks: ch.tracks.map(toTrack),
          videos: ch.videos.map(toVideo),
        })),
      });
    });

    shuffleInPlace(cards, createDailyRandom());
    return NextResponse.json(cards);
  } catch (error) {
    console.error("Error fetching practice books:", error);
    return NextResponse.json({ error: "Failed to fetch practice books" }, { status: 500 });
  }
}
