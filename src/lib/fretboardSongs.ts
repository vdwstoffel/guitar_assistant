// Shared rules for the fretboard's song list, used by both the API routes and
// the mixer. Prisma-free so it can be tested on the host.

import { NOTES, SCALE_FORMULAS } from "@/lib/musicTheory";
import { resolveBackingTrackVolume, resolveTrackVolume } from "@/lib/trackVolume";
import type { BackingTrack, SongTag } from "@/types";

const SCALE_ORDER = Object.keys(SCALE_FORMULAS);

function noteIndex(note: string): number {
  const i = (NOTES as readonly string[]).indexOf(note);
  return i === -1 ? NOTES.length : i;
}

function scaleIndex(scale: string): number {
  const i = SCALE_ORDER.indexOf(scale);
  return i === -1 ? SCALE_ORDER.length : i;
}

/** Note order (C, C#, D …), then the order scales are listed in on the fretboard. */
export function compareTags(a: SongTag, b: SongTag): number {
  return noteIndex(a.rootNote) - noteIndex(b.rootNote) || scaleIndex(a.scaleType) - scaleIndex(b.scaleType);
}

export function sortTags(tags: SongTag[]): SongTag[] {
  return [...tags].sort(compareTags);
}

export type ParsedTags = { ok: true; tags: SongTag[] } | { ok: false; error: string };

/**
 * Validate a request's tag list. A song needs at least one tag, and only keys
 * and scales the fretboard can show are accepted. Repeats are collapsed.
 */
export function parseTags(input: unknown): ParsedTags {
  if (!Array.isArray(input) || input.length === 0) {
    return { ok: false, error: "tags must be a non-empty list of { rootNote, scaleType }" };
  }
  const seen = new Map<string, SongTag>();
  for (const item of input) {
    if (typeof item !== "object" || item === null) {
      return { ok: false, error: "tags must be a non-empty list of { rootNote, scaleType }" };
    }
    const { rootNote, scaleType } = item as Record<string, unknown>;
    if (typeof rootNote !== "string" || !(NOTES as readonly string[]).includes(rootNote)) {
      return { ok: false, error: `Invalid rootNote. Must be one of: ${NOTES.join(", ")}` };
    }
    if (typeof scaleType !== "string" || scaleType === "None" || !Object.hasOwn(SCALE_FORMULAS, scaleType)) {
      return { ok: false, error: "Invalid scaleType." };
    }
    seen.set(`${rootNote}|${scaleType}`, { rootNote, scaleType });
  }
  return { ok: true, tags: sortTags([...seen.values()]) };
}

/** A BackingTrack row as the routes read it (see BACKING_TRACK_INCLUDE). */
export interface BackingTrackRow {
  id: string;
  youtubeUrl: string | null;
  videoId: string | null;
  title: string;
  thumbnailUrl: string | null;
  audioPath: string | null;
  duration: number | null;
  volume: number | null;
  trackId: string | null;
  createdAt: Date;
  updatedAt: Date;
  tags: SongTag[];
  track: {
    title: string;
    filePath: string;
    duration: number;
    volume: number | null;
    book: { name: string };
  } | null;
}

/**
 * The one shape the API returns for both kinds of song. A book song reads its
 * title, audio, length and volume from the lesson track, so a rename or a
 * level set in Lessons shows here too.
 */
export function toBackingTrackDto(row: BackingTrackRow): BackingTrack {
  const { track } = row;
  return {
    id: row.id,
    source: track ? "book" : "youtube",
    title: track ? track.title : row.title,
    youtubeUrl: row.youtubeUrl,
    videoId: row.videoId,
    thumbnailUrl: row.thumbnailUrl,
    audioPath: track ? track.filePath : row.audioPath,
    duration: track ? track.duration : row.duration,
    volume: track ? track.volume : row.volume,
    trackId: row.trackId,
    bookName: track ? track.book.name : null,
    tags: sortTags(row.tags.map(({ rootNote, scaleType }) => ({ rootNote, scaleType }))),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** A URL-safe /api/audio path: each segment encoded, slashes kept. */
export function songAudioUrl(song: Pick<BackingTrack, "audioPath">): string | null {
  if (!song.audioPath) return null;
  return `/api/audio/${song.audioPath.split("/").map(encodeURIComponent).join("/")}`;
}

/**
 * The level to play a song at. A book song uses its lesson track's level and
 * default, so it sounds the same as in Lessons; a YouTube song with no saved
 * level uses the fretboard's shared fallback.
 */
export function songVolume(song: Pick<BackingTrack, "source" | "volume">, fallback: number): number {
  return song.source === "book"
    ? resolveTrackVolume(song.volume)
    : resolveBackingTrackVolume(song.volume, fallback);
}

/** Where a song's volume is saved: on the lesson track for a book song. */
export function volumeSaveUrl(song: Pick<BackingTrack, "source" | "id" | "trackId">): string {
  return song.source === "book" ? `/api/tracks/${song.trackId}/tempo` : `/api/backing-tracks/${song.id}`;
}
