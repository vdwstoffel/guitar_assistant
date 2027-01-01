// The mixer's per-track shape lives beside the code that parses and
// validates it, and is re-exported here so GpSong's consumers have one
// import for the whole song.
export type { TrackMix } from "@/lib/gp/trackMix";
import type { TrackMix } from "@/lib/gp/trackMix";

export interface TrackTab {
  id: string;
  name: string;
  alphatex: string | null;
  tempo: number;
  /** Practice playback speed as a whole percentage (10-200); null = never set. */
  playbackSpeed: number | null;
  sortOrder: number;
  /** Exactly one of these is set: the lesson track or lesson video it belongs to. */
  trackId: string | null;
  bookVideoId: string | null;
  /** Tab books only: the PDF page this tab belongs to. */
  pdfPage?: number | null;
  /** Tab books only: the chapter this tab is listed under (same book as its recording); null = uncategorized. */
  chapterId?: string | null;
  /** Tab books only: progress, kept like Track's. */
  completed?: boolean;
  inProgress?: boolean;
  completedAt?: string | null;
  /** When this tab itself was last played, in every book (Home strikes its chip). Never its track's or video's play. */
  lastPlayedAt?: string | null;
}

export interface Marker {
  id: string;
  name: string;
  timestamp: number;
  trackId: string;
}

export interface SavedLoop {
  id: string;
  name: string;
  startTime: number;
  endTime: number;
  trackId: string;
}

export interface TrackPageFlip {
  id: string;
  timestamp: number;
  pdfPage: number;
  trackId: string;
}

export interface Track {
  id: string;
  title: string;
  trackNumber: number;
  filePath: string;
  duration: number;
  bookId: string;
  chapterId: string | null;
  sortOrder: number;
  pdfPage: number | null;
  markers: Marker[];
  loops: SavedLoop[];
  tabs: TrackTab[];
  pageFlips: TrackPageFlip[];
  completed: boolean;
  inProgress: boolean;
  favorite: boolean;
  tempo: number | null;
  timeSignature: string;
  playbackSpeed: number | null;
  /** Playback speed follows the slowest tab (capped at 100%); see lib/speedLink. */
  linkSpeedToTabs?: boolean;
  volume: number | null;
  lufs: number | null;
  notes: string | null;
  sourceVideoId: string | null;
}

export interface Chapter {
  id: string;
  name: string;
  bookId: string;
  sortOrder: number;
  tracks: Track[];
  videos: BookVideo[];
  createdAt: string;
  updatedAt: string;
}

export interface Book {
  id: string;
  name: string;
  authorId: string;
  pdfPath: string | null;
  inProgress: boolean;
  /** Its tabs are the practice items; recordings and videos are reference. */
  practiseFromTabs?: boolean;
  trackCount: number;
  coverTrackPath: string | null;
  customCoverPath: string | null;
  tracks: Track[];
  videos?: BookVideo[];
  chapters?: Chapter[];
}

export interface Author {
  id: string;
  name: string;
  books: Book[];
}

export type VideoStatus = "pending" | "downloading" | "ready" | "failed";

export interface Video {
  id: string;
  title: string;
  youtubeId: string;
  sortOrder: number;
  category: string | null;
  completed: boolean;
  inProgress: boolean;
  notes: string | null;
  volume: number | null;
  playbackSpeed: number | null;
  localPath: string | null;
  duration: number | null;
  status: VideoStatus;
  errorMessage: string | null;
  createdAt: string;
}

export const VIDEO_CATEGORIES = [
  "Warmup",
  "Backing Track",
  "Play Along",
  "Tutorial",
  "Performance",
  "Exercise"
] as const;

