import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { isValidYouTubeUrl, extractVideoId, thumbnailUrl } from "@/lib/youtube";
import * as fs from "fs/promises";
import { downloadBackingTrackAudio, backingTrackAudioDir } from "@/lib/backingTrackAudio";
import { ndjsonStreamResponse } from "@/lib/ndjsonStream";
import { parseTags, toBackingTrackDto } from "@/lib/fretboardSongs";
import { BACKING_TRACK_INCLUDE } from "@/lib/backingTrackQuery";
import type { SongTag } from "@/types";

const TITLE_FETCH_TIMEOUT_MS = 30_000;

function execFilePromise(
  command: string,
  args: string[],
  options: { timeout?: number } = {}
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout: options.timeout, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        const enriched = error as Error & { stderr?: string };
        enriched.stderr = stderr;
        reject(enriched);
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

export async function GET() {
  const tracks = await prisma.backingTrack.findMany({
    include: BACKING_TRACK_INCLUDE,
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(tracks.map(toBackingTrackDto));
}

/** Put a lesson track from a book onto the fretboard. Nothing to download. */
async function addBookTrack(trackId: unknown, tags: SongTag[]) {
  if (typeof trackId !== "string" || !trackId) {
    return NextResponse.json({ error: "trackId must be a string" }, { status: 400 });
  }
  const track = await prisma.track.findUnique({ where: { id: trackId }, select: { id: true, title: true } });
  if (!track) return NextResponse.json({ error: "Track not found" }, { status: 404 });

  const alreadyAdded = () =>
    prisma.backingTrack.findUnique({ where: { trackId }, select: { id: true } });
  const existing = await alreadyAdded();
  if (existing) {
    return NextResponse.json(
      { error: "This track is already on the fretboard.", existingId: existing.id },
      { status: 409 }
    );
  }

  try {
    const created = await prisma.backingTrack.create({
      data: { title: track.title, trackId, tags: { create: tags } },
      include: BACKING_TRACK_INCLUDE,
    });
    return NextResponse.json(toBackingTrackDto(created), { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const dup = await alreadyAdded();
      return NextResponse.json(
        { error: "This track is already on the fretboard.", existingId: dup?.id },
        { status: 409 }
      );
    }
    throw err;
  }
}

export async function POST(request: NextRequest) {
  let body: { url?: string; title?: string; trackId?: unknown; tags?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsedTags = parseTags(body.tags);
  if (!parsedTags.ok) {
    return NextResponse.json({ error: parsedTags.error }, { status: 400 });
  }

  if (body.trackId !== undefined) {
    return addBookTrack(body.trackId, parsedTags.tags);
  }

  const { url, title: providedTitle } = body;

  if (!url || typeof url !== "string" || !isValidYouTubeUrl(url)) {
    return NextResponse.json(
      { error: "Invalid YouTube URL. Supported formats: youtube.com/watch, youtu.be, youtube.com/shorts, music.youtube.com" },
      { status: 400 }
    );
  }

  const videoId = extractVideoId(url);
  if (!videoId) {
    return NextResponse.json({ error: "Could not extract video id from URL" }, { status: 400 });
  }

  // Duplicate check first (avoids running yt-dlp only to fail on unique constraint)
  const existing = await prisma.backingTrack.findUnique({ where: { youtubeUrl: url } });
  if (existing) {
    return NextResponse.json(
      { error: "A backing track with this URL already exists.", existingId: existing.id },
      { status: 409 }
    );
  }

  // Resolve title
  let title: string;
  if (providedTitle && typeof providedTitle === "string" && providedTitle.trim()) {
    title = providedTitle.trim();
  } else {
    try {
      const { stdout } = await execFilePromise("yt-dlp", ["--dump-json", url], {
        timeout: TITLE_FETCH_TIMEOUT_MS,
      });
      const metadata = JSON.parse(stdout);
      title = metadata.title || "Untitled";
    } catch (err) {
      const stderrMsg = (err as Error & { stderr?: string }).stderr || "";
      console.error("Error fetching YouTube title:", err);
      console.error("yt-dlp stderr:", stderrMsg);
      return NextResponse.json(
        { error: "Could not fetch video title automatically. Please provide a title.", needsTitle: true },
        { status: 422 }
      );
    }
  }

  // Validation passed — stream the download (progress) and final record as NDJSON.
  const validTitle = title;
  return ndjsonStreamResponse(async (send) => {
    let audioPath: string;
    let duration: number;
    try {
      ({ audioPath, duration } = await downloadBackingTrackAudio(url, validTitle, (p) =>
        send({ type: "progress", percent: p.percent, phase: p.phase }),
      ));
    } catch (err) {
      send({ type: "error", error: err instanceof Error ? err.message : "Download failed" });
      return;
    }

    try {
      const created = await prisma.backingTrack.create({
        data: {
          youtubeUrl: url,
          videoId,
          title: validTitle,
          thumbnailUrl: thumbnailUrl(videoId),
          audioPath,
          duration,
          tags: { create: parsedTags.tags },
        },
        include: BACKING_TRACK_INCLUDE,
      });
      send({ type: "done", track: toBackingTrackDto(created) });
    } catch (err: unknown) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        // Race: another concurrent POST won the unique-constraint race.
        // Clean up the audio folder this request just downloaded to avoid orphans.
        try {
          await fs.rm(backingTrackAudioDir(audioPath), { recursive: true, force: true });
        } catch {
          // best-effort; ignore fs errors
        }
        const dup = await prisma.backingTrack.findUnique({ where: { youtubeUrl: url } });
        send({
          type: "error",
          error: "A backing track with this URL already exists.",
          existingId: dup?.id,
        });
        return;
      }
      send({ type: "error", error: "Failed to save backing track." });
    }
  });
}
