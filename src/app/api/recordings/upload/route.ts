import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import * as fs from "fs/promises";
import * as path from "path";
import { audioExtension } from "@/lib/recordings/mime";
import { parseTempo } from "@/lib/recordings/tempo";
import { RECORDINGS_FOLDER } from "@/lib/musicFolders";
import { originalFileName } from "@/lib/recordings/takeMix";
import { parseSyncOffset } from "@/lib/recordings/syncOffset";

const MUSIC_DIR = process.env.MUSIC_DIR || "./music";

function sanitizeName(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, "_").trim();
}

function timestampSlug(): string {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const originalRaw = formData.get("original");
    const original = originalRaw instanceof File && originalRaw.size > 0 ? originalRaw : null;
    const titleRaw = formData.get("title");
    const durationRaw = formData.get("duration");
    const trackNameRaw = formData.get("trackName");
    const trackIdRaw = formData.get("trackId");
    const tempo = parseTempo(formData.get("tempo"));
    const trackName = trackNameRaw ? sanitizeName(trackNameRaw.toString()) || null : null;
    const trackId = trackIdRaw ? trackIdRaw.toString() : null;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const mimeType = file.type || "audio/webm";
    const duration = durationRaw ? parseFloat(durationRaw.toString()) : 0;
    const ext = audioExtension(mimeType);
    const slug = timestampSlug();
    const fileName = `${slug}${ext}`;
    const title = titleRaw
      ? sanitizeName(titleRaw.toString()) || `Recording ${slug}`
      : trackName || `Recording ${slug}`;

    const musicPath = path.resolve(MUSIC_DIR);
    const recordingsPath = path.join(musicPath, RECORDINGS_FOLDER);
    await fs.mkdir(recordingsPath, { recursive: true });

    const finalPath = path.join(recordingsPath, fileName);
    const relativePath = path.join(RECORDINGS_FOLDER, fileName);

    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(finalPath, buffer);

    // The song as it was heard, kept as its own file beside the take.
    let originalPath: string | null = null;
    if (original) {
      const originalName = originalFileName(fileName);
      await fs.writeFile(
        path.join(recordingsPath, originalName),
        Buffer.from(await original.arrayBuffer()),
      );
      originalPath = path.join(RECORDINGS_FOLDER, originalName);
    }
    const syncOffsetMs = originalPath ? parseSyncOffset(formData.get("syncOffsetMs")) : null;

    const recording = await prisma.recording.create({
      data: {
        title,
        filePath: relativePath,
        duration,
        mimeType,
        trackName,
        trackId,
        tempo,
        originalPath,
        syncOffsetMs,
      },
    });

    return NextResponse.json(recording);
  } catch (error) {
    console.error("Error uploading recording:", error);
    return NextResponse.json(
      { error: "Failed to upload recording" },
      { status: 500 }
    );
  }
}
