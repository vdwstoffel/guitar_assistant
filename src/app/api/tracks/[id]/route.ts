import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import * as path from "path";
import * as fs from "fs";
import NodeID3 from "node-id3";
import { WaveFile } from "wavefile";
import { File as TagFile } from "node-taglib-sharp";
import { advanceAfterCompletion } from "@/lib/bookCursorSync";
import { prismaBookCursorStore } from "@/lib/bookCursorPrisma";

const MUSIC_DIR = process.env.MUSIC_DIR || "./music";

function writeWavMetadata(
  filePath: string,
  metadata: { title?: string; artist?: string; album?: string; trackNumber?: number }
) {
  try {
    const buffer = fs.readFileSync(filePath);
    const wav = new WaveFile(buffer);

    // WAV LIST INFO tags
    if (metadata.title) {
      wav.setTag("INAM", metadata.title); // Title/Name
    }
    if (metadata.artist) {
      wav.setTag("IART", metadata.artist); // Artist
    }
    if (metadata.album) {
      wav.setTag("IPRD", metadata.album); // Product/Album
    }
    if (metadata.trackNumber && metadata.trackNumber > 0) {
      wav.setTag("ITRK", String(metadata.trackNumber)); // Track number
    }

    fs.writeFileSync(filePath, wav.toBuffer());
    return true;
  } catch (err) {
    console.error("Failed to write WAV metadata:", err);
    return false;
  }
}

interface UpdateMetadataBody {
  title: string;
  author: string;
  book: string;
  trackNumber: number;
  pdfPage?: number | null;
  tempo?: number | null;
  timeSignature?: string;
}

interface PatchBody {
  completed?: boolean;
  inProgress?: boolean;
  favorite?: boolean;
  pdfPage?: number | null;
  chapterId?: string | null;
  sortOrder?: number;
  notes?: string | null;
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body: PatchBody = await request.json();

    const data: {
      completed?: boolean;
      completedAt?: Date | null;
      inProgress?: boolean;
      favorite?: boolean;
      pdfPage?: number | null;
      chapterId?: string | null;
      sortOrder?: number;
      notes?: string | null;
    } = {};
    if (body.completed !== undefined) {
      data.completed = body.completed;
      data.completedAt = body.completed ? new Date() : null;
      if (body.completed) data.inProgress = false;
    }
    if (body.inProgress !== undefined) {
      data.inProgress = body.inProgress;
      if (body.inProgress) data.completed = false;
    }
    if (body.favorite !== undefined) {
      data.favorite = body.favorite;
    }
    if (body.pdfPage !== undefined) {
      data.pdfPage = body.pdfPage;
    }
    if (body.chapterId !== undefined) {
      data.chapterId = body.chapterId;
    }
    if (body.sortOrder !== undefined) {
      data.sortOrder = body.sortOrder;
    }
    if (body.notes !== undefined) {
      data.notes = body.notes;
    }

    // One transaction: the track, its linked video, and — when this completes
    // an exercise in a book being worked through — the next one marked in
    // progress (lib/bookCursorSync).
    const updatedTrack = await prisma.$transaction(async (tx) => {
      const track = await tx.track.update({
        where: { id },
        data,
        select: {
          id: true, title: true, trackNumber: true, filePath: true, duration: true,
          bookId: true, chapterId: true, sortOrder: true, pdfPage: true,
          completed: true, inProgress: true, favorite: true, tempo: true,
          timeSignature: true, playbackSpeed: true, linkSpeedToTabs: true,
          volume: true, lufs: true, notes: true, sourceVideoId: true,
        },
      });

      // Sync status to linked video if exists
      if (track.sourceVideoId && (data.completed !== undefined || data.inProgress !== undefined)) {
        const videoData: { completed?: boolean; completedAt?: Date | null; inProgress?: boolean } = {};
        if (data.completed !== undefined) {
          videoData.completed = data.completed;
          videoData.completedAt = data.completed ? new Date() : null;
          if (data.completed) videoData.inProgress = false;
        }
        if (data.inProgress !== undefined) {
          videoData.inProgress = data.inProgress;
          if (data.inProgress) videoData.completed = false;
        }
        // updateMany: a deleted video is no error, and a throw would abort the transaction.
        await tx.bookVideo.updateMany({ where: { id: track.sourceVideoId }, data: videoData });
      }

      if (body.completed === true) {
        await advanceAfterCompletion(prismaBookCursorStore(tx), { kind: "track", id });
      }
      return track;
    });

