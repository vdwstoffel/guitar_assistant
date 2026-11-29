import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * What the fretboard's "From a book" picker offers. Without `bookId`: every
 * book that has tracks. With it: that book's tracks, each saying whether it is
 * already on the fretboard. Kept separate from /api/library, which carries
 * progress counts and every jam track the picker has no use for.
 */
export async function GET(request: NextRequest) {
  const bookId = request.nextUrl.searchParams.get("bookId");

  if (!bookId) {
    const books = await prisma.book.findMany({
      where: { tracks: { some: {} } },
      select: { id: true, name: true, author: { select: { name: true } } },
      orderBy: [{ author: { name: "asc" } }, { name: "asc" }],
    });
    return NextResponse.json({
      books: books.map((b) => ({ id: b.id, name: b.name, authorName: b.author.name })),
    });
  }

  const book = await prisma.book.findUnique({ where: { id: bookId }, select: { id: true } });
  if (!book) return NextResponse.json({ error: "Book not found" }, { status: 404 });

  const tracks = await prisma.track.findMany({
    where: { bookId },
    orderBy: [{ trackNumber: "asc" }, { title: "asc" }],
    select: { id: true, title: true, fretboardSong: { select: { id: true } } },
  });
  return NextResponse.json({
    tracks: tracks.map((t) => ({ id: t.id, title: t.title, onFretboard: t.fretboardSong !== null })),
  });
}
