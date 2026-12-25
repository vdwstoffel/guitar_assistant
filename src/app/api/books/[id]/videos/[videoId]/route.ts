import { NextRequest, NextResponse } from "next/server";
import * as fs from "fs";
import * as path from "path";
import { prisma } from "@/lib/prisma";
import { loadSpeedLinkState, syncLinkedSpeed } from "@/lib/speedLinkSync";
import { storesHandSetSpeed } from "@/lib/speedLinkSyncCore";
import { deleteGpSongsFor } from "@/lib/gp/deleteGpSongs";
import { prismaGpSongRemovalDeps } from "@/lib/gp/gpSongRemovalDeps";

const MUSIC_DIR = process.env.MUSIC_DIR || "./music";

// PATCH - Update playback settings (volume, playback speed, "link speed to
// tabs") and the PDF page. Kept separate from the `update` PUT route, which
// requires a filename and renames the file on disk.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; videoId: string }> }
) {
  try {
    const { videoId } = await params;
    const { volume, playbackSpeed, linkSpeedToTabs, pdfPage } = await request.json();

    if (
      volume === undefined &&
      playbackSpeed === undefined &&
      linkSpeedToTabs === undefined &&
      pdfPage === undefined
    ) {
      return NextResponse.json(
        { error: "No supported fields to update" },
        { status: 400 }
      );
    }

    if (volume !== undefined && volume !== null && (typeof volume !== "number" || volume < 0 || volume > 100)) {
      return NextResponse.json(
        { error: "Volume must be between 0 and 100" },
        { status: 400 }
      );
    }

    if (
      playbackSpeed !== undefined &&
      playbackSpeed !== null &&
      (typeof playbackSpeed !== "number" || playbackSpeed < 10 || playbackSpeed > 200)
    ) {
      return NextResponse.json(
        { error: "Playback speed must be between 10 and 200%" },
        { status: 400 }
      );
    }

    if (linkSpeedToTabs !== undefined && typeof linkSpeedToTabs !== "boolean") {
      return NextResponse.json(
        { error: "linkSpeedToTabs must be true or false" },
        { status: 400 }
      );
    }

    if (
      pdfPage !== undefined &&
      pdfPage !== null &&
      (typeof pdfPage !== "number" || !Number.isInteger(pdfPage) || pdfPage < 1)
    ) {
      return NextResponse.json(
        { error: "pdfPage must be a positive whole number" },
        { status: 400 }
      );
    }

    const data: {
      volume?: number | null;
      playbackSpeed?: number | null;
      linkSpeedToTabs?: boolean;
      pdfPage?: number | null;
    } = {};
    if (volume !== undefined) data.volume = volume === null ? null : Math.round(volume);
    if (playbackSpeed !== undefined) {
      data.playbackSpeed = playbackSpeed === null ? null : Math.round(playbackSpeed);
    }
    if (pdfPage !== undefined) data.pdfPage = pdfPage;
    if (linkSpeedToTabs !== undefined) {
      // Sent with a speed (the speed pill) it is a deliberate, lasting
      // choice: both are stored as sent.
      data.linkSpeedToTabs = linkSpeedToTabs;
    } else if (playbackSpeed !== undefined) {
      // A speed on its own is the player's control. On a linked video with
      // tabs it only lasts until reload, so the stored speed stays the
      // slowest tab's; it never switches the link off — as on
      // /api/tracks/[id]/tempo.
      const state = await loadSpeedLinkState({ kind: "video", id: videoId });
      if (state && !storesHandSetSpeed(state)) delete data.playbackSpeed;
    }

    await prisma.bookVideo.update({ where: { id: videoId }, data });
    // Turning the link on snaps straight to the slowest tab.
    if (linkSpeedToTabs === true) await syncLinkedSpeed({ bookVideoId: videoId });

    const video = await prisma.bookVideo.findUniqueOrThrow({ where: { id: videoId } });
    return NextResponse.json(video);
  } catch (error) {
    console.error("Error updating video playback settings:", error);
    return NextResponse.json(
      { error: "Failed to update video" },
      { status: 500 }
    );
  }
}

// DELETE - Remove video
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; videoId: string }> }
) {
  try {
    const { videoId } = await params;

    // Get video info
    const video = await prisma.bookVideo.findUnique({
      where: { id: videoId },
    });

    if (!video) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    // Delete file from filesystem
    const videoPath = path.join(MUSIC_DIR, video.filePath);
    if (fs.existsSync(videoPath)) {
      try {
        fs.unlinkSync(videoPath);
      } catch (error) {
        console.error("Error deleting video file:", error);
        // Continue with database deletion even if file deletion fails
      }
    }

    // The video's Guitar Pro imports, files and all: the cascade below would
    // take their rows but leave the .gp files behind.
    await deleteGpSongsFor({ bookVideoIds: [videoId] }, prismaGpSongRemovalDeps(MUSIC_DIR));

    // Delete from database
    await prisma.bookVideo.delete({
      where: { id: videoId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting video:", error);
    return NextResponse.json(
      { error: "Failed to delete video" },
      { status: 500 }
    );
  }
}