    return NextResponse.json(updatedTrack);
  } catch (error) {
    console.error("Error updating track:", error);
    return NextResponse.json(
      { error: "Failed to update track" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body: UpdateMetadataBody = await request.json();
    const { title, author: authorName, book: bookName, trackNumber, pdfPage, tempo, timeSignature } = body;

    if (!title?.trim() || !authorName?.trim() || !bookName?.trim()) {
      return NextResponse.json(
        { error: "Title, author, and book are required" },
        { status: 400 }
      );
    }

    // Get existing track
    const existingTrack = await prisma.track.findUnique({
      where: { id },
      include: { book: { include: { author: true } } },
    });

    if (!existingTrack) {
      return NextResponse.json({ error: "Track not found" }, { status: 404 });
    }

    // Write metadata to file
    const filePath = path.resolve(MUSIC_DIR, existingTrack.filePath);
    const ext = path.extname(filePath).toLowerCase();

    if (ext === ".mp3") {
      const tags: NodeID3.Tags = {
        title: title.trim(),
        artist: authorName.trim(),
        album: bookName.trim(),
        trackNumber: trackNumber > 0 ? String(trackNumber) : undefined,
      };

      const success = NodeID3.update(tags, filePath);
      if (!success) {
        console.error("Failed to write ID3 tags to file");
      }
    } else if (ext === ".wav") {
      writeWavMetadata(filePath, {
        title: title.trim(),
        artist: authorName.trim(),
        album: bookName.trim(),
        trackNumber,
      });
    } else if (ext === ".m4a") {
      try {
        const tagFile = TagFile.createFromPath(filePath);
        tagFile.tag.title = title.trim();
        tagFile.tag.performers = [authorName.trim()];
        tagFile.tag.album = bookName.trim();
        if (trackNumber > 0) {
          tagFile.tag.track = trackNumber;
        }
        tagFile.save();
        tagFile.dispose();
      } catch (err) {
        console.error(`Failed to write m4a metadata to ${filePath}:`, err);
      }
    } else {
      // For other file types (flac, ogg, aac), we can only update the database
      console.warn(`Cannot write metadata to ${ext} files, only updating database`);
    }

    // Get or create author
    const authorRecord = await prisma.author.upsert({
      where: { name: authorName.trim() },
      update: {},
      create: { name: authorName.trim() },
    });

    // Get or create book under this author
    const bookRecord = await prisma.book.upsert({
      where: {
        name_authorId: {
          name: bookName.trim(),
          authorId: authorRecord.id,
        },
      },
      update: {},
      create: {
        name: bookName.trim(),
        authorId: authorRecord.id,
      },
    });

    // Update track
    const updatedTrack = await prisma.track.update({
      where: { id },
      data: {
        title: title.trim(),
        trackNumber: trackNumber >= 0 ? trackNumber : 0,
        bookId: bookRecord.id,
        pdfPage: pdfPage !== undefined ? pdfPage : undefined,
        tempo: tempo !== undefined ? tempo : undefined,
        timeSignature: timeSignature !== undefined ? timeSignature : undefined,
      },
      include: {
        book: {
          include: {
            author: true,
          },
        },
        markers: {
          orderBy: { timestamp: "asc" },
        },
        loops: {
          orderBy: { startTime: "asc" },
        },
      },
    });

    // Sync title to linked video if exists
    if (existingTrack.sourceVideoId) {
      await prisma.bookVideo.update({
        where: { id: existingTrack.sourceVideoId },
        data: { title: title.trim() },
      }).catch(() => {}); // Ignore if video was deleted
    }

    // Clean up empty books (no tracks AND no videos AND no PDF) and authors
    await prisma.book.deleteMany({
      where: {
        AND: [
          { tracks: { none: {} } },
          { videos: { none: {} } },
          { pdfPath: null },
        ],
      },
    });
    await prisma.author.deleteMany({
      where: { books: { none: {} } },
    });

    return NextResponse.json({
      track: updatedTrack,
      author: authorRecord,
      book: bookRecord,
    });
  } catch (error) {
    console.error("Error updating track metadata:", error);
    return NextResponse.json(
      { error: "Failed to update metadata" },
      { status: 500 }
    );
  }
}