export interface BookVideo {
  id: string;
  filename: string;
  title: string | null;
  filePath: string;
  duration: number | null;
  sortOrder: number;
  trackNumber: number | null;
  pdfPage: number | null;
  completed: boolean;
  inProgress: boolean;
  notes: string | null;
  volume: number | null;
  playbackSpeed: number | null;
  bookId: string;
  chapterId: string | null;
  createdAt: string;
  extractedTrackId: string | null;
  markers?: BookVideoMarker[];
  /** Tabs scored in the canvas editor; imports are GpSongs with bookVideoId. */
  tabs?: TrackTab[];
  /** "Link speed to tabs", as on Track — see lib/speedLink.ts. */
  linkSpeedToTabs?: boolean;
}

export interface BookVideoMarker {
  id: string;
  name: string;
  timestamp: number;
  bookVideoId: string;
}

export interface JamTrackMarker {
  id: string;
  name: string;
  timestamp: number;
  jamTrackId: string;
}

export interface JamTrackLoop {
  id: string;
  name: string;
  startTime: number;
  endTime: number;
  jamTrackId: string;
}

export interface GpSongSection {
  id: string;
  name: string;
  /** Zero-based, inclusive. */
  startBar: number;
  endBar: number;
  sortOrder: number;
  /** Own practice speed, 10-200; null plays at the song's speed. */
  playbackSpeed: number | null;
  /** The part it was made on, an index into trackNames; null = none kept. */
  trackIndex: number | null;
  gpSongId: string;
}

/**
 * A Guitar Pro file imported for practice. Not a JamTrack: it has no audio
 * recording, synthesising every instrument itself, so none of JamTrack's
 * audio fields (duration, lufs, volume) mean anything here.
 */
export interface GpSong {
  id: string;
  title: string;
  artist: string | null;
  filePath: string;
  tempo: number | null;
  /** Parsed from the row's JSON column by the API, never raw JSON here. */
  trackNames: string[];
  /**
   * The mixer's fader, mute and solo per track, index-aligned with
   * trackNames. Always one channel per track: the API fills in the
   * all-audible default for a song whose mix was never set.
   */
  trackMix: TrackMix[];
  barCount: number;
  favorite: boolean;
  completed: boolean;
  inProgress: boolean;
  lastPlayedAt: string | null;
  completedAt: string | null;
  playbackSpeed: number | null;
  lastTrackIndex: number;
  /** The jam track this tab belongs to; null means it stands on its own. */
  jamTrackId: string | null;
  /** The lesson track this tab belongs to; null means it is not on one. */
  trackId: string | null;
  /** The lesson video this tab belongs to; null means it is not on one. */
  bookVideoId: string | null;
  sections: GpSongSection[];
  createdAt: string;
}

export interface JamTrack {
  id: string;
  title: string;
  filePath: string;
  duration: number;
  completed: boolean;
  inProgress: boolean;
  favorite: boolean;
  tempo: number | null;
  timeSignature: string;
  playbackSpeed: number | null;
  volume: number | null;
  lufs: number | null;
  markers: JamTrackMarker[];
  loops: JamTrackLoop[];
  createdAt: string;
}

// Lightweight types for library listing (no tracks/chapters/markers)
export interface BookSummary {
  id: string;
  name: string;
  authorId: string;
  pdfPath: string | null;
  inProgress: boolean;
  trackCount: number;
  videoCount?: number; // Video lessons in the book, for books with no audio
  coverTrackPath: string | null;
  customCoverPath: string | null;
  completedCount?: number; // Number of completed tracks/videos
  totalCount?: number; // Total tracks + videos
  /** A tab book's scored tabs (its practice items); null for other books. */
  tabCount?: number | null;
}

export interface AuthorSummary {
  id: string;
  name: string;
  books: BookSummary[];
}

export interface Recording {
  id: string;
  title: string;
  filePath: string;
  duration: number;
  mimeType: string;
  notes: string | null;
  trackName: string | null;
  trackId: string | null;
  tempo: number | null;
  /** The original as heard while recording, its own file; null when none. */
  originalPath: string | null;
  /** How many ms the take lags the original. */
  syncOffsetMs: number | null;
  createdAt: string;
}

