import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tabBookCounts } from "@/lib/tabBook";

export async function GET() {
  try {
    const [authorsRaw, jamTracks] = await Promise.all([
      prisma.author.findMany({
        include: {
          books: {
            orderBy: { name: "asc" },
            include: {
              _count: { select: { tracks: true, videos: true } },
              // Every track of the book, chaptered or not (by bookId).
              tracks: {
                orderBy: { trackNumber: "asc" },
                select: {
                  filePath: true, completed: true, favorite: true, sourceVideoId: true,
                  tabs: { select: { completed: true } },
                },
              },
              videos: {
                select: { completed: true },
              },
              chapters: {
                include: {
                  tracks: {
                    select: { completed: true, sourceVideoId: true },
                  },
                  videos: {
                    select: { completed: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.jamTrack.findMany({
        orderBy: { title: "asc" },
        include: {
          markers: { orderBy: { timestamp: "asc" } },
          loops: { orderBy: { startTime: "asc" } },
        },
      }),
    ]);

    // Transform to lightweight AuthorSummary format
    const authors = authorsRaw.map((author) => ({
      id: author.id,
      name: author.name,
      books: author.books.map((book) => {
        // Collect all tracks (from book and chapters)
        const allTracks = [
          ...book.tracks,
          ...book.chapters.flatMap(ch => ch.tracks),
        ];
        // Collect all videos (from book and chapters)
        const allVideos = [
          ...book.videos,
          ...book.chapters.flatMap(ch => ch.videos),
        ];

        // Exclude tracks that are linked to a video (avoid double-counting)
        const standaloneTracks = allTracks.filter(t => !t.sourceVideoId);
        const completedTracks = standaloneTracks.filter(t => t.completed).length;
        const completedVideos = allVideos.filter(v => v.completed).length;
        // A tab book's items are its tabs (Book.practiseFromTabs): its
        // recordings are reference only.
        const { completedCount, totalCount } = book.practiseFromTabs
          ? tabBookCounts(book.tracks)
          : { completedCount: completedTracks + completedVideos, totalCount: standaloneTracks.length + allVideos.length };

        return {
          id: book.id,
          name: book.name,
          authorId: book.authorId,
          pdfPath: book.pdfPath,
          inProgress: book.inProgress,
          trackCount: book._count.tracks,
          videoCount: book._count.videos,
          coverTrackPath: book.tracks[0]?.filePath ?? null,
          customCoverPath: book.coverPath ?? null,
          completedCount,
          totalCount,
          tabCount: book.practiseFromTabs ? totalCount : null,
        };
      }),
    }));

    return NextResponse.json({
      authors,
      jamTracks,
    });
  } catch (error) {
    console.error("Error fetching library:", error);
    return NextResponse.json(
      { error: "Failed to fetch library" },
      { status: 500 }
    );
  }
}
