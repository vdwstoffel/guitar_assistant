import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createTab, listTabs, readJsonBody } from "@/lib/tabs/tabRoutes";

// A lesson video's tabs: the same as a lesson track's (/api/tracks/[id]/tabs),
// keyed on the video instead.

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; videoId: string }> }
) {
  const { videoId: bookVideoId } = await params;
  return listTabs({ bookVideoId });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; videoId: string }> }
) {
  const { id: bookId, videoId: bookVideoId } = await params;
  const video = await prisma.bookVideo.findUnique({
    where: { id: bookVideoId },
    select: { bookId: true },
  });
  if (!video || video.bookId !== bookId) {
    return NextResponse.json({ error: "Video not found" }, { status: 404 });
  }
  return createTab({ bookVideoId }, await readJsonBody(request));
}
