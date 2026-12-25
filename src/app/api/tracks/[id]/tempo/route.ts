import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loadSpeedLinkState, syncLinkedSpeed } from "@/lib/speedLinkSync";
import { storesHandSetSpeed } from "@/lib/speedLinkSyncCore";

interface UpdateTempoBody {
  tempo?: number | null;
  timeSignature?: string;
  playbackSpeed?: number | null;
  volume?: number | null;
  /** Turn "link audio speed to tabs" on or off. */
  linkSpeedToTabs?: boolean;
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body: UpdateTempoBody = await request.json();
    const { tempo, timeSignature, playbackSpeed, volume, linkSpeedToTabs } = body;

    // Validate tempo range if provided
    if (tempo !== null && tempo !== undefined && (tempo < 20 || tempo > 300)) {
      return NextResponse.json(
        { error: "Tempo must be between 20 and 300 BPM" },
        { status: 400 }
      );
    }

    // Validate time signature if provided
    const validTimeSignatures = ["4/4", "3/4", "2/4", "6/8"];
    if (timeSignature && !validTimeSignatures.includes(timeSignature)) {
      return NextResponse.json(
        { error: "Invalid time signature" },
        { status: 400 }
      );
    }

    // Validate playbackSpeed range if provided
    if (playbackSpeed !== null && playbackSpeed !== undefined && (playbackSpeed < 10 || playbackSpeed > 200)) {
      return NextResponse.json(
        { error: "Playback speed must be between 10 and 200%" },
        { status: 400 }
      );
    }

    // Validate volume range if provided
    if (volume !== null && volume !== undefined && (volume < 0 || volume > 100)) {
      return NextResponse.json(
        { error: "Volume must be between 0 and 100" },
        { status: 400 }
      );
    }

    if (linkSpeedToTabs !== undefined && typeof linkSpeedToTabs !== "boolean") {
      return NextResponse.json(
        { error: "linkSpeedToTabs must be true or false" },
        { status: 400 }
      );
    }

    const updateData: {
      tempo?: number | null;
      timeSignature?: string;
      playbackSpeed?: number | null;
      volume?: number | null;
      linkSpeedToTabs?: boolean;
    } = {};
    if (tempo !== undefined) {
      updateData.tempo = tempo;
    }
    if (timeSignature !== undefined) {
      updateData.timeSignature = timeSignature;
    }
    if (playbackSpeed !== undefined) {
      updateData.playbackSpeed = playbackSpeed;
    }
    if (volume !== undefined) {
      updateData.volume = volume;
    }
    if (linkSpeedToTabs !== undefined) {
      // Sent with a speed (the in-progress pill) it is a deliberate, lasting
      // choice: both are stored as sent.
      updateData.linkSpeedToTabs = linkSpeedToTabs;
    } else if (playbackSpeed !== undefined) {
      // A speed on its own is the player's control. On a linked track with
      // tabs it only lasts until reload, so the stored speed stays the
      // slowest tab's; it never switches the link off.
      const state = await loadSpeedLinkState({ kind: "track", id });
      if (state && !storesHandSetSpeed(state)) delete updateData.playbackSpeed;
    }

    await prisma.track.update({ where: { id }, data: updateData });
    // Turning the link on snaps straight to the slowest tab.
    if (linkSpeedToTabs === true) await syncLinkedSpeed({ trackId: id });

    const updatedTrack = await prisma.track.findUniqueOrThrow({
      where: { id },
      include: {
        markers: {
          orderBy: { timestamp: "asc" },
        },
      },
    });

    return NextResponse.json(updatedTrack);
  } catch (error) {
    console.error("Error updating track tempo:", error);
    return NextResponse.json(
      { error: "Failed to update tempo" },
      { status: 500 }
    );
  }
}
