import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createDailyRandom, shuffleInPlace } from "@/lib/dailyRandom";
import { practiceTabRefs, type PracticeTabRef } from "@/lib/practiceTabs";

/** How many finished tracks get folded back into the practice list. */
const REVISIT_COUNT = 2;
/** The stalest N completed tracks the revisit picks are drawn from. */
const REVISIT_POOL_SIZE = 10;

interface PracticeItem {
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
  /** The song's tabs, listed under it on Home. Empty for anything without any. */
  tabs: PracticeTabRef[];
}

// Enough to order and label a tab; the tab itself loads when it is opened.
const SCORED_TAB_FIELDS = { id: true, name: true, playbackSpeed: true, sortOrder: true, lastPlayedAt: true } as const;
const GP_TAB_FIELDS = { id: true, title: true, playbackSpeed: true, createdAt: true, lastPlayedAt: true } as const;

/**
 * The stalest completed track plus one random pick from the rest of the ten
 * stalest, so there is always a familiar piece in the rotation without it
 * being the same familiar piece every day.
 */
function pickRevisitItems(pool: PracticeItem[], rand: () => number): PracticeItem[] {
  const oldest = pool.slice(0, REVISIT_POOL_SIZE);
  if (oldest.length === 0) return [];

  const picks = [oldest[0]];
  const rest = oldest.slice(1);
  if (rest.length > 0 && picks.length < REVISIT_COUNT) {
    picks.push(rest[Math.floor(rand() * rest.length)]);
  }
  return picks;
}

export async function GET() {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [tracks, jamTracks, bookVideos, videos, completedTracks, completedJamTracks] =
      await Promise.all([
        // A tab book's recordings are reference only (Book.practiseFromTabs:
        // its exercises are its tabs), so neither this list nor the revisit
        // pool below offers them.
        prisma.track.findMany({
          where: { inProgress: true, completed: false, book: { inProgress: true, practiseFromTabs: false } },
          select: {
            id: true,
            title: true,
            bookId: true,
            sourceVideoId: true,
            lastPlayedAt: true,
            book: { select: { name: true, authorId: true } },
            sourceVideo: { select: { lastPlayedAt: true } },
            tabs: { select: SCORED_TAB_FIELDS },
            gpTabs: { select: GP_TAB_FIELDS },
          },
        }),
        prisma.jamTrack.findMany({
          where: { inProgress: true, completed: false },
          select: { id: true, title: true, lastPlayedAt: true, gpSongs: { select: GP_TAB_FIELDS } },
        }),
        prisma.bookVideo.findMany({
          where: {
            inProgress: true,
            completed: false,
            extractedTrack: null,
            book: { inProgress: true },
          },
          select: {
            id: true,
            title: true,
            filename: true,
            bookId: true,
            lastPlayedAt: true,
            book: { select: { name: true, authorId: true } },
            tabs: { select: SCORED_TAB_FIELDS },
            gpTabs: { select: GP_TAB_FIELDS },
          },
        }),
        prisma.video.findMany({
          where: { inProgress: true, completed: false },
          select: { id: true, title: true, lastPlayedAt: true },
        }),
        prisma.track.findMany({
          where: { completed: true, book: { practiseFromTabs: false } },
          select: {
            id: true,
            title: true,
            bookId: true,
            lastPlayedAt: true,
            book: { select: { name: true, authorId: true } },
          },
        }),
        prisma.jamTrack.findMany({
          where: { completed: true },
          select: { id: true, title: true, lastPlayedAt: true },
        }),
      ]);

    const items: PracticeItem[] = [
      ...tracks.map((t) => {
        // Merge lastPlayed from the track and its linked extracted video; take the later.
        const trackLast = t.lastPlayedAt;
        const videoLast = t.sourceVideo?.lastPlayedAt ?? null;
        const lastPlayed =
          trackLast && videoLast
            ? trackLast > videoLast
              ? trackLast
              : videoLast
            : trackLast ?? videoLast ?? null;
        return {
          trackId: t.id, jamTrackId: null, bookVideoId: null, videoId: null,
          title: t.title, bookName: t.book.name, authorId: t.book.authorId, bookId: t.bookId,
          lastPracticed: lastPlayed?.toISOString() ?? null,
          isRevisit: false,
          tabs: practiceTabRefs(t.tabs, t.gpTabs),
        };
      }),
      ...jamTracks.map((jt) => ({
        trackId: null, jamTrackId: jt.id, bookVideoId: null, videoId: null,
        title: jt.title, bookName: null, authorId: null, bookId: null,
        lastPracticed: jt.lastPlayedAt?.toISOString() ?? null,
        isRevisit: false,
        tabs: practiceTabRefs([], jt.gpSongs),
      })),
      ...bookVideos.map((bv) => ({
        trackId: null, jamTrackId: null, bookVideoId: bv.id, videoId: null,
        title: bv.title ?? bv.filename, bookName: bv.book.name, authorId: bv.book.authorId, bookId: bv.bookId,
        lastPracticed: bv.lastPlayedAt?.toISOString() ?? null,
        isRevisit: false,
        tabs: practiceTabRefs(bv.tabs, bv.gpTabs),
      })),
      ...videos.map((v) => ({
        trackId: null, jamTrackId: null, bookVideoId: null, videoId: v.id,
        title: v.title, bookName: null, authorId: null, bookId: null,
        lastPracticed: v.lastPlayedAt?.toISOString() ?? null,
        isRevisit: false,
        tabs: [],
      })),
    ];

    // Completed material, stalest first (never-played to the top), skipping
    // anything already replayed today.
    const revisitPool: PracticeItem[] = [
      ...completedTracks.map((t) => ({
        trackId: t.id, jamTrackId: null, bookVideoId: null, videoId: null,
        title: t.title, bookName: t.book.name, authorId: t.book.authorId, bookId: t.bookId,
        lastPracticed: t.lastPlayedAt?.toISOString() ?? null,
        isRevisit: true,
        tabs: [],
      })),
      ...completedJamTracks.map((jt) => ({
        trackId: null, jamTrackId: jt.id, bookVideoId: null, videoId: null,
        title: jt.title, bookName: null, authorId: null, bookId: null,
        lastPracticed: jt.lastPlayedAt?.toISOString() ?? null,
        isRevisit: true,
        tabs: [],
      })),
    ]
      .filter((it) => !it.lastPracticed || new Date(it.lastPracticed) < startOfToday)
      .sort((a, b) => {
        if (!a.lastPracticed && !b.lastPracticed) return 0;
        if (!a.lastPracticed) return -1;
        if (!b.lastPracticed) return 1;
        return new Date(a.lastPracticed).getTime() - new Date(b.lastPracticed).getTime();
      });

    // Seeded once per day: the picks and the running order hold for the whole
    // day, then shake up tomorrow.
    const rand = createDailyRandom();
    const combined = [...items, ...pickRevisitItems(revisitPool, rand)];
    shuffleInPlace(combined, rand);

    // Not-practiced-today first, practiced-today at the bottom.
    combined.sort((a, b) => {
      const aToday = a.lastPracticed && new Date(a.lastPracticed) >= startOfToday ? 1 : 0;
      const bToday = b.lastPracticed && new Date(b.lastPracticed) >= startOfToday ? 1 : 0;
      return aToday - bToday;
    });

    return NextResponse.json(combined);
  } catch (error) {
    console.error("Error fetching in-progress items:", error);
    return NextResponse.json({ error: "Failed to fetch in-progress items" }, { status: 500 });
  }
}
