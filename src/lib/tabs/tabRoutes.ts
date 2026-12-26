import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clampPlaybackSpeed } from "@/lib/playbackSpeed";
import { syncLinkedSpeed } from "@/lib/speedLinkSync";
import { validateTabOwner } from "@/lib/tabOwner";
import { progressPatchData } from "@/lib/progress";
import { advanceAfterCompletion } from "@/lib/bookCursorSync";
import { prismaBookCursorStore } from "@/lib/bookCursorPrisma";

/**
 * The tab routes' bodies, shared by a lesson track's
 * (`/api/tracks/[id]/tabs…`) and a lesson video's
 * (`/api/books/[id]/videos/[videoId]/tabs…`). The two differ only in which
 * column names the owner, so the routes are thin and cannot drift apart.
 */

export type TabOwnerWhere = { trackId: string } | { bookVideoId: string };

export interface TabCreateBody {
  name?: string;
  alphatex?: string | null;
  tempo?: number;
}

export interface TabUpdateBody {
  name?: string;
  alphatex?: string | null;
  tempo?: number;
  playbackSpeed?: number | null;
  completed?: boolean;
  inProgress?: boolean;
  pdfPage?: number | null;
  /** Tab books: the chapter to list this tab under; must be a chapter of the tab's own book. */
  chapterId?: string | null;
}

/** The request's JSON body, or null when it is not JSON. */
export async function readJsonBody<T>(request: Request): Promise<T | null> {
  return request.json().catch(() => null);
}

const INVALID_BODY = () =>
  NextResponse.json({ error: "Request body must be JSON" }, { status: 400 });

export async function listTabs(owner: TabOwnerWhere): Promise<NextResponse> {
  try {
    const tabs = await prisma.trackTab.findMany({
      where: owner,
      orderBy: { sortOrder: "asc" },
    });
    return NextResponse.json(tabs);
  } catch (error) {
    console.error("Error fetching tabs:", error);
    return NextResponse.json({ error: "Failed to fetch tabs" }, { status: 500 });
  }
}

export async function createTab(owner: TabOwnerWhere, body: TabCreateBody | null): Promise<NextResponse> {
  if (!body) return INVALID_BODY();
  try {
    const { name, alphatex, tempo } = body;
    if (!name) {
      return NextResponse.json({ error: "Missing required field: name" }, { status: 400 });
    }
    const ownerError = validateTabOwner(owner);
    if (ownerError) return NextResponse.json({ error: ownerError }, { status: 400 });

    const lastTab = await prisma.trackTab.findFirst({
      where: owner,
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });

    const tab = await prisma.trackTab.create({
      data: {
        ...owner,
        name,
        alphatex: alphatex ?? null,
        tempo: tempo ?? 120,
        sortOrder: (lastTab?.sortOrder ?? -1) + 1,
      },
    });

    // A new tab starts at normal speed, so it only matters to a linked
    // exercise that had no tabs left to follow.
    await syncLinkedSpeed(owner);

    return NextResponse.json(tab);
  } catch (error) {
    console.error("Error creating tab:", error);
    return NextResponse.json({ error: "Failed to create tab" }, { status: 500 });
  }
}

export async function updateTab(tabId: string, body: TabUpdateBody | null): Promise<NextResponse> {
  if (!body) return INVALID_BODY();
  try {
    const { name, alphatex, tempo, playbackSpeed, pdfPage, chapterId } = body;
    if (typeof chapterId === "string") {
      const [chapter, owner] = await Promise.all([
        prisma.chapter.findUnique({ where: { id: chapterId }, select: { bookId: true } }),
        prisma.trackTab.findUnique({
          where: { id: tabId },
          select: { track: { select: { bookId: true } }, bookVideo: { select: { bookId: true } } },
        }),
      ]);
      const tabBookId = owner?.track?.bookId ?? owner?.bookVideo?.bookId ?? null;
      if (!chapter || chapter.bookId !== tabBookId) {
        return NextResponse.json({ error: "Chapter belongs to another book" }, { status: 400 });
      }
    }
    // One transaction: the tab and — when this completes it in a book worked
    // through from tabs — the next tab marked in progress (lib/bookCursorSync).
    const tab = await prisma.$transaction(async (tx) => {
      const updated = await tx.trackTab.update({
        where: { id: tabId },
        data: {
          ...progressPatchData(body, new Date()),
          ...(pdfPage !== undefined && { pdfPage }),
          ...(chapterId !== undefined && { chapterId }),
          ...(name !== undefined && { name }),
          ...(alphatex !== undefined && { alphatex }),
          ...(tempo !== undefined && { tempo }),
          // Clamp server-side too: the client control clamps, but the route is
          // the actual boundary and a bad value would persist silently.
          ...(playbackSpeed !== undefined && {
            playbackSpeed: playbackSpeed === null ? null : clampPlaybackSpeed(playbackSpeed),
          }),
        },
      });
      if (body.completed === true) {
        await advanceAfterCompletion(prismaBookCursorStore(tx), { kind: "tab", id: tabId });
      }
      return updated;
    });

    // The owner comes from the row, not the URL: the client builds that URL
    // from whichever exercise is open, which need not be this tab's.
    if (playbackSpeed !== undefined) await syncLinkedSpeed(tab);

    return NextResponse.json(tab);
  } catch (error) {
    console.error("Error updating tab:", error);
    return NextResponse.json({ error: "Failed to update tab" }, { status: 500 });
  }
}

export async function deleteTab(tabId: string): Promise<NextResponse> {
  try {
    const deleted = await prisma.trackTab.delete({ where: { id: tabId } });
    // Deleting the slowest tab lets a linked exercise speed up.
    await syncLinkedSpeed(deleted);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting tab:", error);
    return NextResponse.json({ error: "Failed to delete tab" }, { status: 500 });
  }
}
