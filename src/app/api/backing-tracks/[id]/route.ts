import { NextRequest, NextResponse } from "next/server";
import * as fs from "fs/promises";
import { prisma } from "@/lib/prisma";
import { backingTrackAudioDir } from "@/lib/backingTrackAudio";
import { clampTrackVolume } from "@/lib/trackVolume";
import { parseTags, toBackingTrackDto } from "@/lib/fretboardSongs";
import { BACKING_TRACK_INCLUDE } from "@/lib/backingTrackQuery";
import type { SongTag } from "@/types";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const track = await prisma.backingTrack.findUnique({ where: { id }, include: BACKING_TRACK_INCLUDE });
  if (!track) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(toBackingTrackDto(track));
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let body: { title?: unknown; tags?: unknown; volume?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const existing = await prisma.backingTrack.findUnique({ where: { id }, select: { trackId: true } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const data: { title?: string; volume?: number | null } = {};
  let tags: SongTag[] | undefined;

  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json({ error: "title must be a non-empty string" }, { status: 400 });
    }
    data.title = body.title.trim();
  }

  if (body.tags !== undefined) {
    const parsed = parseTags(body.tags);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    tags = parsed.tags;
  }

  // Per-track volume (0-100). null clears it back to the default. A book
  // song's level belongs to its lesson track, so Lessons and the fretboard
  // share it; it is saved through /api/tracks/[id]/tempo instead.
  if (body.volume !== undefined) {
    if (existing.trackId) {
      return NextResponse.json({ error: "A book track's volume is saved on the track." }, { status: 400 });
    }
    if (body.volume === null) {
      data.volume = null;
    } else if (typeof body.volume !== "number" || !Number.isFinite(body.volume)) {
      return NextResponse.json({ error: "volume must be a number between 0 and 100, or null" }, { status: 400 });
    } else {
      data.volume = clampTrackVolume(body.volume);
    }
  }

  if (Object.keys(data).length === 0 && !tags) {
    return NextResponse.json({ error: "No updatable fields provided" }, { status: 400 });
  }

  await prisma.$transaction([
    ...(Object.keys(data).length > 0 ? [prisma.backingTrack.update({ where: { id }, data })] : []),
    // The tag list is replaced whole: the editor sends every tag the song keeps.
    ...(tags
      ? [
          prisma.backingTrackTag.deleteMany({ where: { backingTrackId: id } }),
          prisma.backingTrackTag.createMany({ data: tags.map((t) => ({ ...t, backingTrackId: id })) }),
        ]
      : []),
  ]);

  const updated = await prisma.backingTrack.findUniqueOrThrow({ where: { id }, include: BACKING_TRACK_INCLUDE });
  return NextResponse.json(toBackingTrackDto(updated));
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const existing = await prisma.backingTrack.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Only a YouTube song owns files. A book song is just a pointer: removing it
  // from the fretboard must leave the lesson track and its audio alone.
  if (existing.youtubeUrl && existing.audioPath) {
    try {
      await fs.rm(backingTrackAudioDir(existing.audioPath), { recursive: true, force: true });
    } catch {
      // best-effort; ignore fs errors
    }
  }

  await prisma.backingTrack.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