// Search result types (lightweight, only fields returned by /api/search)
export interface SearchResultTrack {
  id: string;
  title: string;
  trackNumber: number;
  bookId: string;
  book: {
    id: string;
    name: string;
    authorId: string;
    pdfPath: string | null;
    author: { id: string; name: string };
  };
}

export interface SearchResultBook {
  id: string;
  name: string;
  authorId: string;
  pdfPath: string | null;
  author: { id: string; name: string };
}

export interface SearchResultJamTrack {
  id: string;
  title: string;
  duration: number;
}

export interface SearchResults {
  tracks: SearchResultTrack[];
  books: SearchResultBook[];
  jamTracks: SearchResultJamTrack[];
}

/** A key + scale a fretboard song can be played over, e.g. A + "Minor Pentatonic". */
export interface SongTag {
  rootNote: string;
  scaleType: string;
}

/**
 * A song on the fretboard's list: either a YouTube download or a lesson track
 * from a book. Book songs take their title, audio, duration and volume from
 * the lesson track, so they stay in step with Lessons.
 */
export interface BackingTrack {
  id: string;
  source: "youtube" | "book";
  title: string;
  youtubeUrl: string | null;
  videoId: string | null;
  thumbnailUrl: string | null;
  /** Relative to MUSIC_DIR. Null when a YouTube download is missing. */
  audioPath: string | null;
  duration: number | null;
  /** Whole percentage 0-100; null = never set. */
  volume: number | null;
  trackId: string | null;
  bookName: string | null;
  /** Sorted, never empty. */
  tags: SongTag[];
  createdAt: string;
  updatedAt: string;
}

// Backwards compatibility aliases (for gradual migration)
export type Song = Track;
export type Album = Book;
export type Artist = Author;

// Songs section: riffs saved from the Write view
export interface RiffPart {
  id: string;
  riffId: string;
  kind: "guitar" | "bass";
  name: string;
  sortOrder: number;
  alphatex: string | null;
  audioPath: string | null;
  audioMime: string | null;
  audioDuration: number | null;
  trimStart: number | null;
  trimEnd: number | null;
  listen: "tab" | "recording";
  level: number;
  muted: boolean;
  soloed: boolean;
  playbackSpeed: number | null;
  /** Quick tab notes as JSON (lib/songwriting/tabSketch); null when empty. */
  sketch: string | null;
}

export interface Riff {
  id: string;
  name: string;
  keyRoot: string;
  scale: string;
  tuning: string;
  /** Null until it is tapped (or typed). */
  tempo: number | null;
  tsNum: number;
  tsDen: number;
  progression: { root: string; quality: string; bars: number }[];
  createdAt: string;
  updatedAt: string;
  parts: RiffPart[];
}

export interface RiffSummary {
  id: string;
  name: string;
  keyRoot: string;
  scale: string;
  tuning: string;
  /** Null until it is tapped (or typed). */
  tempo: number | null;
  tsNum: number;
  tsDen: number;
  createdAt: string;
  updatedAt: string;
  parts: { id: string; kind: string; name: string; hasTab: boolean; hasAudio: boolean }[];
}

export interface SongSectionRiff {
  id: string;
  name: string;
  keyRoot: string;
  scale: string;
  /** Null until it is tapped (or typed). */
  tempo: number | null;
  tsNum: number;
  tsDen: number;
}

export interface SongSection {
  id: string;
  label: string;
  repeats: number;
  sortOrder: number;
  /** null when no riff is chosen, or the riff was deleted */
  riff: SongSectionRiff | null;
}

export interface Composition {
  id: string;
  name: string;
  lyrics: string;
  createdAt: string;
  updatedAt: string;
  sections: SongSection[];
}

export interface SongListItem {
  id: string;
  name: string;
  sectionCount: number;
  updatedAt: string;
}
