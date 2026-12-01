import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clampPlaybackSpeed } from "@/lib/playbackSpeed";
import { syncLinkedTrackSpeed } from "@/lib/speedLinkSync";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; tabId: string }> }
) {
  try {
    const { tabId } = await params;
    const body = await request.json();
    const { name, alphatex, tempo, playbackSpeed } = body;

    const tab = await prisma.trackTab.update({
      where: { id: tabId },
      data: {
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

    // The track comes from the row, not the URL: the client builds that URL
    // from whichever track is playing, which need not be this tab's.
    if (playbackSpeed !== undefined) await syncLinkedTrackSpeed(tab.trackId);

    return NextResponse.json(tab);
  } catch (error) {
    console.error("Error updating track tab:", error);
    return NextResponse.json(
      { error: "Failed to update tab" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; tabId: string }> }
) {
  try {
    const { tabId } = await params;

    const deleted = await prisma.trackTab.delete({
      where: { id: tabId },
    });
    // Deleting the slowest tab lets a linked track speed up.
    await syncLinkedTrackSpeed(deleted.trackId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting track tab:", error);
    return NextResponse.json(
      { error: "Failed to delete tab" },
      { status: 500 }
    );
  }
}
