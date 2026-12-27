"use client";

import { useState, useMemo, memo, useEffect, useRef } from "react";
import { AuthorSummary, Book, Track, BookVideo, Chapter } from "@/types";
import ChapterSection from "./ChapterSection";
import VideoRowTabs from "./VideoRowTabs";
import LessonRowTitle from "./LessonRowTitle";
import type { TrackTabRow } from "@/lib/gp/trackTabRows";
import InProgressIndicator from "./InProgressIndicator";
import { formatDuration, formatBookContents } from "@/lib/formatting";
import BookEditModal from "./modals/BookEditModal";
import { getBookCoverUrl } from "@/lib/covers";
import TrackEditModal from "./modals/TrackEditModal";
import VideoEditModal from "./modals/VideoEditModal";
import ChapterEditModal from "./modals/ChapterEditModal";
import NotesModal from "./modals/NotesModal";
import { compareTracksInBook, compareVideosInBook } from "@/lib/bookOrder";
import TabBookList from "./TabBookList";
import TabItemEditModal from "./modals/TabItemEditModal";
import { tabBookGroups, tabBookProgress, type TabBookRow } from "@/lib/tabBook";
import { isToday } from "@/lib/relativeDate";

const playedToday = (lastPlayedAt: string | null) => (lastPlayedAt ? isToday(lastPlayedAt) : false);

/**
 * A tab book's recordings: folded away under "Recordings (N)", for
 * reference. Any other book shows them as they are, with nothing around.
 */
function RecordingsFold({ folded, count, children }: { folded: boolean; count: number; children: React.ReactNode }) {
  if (!folded) return <>{children}</>;
  return (
    <details className="mt-4 group/recordings">
      <summary className="flex items-center gap-2 px-3 py-2 rounded cursor-pointer hover:bg-gray-800 list-none [&::-webkit-details-marker]:hidden">
        <svg className="w-3 h-3 text-gray-500 transition-transform shrink-0 group-open/recordings:rotate-90" fill="currentColor" viewBox="0 0 24 24">
          <path d="M8 5l8 7-8 7V5z" />
        </svg>
        <span className="text-sm font-semibold text-gray-400">Recordings ({count})</span>
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

const BookCover = memo(function BookCover({ book }: { book: Book }) {
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const artUrl = getBookCoverUrl(book);

  if (!artUrl || hasError) {
    return (
      <div className="w-24 h-24 sm:w-32 sm:h-32 shrink-0 bg-gray-700 rounded-lg flex items-center justify-center">
        <svg className="w-10 h-10 sm:w-12 sm:h-12 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
        </svg>
      </div>
    );
  }

  return (
    <div className="relative w-24 h-24 sm:w-32 sm:h-32 shrink-0">
      {!isLoaded && (
        <div className="absolute inset-0 bg-gray-700 rounded-lg flex items-center justify-center">
          <div className="w-6 h-6 border-3 border-gray-600 border-t-gray-400 rounded-full animate-spin"></div>
        </div>
      )}
      <img
        src={artUrl}
        alt={`${book.name} cover`}
        className={`w-full h-full rounded-lg object-cover bg-gray-700 transition-opacity duration-300 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
        loading="lazy"
        onLoad={() => setIsLoaded(true)}
        onError={() => setHasError(true)}
      />
    </div>
  );
});

interface TrackListViewProps {
  author: AuthorSummary;
  book: Book;
  currentTrack: Track | null;
  selectedVideo: BookVideo | null;
  showVideo: boolean;
  onTrackSelect: (track: Track, author: AuthorSummary, book: Book) => void;
  onVideoSelect: (video: BookVideo) => void;
  onToggleVideo: () => void;
  onBack: () => void;
  onBookUpdate?: (bookId: string, bookName: string, authorName: string) => Promise<void>;
  onTrackUpdate?: (trackId: string, title: string, author: string, book: string, trackNumber: number, pdfPage?: number | null, tempo?: number | null, timeSignature?: string, chapterId?: string | null) => Promise<void>;
  onTrackComplete?: (trackId: string, completed: boolean) => Promise<void>;
  onTrackInProgress?: (trackId: string, inProgress: boolean) => Promise<void>;
  onTrackFavorite?: (trackId: string, favorite: boolean) => Promise<void>;
  onBookInProgress?: (bookId: string, inProgress: boolean) => Promise<void>;
  onShowPdf?: (pdfPath: string, page?: number) => void;
  onCoverUpload?: (bookId: string, file: File) => Promise<void>;
  onCoverUploadFromUrl?: (bookId: string, url: string) => Promise<void>;
  onCoverDelete?: (bookId: string) => Promise<void>;
  onBookDelete?: (bookId: string) => Promise<void>;
  onBookResetProgress?: (bookId: string) => Promise<void>;
  onPdfUpload?: (bookId: string, file: File) => Promise<void>;
  onPdfDelete?: (bookId: string) => Promise<void>;
  onPdfConvert?: (bookId: string) => Promise<void>;
  currentPdfPage?: number;
  onAssignPdfPage?: (trackId: string, page: number) => Promise<void>;
  /** Uploads the files one at a time, reporting each one done. */
  onVideoUpload?: (bookId: string, files: File[], onProgress?: (done: number, total: number) => void) => Promise<void>;
  onVideoDelete?: (bookId: string, videoId: string) => Promise<void>;
  onVideoUpdate?: (bookId: string, videoId: string, filename: string, sortOrder: number, title?: string | null, trackNumber?: number | null, pdfPage?: number | null, chapterId?: string | null) => Promise<void>;
  onVideoComplete?: (bookId: string, videoId: string, completed: boolean) => Promise<void>;
  onVideoInProgress?: (bookId: string, videoId: string, inProgress: boolean) => Promise<void>;
  onTrackNotesUpdate?: (trackId: string, notes: string | null) => Promise<void>;
  onVideoNotesUpdate?: (bookId: string, videoId: string, notes: string | null) => Promise<void>;
  onAudioUpload?: (bookId: string, files: FileList) => Promise<void>;
  onLibraryRefresh?: () => Promise<void>;
  onExtractAudio?: (video: BookVideo) => void;
  extractingVideoId?: string | null;
  /** A lesson video's tabs, both kinds, for its row's ♫ menu. */
  videoTabRows?: (video: BookVideo) => TrackTabRow[];
  /** Open a video's Guitar Tabs list (rowId null), or one tab in the practice dock. */
  onVideoTabs?: (video: BookVideo, rowId: string | null) => void;
  /** A lesson track's tabs, both kinds, for the chips on its row. */
  trackTabRows?: (track: Track) => TrackTabRow[];
  /** A track's chip: load the track and open that tab in the practice dock. */
  onTrackTab?: (track: Track, rowId: string) => void;
  /** Switch the book's "Practise from tabs" on or off (from its edit dialog). */
  onBookPractiseFromTabs?: (bookId: string, value: boolean) => Promise<void>;
  /** Tab books (book.practiseFromTabs): the tab opened last, highlighted. */
  activeTabItemId?: string | null;
  /** Tab books: open an exercise's tab with the book at its page. */
  onTabItemOpen?: (row: TabBookRow) => void;
  /** Tab books: play the recording from the exercise's marker. */
  onTabItemListen?: (row: TabBookRow) => void;
  /** Tab books: mark an exercise in progress or complete. */
  onTabItemProgress?: (row: TabBookRow, patch: { completed?: boolean; inProgress?: boolean }) => Promise<void>;
  /** Tab books: give an exercise the page the book is open at. */
  onTabItemAssignPage?: (row: TabBookRow, page: number) => Promise<void>;
  /** Tab books: rename an exercise, set its own page (null: its recording's) and its chapter (null: uncategorized). */
  onTabItemSave?: (row: TabBookRow, name: string, pdfPage: number | null, chapterId: string | null) => Promise<void>;
  /** Tab books: list an exercise under another chapter (null: uncategorized). */
  onTabItemMoveToChapter?: (row: TabBookRow, chapterId: string | null) => Promise<void>;
}

export default memo(function TrackListView({
  author,
  book,
  currentTrack,
  selectedVideo,
  showVideo,
  onTrackSelect,
  onVideoSelect,
  onToggleVideo,
  onBack,
  onBookUpdate,
  onTrackUpdate,
  onTrackComplete,
  onTrackInProgress,
  onTrackFavorite,
  onBookInProgress,
  onShowPdf,
  onCoverUpload,
  onCoverUploadFromUrl,
  onCoverDelete,
  onBookDelete,
  onBookResetProgress,
  onPdfUpload,
  onPdfDelete,
  onPdfConvert,
  currentPdfPage,
  onAssignPdfPage,
  onVideoUpload,
  onVideoDelete,
  onVideoUpdate,
  onVideoComplete,
  onVideoInProgress,
  onTrackNotesUpdate,
  onVideoNotesUpdate,
  onAudioUpload,
  onLibraryRefresh,
  onExtractAudio,
  extractingVideoId,
  videoTabRows,
  onVideoTabs,
  trackTabRows,
  onTrackTab,
  onBookPractiseFromTabs,
  activeTabItemId = null,
  onTabItemOpen,
  onTabItemListen,
  onTabItemProgress,
  onTabItemAssignPage,
  onTabItemSave,
  onTabItemMoveToChapter,
}: TrackListViewProps) {
  const [editingBook, setEditingBook] = useState(false);
  const [editingTabRow, setEditingTabRow] = useState<TabBookRow | null>(null);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [editingVideo, setEditingVideo] = useState<BookVideo | null>(null);
  const [notesTarget, setNotesTarget] = useState<{ type: 'track' | 'bookVideo'; id: string; title: string; notes: string | null } | null>(null);
  const [isConverting, setIsConverting] = useState(false);
  const [mediaTab, setMediaTab] = useState<"audio" | "video">("audio");
  // Videos are large and go up one at a time: "Uploading 3 of 12…" while it runs.
  const [videoUpload, setVideoUpload] = useState<{ done: number; total: number } | null>(null);
  const [uploadMenuOpen, setUploadMenuOpen] = useState(false);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [pdfMenuOpen, setPdfMenuOpen] = useState(false);
  const [trackFilter, setTrackFilter] = useState("");

  // Chapter management state
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set());
  const [uncategorizedExpanded, setUncategorizedExpanded] = useState(() => {
    if (typeof window === "undefined") return false;
    const hasInProgress = (book.tracks ?? []).some(t => t.inProgress);
    // Always expand if there are in-progress tracks, regardless of saved state
    if (hasInProgress) return true;
    const saved = localStorage.getItem(`uncategorized-expanded-${book.id}`);
    if (saved !== null) return saved === "true";
    return false;
  });
  const [showAddChapter, setShowAddChapter] = useState(false);
  const [editingChapter, setEditingChapter] = useState<Chapter | null>(null);
  const [newChapterName, setNewChapterName] = useState("");
  const [isCreatingChapter, setIsCreatingChapter] = useState(false);
  const [chapterFromTrack, setChapterFromTrack] = useState<string>("");
  const [chapterToTrack, setChapterToTrack] = useState<string>("");

  // Load expanded state from localStorage
  useEffect(() => {
    const chapters = book.chapters ?? [];
    const saved = localStorage.getItem(`expanded-chapters-${book.id}`);
    const savedSet = saved ? new Set<string>(JSON.parse(saved)) : null;

    // If we have a saved state with at least one chapter open, use it
    if (savedSet && savedSet.size > 0) {
      setExpandedChapters(savedSet);
      return;
    }

    // Otherwise (no saved state, or all collapsed): expand first in-progress chapter
    const inProgressChapter = chapters.find(ch => ch.tracks.some(t => t.inProgress));
    const defaultChapter = inProgressChapter ?? chapters[0];
    setExpandedChapters(defaultChapter ? new Set([defaultChapter.id]) : new Set());
  }, [book.id, book.chapters]);

  // Auto-expand chapter containing the current track
  useEffect(() => {
    if (!currentTrack || !book.chapters) return;
    const chapter = book.chapters.find(ch => ch.tracks.some(t => t.id === currentTrack.id));
    if (chapter && !expandedChapters.has(chapter.id)) {
      setExpandedChapters(prev => new Set([...prev, chapter.id]));
    }
  }, [currentTrack, book.chapters]);

  // Save expanded state to localStorage
  useEffect(() => {
    localStorage.setItem(
      `expanded-chapters-${book.id}`,
      JSON.stringify(Array.from(expandedChapters))
    );
  }, [expandedChapters, book.id]);

  // Save uncategorized expanded state to localStorage
  useEffect(() => {
    localStorage.setItem(`uncategorized-expanded-${book.id}`, String(uncategorizedExpanded));
  }, [uncategorizedExpanded, book.id]);

  // Determine if the book has both audio tracks and videos (to show tabs)
  const allBookVideos = useMemo(() => {
    const videos = [...(book.videos || [])];
    for (const chapter of book.chapters || []) {
      videos.push(...chapter.videos);
    }
    return videos;
  }, [book.videos, book.chapters]);

  // Compute all tracks in the book (uncategorized + all chapters)
  const allBookTracks = useMemo(() => {
    const tracks = [...(book.tracks || [])];
    for (const chapter of book.chapters || []) {
      tracks.push(...chapter.tracks);
    }
    return tracks;
  }, [book.tracks, book.chapters]);

  // Build lookup maps for linked video <-> track pairs
  const videoBySourceId = useMemo(() => {
    const map = new Map<string, BookVideo>();
    for (const v of allBookVideos) {
      map.set(v.id, v);
    }
    return map;
  }, [allBookVideos]);

  const trackByExtractedId = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of allBookTracks) {
      if (t.sourceVideoId) {
        map.set(t.sourceVideoId, t);
      }
    }
    return map;
  }, [allBookTracks]);

  // A tab book's exercises: its recordings' tabs, in book order, by the tabs' chapters.
  const tabGroups = useMemo(() => (book.practiseFromTabs ? tabBookGroups(book) : []), [book]);
  // Rows show their tabs as chips — but not a tab book's: its tabs are its rows already.
  const tabChips = !book.practiseFromTabs;
  const tabRows = useMemo(() => tabGroups.flatMap((g) => g.rows), [tabGroups]);

  // The chapters listed with the recordings. A tab book's leaves out the ones
  // holding only tabs: they list with the exercises, and would show here empty.
  const recordingChapters = useMemo(
    () =>
      [...(book.chapters ?? [])]
        .filter((ch) => !book.practiseFromTabs || ch.tracks.length > 0 || ch.videos.length > 0)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [book.chapters, book.practiseFromTabs]
  );

  // Calculate book completion progress (a tab book's: its tab items')
  const bookProgress = useMemo(() => {
    const completedTracks = allBookTracks.filter(t => t.completed).length;
    const completedVideos = allBookVideos.filter(v => v.completed).length;
    const totalTracks = allBookTracks.length;
    const totalVideos = allBookVideos.length;
    const { totalItems, completedItems } = book.practiseFromTabs
      ? tabBookProgress(tabRows)
      : { totalItems: totalTracks + totalVideos, completedItems: completedTracks + completedVideos };

    const percentage = totalItems > 0
      ? Math.round((completedItems / totalItems) * 100)
      : 0;

    return {
      completedTracks,
      totalTracks,
      completedVideos,
      totalVideos,
      totalItems,
      completedItems,
      percentage
    };
  }, [allBookTracks, allBookVideos, book.practiseFromTabs, tabRows]);

  const hasMediaTabs = allBookTracks.length > 0 && allBookVideos.length > 0;
  const mediaFilter = hasMediaTabs ? mediaTab : undefined;

  // Compute tracks matching the from/to range for chapter creation
  const matchingTrackIds = useMemo(() => {
    const from = chapterFromTrack ? parseInt(chapterFromTrack, 10) : null;
    const to = chapterToTrack ? parseInt(chapterToTrack, 10) : null;
    if (from === null && to === null) return [];
    if (from !== null && isNaN(from)) return [];
    if (to !== null && isNaN(to)) return [];
    const low = from ?? to!;
    const high = to ?? from!;
    return allBookTracks
      .filter((t) => t.trackNumber >= low && t.trackNumber <= high)
      .map((t) => t.id);
  }, [allBookTracks, chapterFromTrack, chapterToTrack]);

  // Compute videos matching the from/to range for chapter creation
  const matchingVideoIds = useMemo(() => {
    const from = chapterFromTrack ? parseInt(chapterFromTrack, 10) : null;
    const to = chapterToTrack ? parseInt(chapterToTrack, 10) : null;
    if (from === null && to === null) return [];
    if (from !== null && isNaN(from)) return [];
    if (to !== null && isNaN(to)) return [];
    const low = from ?? to!;
    const high = to ?? from!;
    return allBookVideos
      .filter((v) => v.trackNumber && v.trackNumber >= low && v.trackNumber <= high)
      .map((v) => v.id);
  }, [allBookVideos, chapterFromTrack, chapterToTrack]);


  const toggleChapterExpanded = (chapterId: string) => {
    setExpandedChapters(prev => {
      if (prev.has(chapterId)) {
        return new Set();
      }
      return new Set([chapterId]);
    });
  };

  const handleCreateChapter = async () => {
    if (!newChapterName.trim()) return;
    setIsCreatingChapter(true);
    try {
      const payload: { name: string; trackIds?: string[]; videoIds?: string[] } = {
        name: newChapterName.trim(),
      };
      if (matchingTrackIds.length > 0) {
        payload.trackIds = matchingTrackIds;
      }
      if (matchingVideoIds.length > 0) {
        payload.videoIds = matchingVideoIds;
      }

      const res = await fetch(`/api/books/${book.id}/chapters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("Failed to create chapter");

      setNewChapterName("");
      setChapterFromTrack("");
      setChapterToTrack("");
      setShowAddChapter(false);
      await onLibraryRefresh?.();
    } catch (error) {
      console.error("Failed to create chapter:", error);
      alert("Failed to create chapter");
    } finally {
      setIsCreatingChapter(false);
    }
  };

  const handleEditChapter = async (chapterId: string, newName: string) => {
    if (!newName.trim()) return;
    try {
      const res = await fetch(`/api/chapters/${chapterId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim() }),
      });

      if (!res.ok) throw new Error("Failed to update chapter");

      setEditingChapter(null);
      await onLibraryRefresh?.();
    } catch (error) {
      console.error("Failed to update chapter:", error);
      alert("Failed to update chapter");
    }
  };

  const handleAssignToChapter = async (
    itemType: "track" | "video",
    itemId: string,
    chapterId: string | null
  ) => {
    try {
      if (itemType === "track") {
        const res = await fetch(`/api/tracks/${itemId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chapterId }),
        });
        if (!res.ok) throw new Error("Failed to assign track to chapter");
      } else {
        const video = allBookVideos.find((v) => v.id === itemId);
        if (!video) return;
        const res = await fetch(`/api/books/${book.id}/videos/${itemId}/update`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: video.filename,
            sortOrder: video.sortOrder,
            title: video.title,
            trackNumber: video.trackNumber,
            pdfPage: video.pdfPage,
            chapterId,
          }),
        });
        if (!res.ok) throw new Error("Failed to assign video to chapter");
      }
      if (chapterId) {
        setExpandedChapters(new Set([chapterId]));
      } else {
        setUncategorizedExpanded(true);
      }
      await onLibraryRefresh?.();
    } catch (error) {
      console.error("Failed to assign chapter:", error);
      alert("Failed to move item to chapter");
    }
  };

  const [uncategorizedDragOver, setUncategorizedDragOver] = useState(false);

  const handleUncategorizedDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes("application/x-guitar-item")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (!uncategorizedDragOver) setUncategorizedDragOver(true);
  };

  const handleUncategorizedDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setUncategorizedDragOver(false);
  };

  const handleUncategorizedDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setUncategorizedDragOver(false);
    try {
      const raw = e.dataTransfer.getData("application/x-guitar-item");
      if (!raw) return;
      const { type, id } = JSON.parse(raw) as { type: "track" | "video"; id: string };
      await handleAssignToChapter(type, id, null);
    } catch (err) {
      console.error("Drop failed:", err);
    }
  };

  const handleDeleteChapter = async (chapterId: string) => {
    try {
      const res = await fetch(`/api/chapters/${chapterId}`, {
        method: "DELETE",
      });

      if (!res.ok) throw new Error("Failed to delete chapter");

      await onLibraryRefresh?.();
    } catch (error) {
      console.error("Failed to delete chapter:", error);
      throw error;
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-gray-900 p-6">
      {/* Book Edit Modal */}
      {editingBook && onBookUpdate && (
        <BookEditModal
          book={book}
          authorName={author.name}
          onClose={() => setEditingBook(false)}
          onSave={onBookUpdate}
          onCoverUpload={onCoverUpload}
          onCoverUploadFromUrl={onCoverUploadFromUrl}
          onCoverDelete={onCoverDelete}
          onDelete={onBookDelete}
          onResetProgress={onBookResetProgress}
          onPractiseFromTabsChange={onBookPractiseFromTabs ? (value) => onBookPractiseFromTabs(book.id, value) : undefined}
        />
      )}

      {/* Tab Item Edit Modal */}
      {editingTabRow && onTabItemSave && (
        <TabItemEditModal
          row={editingTabRow}
          chapters={book.chapters || []}
          onClose={() => setEditingTabRow(null)}
          onSave={(name, pdfPage, chapterId) => onTabItemSave(editingTabRow, name, pdfPage, chapterId)}
        />
      )}

      {/* Track Edit Modal */}
      {editingTrack && onTrackUpdate && (
        <TrackEditModal
          track={editingTrack}
          authorName={author.name}
          bookName={book.name}
          bookHasPdf={!!book.pdfPath}
          chapters={book.chapters || []}
          onClose={() => setEditingTrack(null)}
          onSave={onTrackUpdate}
        />
      )}

      {/* Video Edit Modal */}
      {editingVideo && onVideoUpdate && (
        <VideoEditModal
          video={editingVideo}
          bookHasPdf={!!book.pdfPath}
          chapters={book.chapters || []}
          onClose={() => setEditingVideo(null)}
          onSave={async (videoId, filename, sortOrder, title, trackNumber, pdfPage, chapterId) => {
            await onVideoUpdate(book.id, videoId, filename, sortOrder, title, trackNumber, pdfPage, chapterId);
          }}
          onDelete={onVideoDelete ? async (videoId) => {
            await onVideoDelete(book.id, videoId);
          } : undefined}
          // Live map, not the dialog's snapshot: it hides the button as soon
          // as the extracted track shows up in the book.
          onExtractAudio={onExtractAudio && !trackByExtractedId.has(editingVideo.id)
            ? () => onExtractAudio(editingVideo)
            : undefined}
          extracting={extractingVideoId === editingVideo.id}
          extractBusy={!!extractingVideoId && extractingVideoId !== editingVideo.id}
        />
      )}

      {/* Chapter Edit Modal */}
      {editingChapter && (
        <ChapterEditModal
          chapter={editingChapter}
          onClose={() => setEditingChapter(null)}
          onSave={handleEditChapter}
        />
      )}

      {/* Add Chapter Modal */}
      {showAddChapter && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-lg p-6 w-full max-w-md mx-4 shadow-xl">
            <h3 className="text-lg font-semibold mb-4 text-white">Add New Chapter</h3>
            <div>
              <label className="block text-sm text-gray-400 mb-1">Chapter Name</label>
              <input
                type="text"
                value={newChapterName}
                onChange={(e) => setNewChapterName(e.target.value)}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-purple-500"
                placeholder="e.g., Chapter 1: Basic Techniques"
                autoFocus
                onKeyDown={(e) => e.key === "Enter" && handleCreateChapter()}
              />
            </div>
            <div className="mt-4">
              <label className="block text-sm text-gray-400 mb-1">Include Tracks (optional)</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={chapterFromTrack}
                  onChange={(e) => setChapterFromTrack(e.target.value)}
                  className="w-24 px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-purple-500"
                  placeholder="From #"
                  min={1}
                />
                <span className="text-gray-400">to</span>
                <input
                  type="number"
                  value={chapterToTrack}
                  onChange={(e) => setChapterToTrack(e.target.value)}
                  className="w-24 px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-purple-500"
                  placeholder="To #"
                  min={1}
                />
              </div>
              {(matchingTrackIds.length > 0 || matchingVideoIds.length > 0) && (
                <p className="text-sm text-purple-400 mt-1">
                  {matchingTrackIds.length > 0 && `${matchingTrackIds.length} track${matchingTrackIds.length !== 1 ? "s" : ""}`}
                  {matchingTrackIds.length > 0 && matchingVideoIds.length > 0 && " and "}
                  {matchingVideoIds.length > 0 && `${matchingVideoIds.length} video${matchingVideoIds.length !== 1 ? "s" : ""}`}
                  {" will be added"}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => {
                  setShowAddChapter(false);
                  setNewChapterName("");
                  setChapterFromTrack("");
                  setChapterToTrack("");
                }}
                disabled={isCreatingChapter}
                className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateChapter}
                disabled={isCreatingChapter || !newChapterName.trim()}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded font-medium transition-colors text-white"
              >
                {isCreatingChapter ? "Creating..." : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Back Button */}
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-gray-400 hover:text-white mb-4 transition-colors"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Back to books
      </button>

      {/* Book Header - Stack on mobile, side-by-side on sm+ */}
      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 mb-6">
        <BookCover book={book} />
        <div className="flex flex-col justify-center text-center sm:text-left flex-1">
          <div className="flex items-center justify-center sm:justify-start gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-white">{book.name}</h1>
            {onBookInProgress && (
              <button
                onClick={() => onBookInProgress(book.id, !book.inProgress)}
                className={`p-1 rounded transition-colors ${
                  book.inProgress
                    ? "text-yellow-400 hover:text-yellow-300 bg-yellow-400/10"
                    : "text-gray-400 hover:text-yellow-400 hover:bg-gray-700"
                }`}
                title={book.inProgress ? "Remove from In Progress" : "Add to In Progress"}
              >
                <svg className="w-4 h-4" fill={book.inProgress ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>
            )}
            {onBookUpdate && (
              <button
                onClick={() => setEditingBook(true)}
                className="p-1 text-gray-400 hover:text-white hover:bg-gray-700 rounded transition-colors"
                title="Edit book info"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
              </button>
            )}
          </div>
          <p className="text-sm sm:text-base text-gray-400">{author.name}</p>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">
            {formatBookContents(book.trackCount, bookProgress.totalVideos, book.pdfPath, book.practiseFromTabs ? tabRows.length : null)}
          </p>

          {/* Book Progress - Show if there are any tracks or videos */}
          {bookProgress.totalItems > 0 && (
            <div className="mt-2 space-y-1">
              {/* Progress Bar */}
              <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
                <div
                  className="h-full bg-green-500 rounded-full transition-all duration-300"
                  style={{ width: `${bookProgress.percentage}%` }}
                />
              </div>

              {/* Progress Text */}
              <div className="flex items-center justify-between text-xs sm:text-sm text-gray-400">
                <span>
                  {bookProgress.completedItems} of {bookProgress.totalItems} completed
                </span>
                <span className="font-medium text-green-400">
                  {bookProgress.percentage}%
                </span>
              </div>

              {/* Detailed breakdown if both tracks and videos exist */}
              {!book.practiseFromTabs && bookProgress.totalTracks > 0 && bookProgress.totalVideos > 0 && (
                <div className="text-xs text-gray-500">
                  {bookProgress.completedTracks}/{bookProgress.totalTracks} tracks · {bookProgress.completedVideos}/{bookProgress.totalVideos} videos
                </div>
              )}
            </div>
          )}

          {/* PDF controls */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-2">
            {book.pdfPath ? (
              <>
                {/* Books with videos switch with the Book | Video tabs over
                    the book pane instead. */}
                {allBookVideos.length === 0 && (
                <button
                  onClick={() => {
                    if (selectedVideo) {
                      // Toggle between video and PDF when a video is selected
                      onToggleVideo();
                    } else {
                      // Just show PDF when no video is selected
                      onShowPdf?.(book.pdfPath!);
                    }
                  }}
                  className="flex items-center gap-1 px-2 py-1 bg-blue-600 hover:bg-blue-700 rounded text-xs text-white"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {showVideo ? (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    )}
                  </svg>
                  {showVideo ? "View PDF" : (selectedVideo ? "View Video" : "View PDF")}
                </button>
                )}
                {(onPdfConvert || onPdfDelete) && (
                  <div className="relative">
                    <button
                      onClick={() => setPdfMenuOpen(v => !v)}
                      onBlur={() => setTimeout(() => setPdfMenuOpen(false), 150)}
                      className="p-1 text-gray-400 hover:text-white hover:bg-gray-700 rounded transition-colors"
                      title="PDF actions"
                      aria-haspopup="menu"
                      aria-expanded={pdfMenuOpen}
                    >
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                        <circle cx="5" cy="12" r="1.75" />
                        <circle cx="12" cy="12" r="1.75" />
                        <circle cx="19" cy="12" r="1.75" />
                      </svg>
                    </button>
                    {pdfMenuOpen && (
                      <div
                        role="menu"
                        className="absolute left-0 top-full mt-1 z-10 min-w-35 bg-gray-800 border border-gray-700 rounded-md shadow-lg py-1"
                      >
                        {onPdfConvert && (
                          <button
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={async () => {
                              setPdfMenuOpen(false);
                              setIsConverting(true);
                              try {
                                await onPdfConvert(book.id);
                              } finally {
                                setIsConverting(false);
                              }
                            }}
                            disabled={isConverting}
                            className="w-full text-left px-3 py-1.5 text-xs text-gray-200 hover:bg-gray-700 disabled:text-gray-500"
                          >
                            {isConverting ? "Converting..." : "Fix PDF"}
                          </button>
                        )}
                        {onPdfDelete && (
                          <button
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setPdfMenuOpen(false);
                              onPdfDelete(book.id);
                            }}
                            className="w-full text-left px-3 py-1.5 text-xs text-red-400 hover:bg-gray-700"
                          >
                            Remove PDF
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : onPdfUpload && (
              <label className="flex items-center gap-1 px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded text-xs text-gray-300 cursor-pointer">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                Add PDF
                <input
                  type="file"
                  accept=".pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onPdfUpload(book.id, file);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
          </div>

        </div>
      </div>

      {/* Audio/Video Tab Bar */}
      {hasMediaTabs && (
        <div className="flex gap-1 mb-4 bg-gray-800 rounded-lg p-1">
          <button
            onClick={() => setMediaTab("audio")}
            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
              mediaTab === "audio"
                ? "bg-green-600 text-white"
                : "text-gray-400 hover:text-white hover:bg-gray-700"
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
            </svg>
            Audio
          </button>
          <button
            onClick={() => setMediaTab("video")}
            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
              mediaTab === "video"
                ? "bg-blue-600 text-white"
                : "text-gray-400 hover:text-white hover:bg-gray-700"
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            Video
          </button>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-2 mb-4">
        {/* One Upload button on every book; its menu picks audio or video.
            The file inputs live outside the menu so they stay mounted while
            the picker is open (the menu closes as it opens). */}
        {(onAudioUpload || onVideoUpload) && (
          <div className="relative">
            <button
              onClick={() => setUploadMenuOpen(v => !v)}
              onBlur={() => setTimeout(() => setUploadMenuOpen(false), 150)}
              disabled={videoUpload !== null}
              aria-haspopup="menu"
              aria-expanded={uploadMenuOpen}
              className={`flex items-center gap-2 px-3 py-2 rounded text-white transition-colors ${
                videoUpload ? "bg-green-800 cursor-wait" : "bg-green-600 hover:bg-green-700"
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              {videoUpload ? `Uploading ${Math.min(videoUpload.done + 1, videoUpload.total)} of ${videoUpload.total}…` : "Upload"}
              {!videoUpload && (
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              )}
            </button>
            {uploadMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full mt-1 z-10 min-w-35 bg-gray-800 border border-gray-700 rounded-md shadow-lg py-1"
              >
                {onAudioUpload && (
                  <button
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setUploadMenuOpen(false);
                      audioInputRef.current?.click();
                    }}
                    className="w-full text-left px-3 py-1.5 text-sm text-gray-200 hover:bg-gray-700"
                  >
                    Audio
                  </button>
                )}
                {onVideoUpload && (
                  <button
                    role="menuitem"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setUploadMenuOpen(false);
                      videoInputRef.current?.click();
                    }}
                    className="w-full text-left px-3 py-1.5 text-sm text-gray-200 hover:bg-gray-700"
                  >
                    Video
                  </button>
                )}
              </div>
            )}
            {onAudioUpload && (
              <input
                ref={audioInputRef}
                type="file"
                multiple
                accept=".mp3,.flac,.wav,.ogg,.m4a,.aac"
                className="hidden"
                aria-label="Upload audio files"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onAudioUpload(book.id, e.target.files);
                  }
                  e.target.value = '';
                }}
              />
            )}
            {onVideoUpload && (
              <input
                ref={videoInputRef}
                type="file"
                multiple
                accept=".mp4,.mov,.webm,.m4v"
                className="hidden"
                aria-label="Upload video files"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  if (files.length === 0) return;
                  setVideoUpload({ done: 0, total: files.length });
                  onVideoUpload(book.id, files, (done, total) => setVideoUpload({ done, total }))
                    .finally(() => setVideoUpload(null));
                }}
              />
            )}
          </div>
        )}
        <button
          onClick={() => setShowAddChapter(true)}
          className="flex items-center gap-2 px-3 py-2 bg-purple-600 hover:bg-purple-700 rounded text-white transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Chapter
        </button>
      </div>

      {/* Search filter */}
      {(allBookTracks.length > 0 || allBookVideos.length > 0) && (
        <div className="relative mb-3">
          <svg
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
          </svg>
          <input
            type="text"
            value={trackFilter}
            onChange={(e) => setTrackFilter(e.target.value)}
            placeholder="Filter tracks…"
            className="w-full pl-8 pr-8 py-1.5 bg-gray-800 border border-gray-700 rounded text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
          />
          {trackFilter && (
            <button
              onClick={() => setTrackFilter("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"
              title="Clear filter"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* A tab book: its tabs are the exercises; the recordings fold away below. */}
      {book.practiseFromTabs && (
        <TabBookList
          key={book.id}
          bookId={book.id}
          groups={tabGroups}
          activeTabId={activeTabItemId}
          currentPdfPage={currentPdfPage ?? 1}
          isPlayedToday={playedToday}
          onOpen={(row) => onTabItemOpen?.(row)}
          onListen={(row) => onTabItemListen?.(row)}
          onInProgress={(row, value) => onTabItemProgress?.(row, { inProgress: value })}
          onComplete={(row, value) => onTabItemProgress?.(row, { completed: value })}
          onAssignPage={(row, page) => onTabItemAssignPage?.(row, page)}
          onEdit={setEditingTabRow}
          onMoveToChapter={(row, chapterId) => onTabItemMoveToChapter?.(row, chapterId)}
          onChapterEdit={setEditingChapter}
          onChapterDelete={(chapter) => handleDeleteChapter(chapter.id)}
        />
      )}

      <RecordingsFold folded={!!book.practiseFromTabs} count={allBookTracks.length + allBookVideos.length}>
      {/* Chapters */}
      {recordingChapters.length > 0 && (
        <div className="mb-4">
          {recordingChapters
            .map((chapter) => (
              <ChapterSection
                key={chapter.id}
                chapter={chapter}
                author={author}
                book={book}
                currentTrack={currentTrack}
                selectedVideo={selectedVideo}
                bookHasPdf={!!book.pdfPath}
                currentPdfPage={currentPdfPage}
                isExpanded={trackFilter ? true : expandedChapters.has(chapter.id)}
                mediaFilter={mediaFilter}
                titleFilter={trackFilter}
                onToggleExpanded={() => toggleChapterExpanded(chapter.id)}
                onTrackSelect={onTrackSelect}
                onVideoSelect={onVideoSelect}
                onTrackComplete={onTrackComplete}
                onTrackInProgress={onTrackInProgress}
                onTrackFavorite={onTrackFavorite}
                onVideoComplete={onVideoComplete}
                onVideoInProgress={onVideoInProgress}
                onAssignPdfPage={onAssignPdfPage}
                onTrackUpdate={(track) => setEditingTrack(track)}
                onVideoUpdate={(video) => setEditingVideo(video)}
                onVideoAssignPdfPage={async (bookId, video, page) => {
                  if (onVideoUpdate) {
                    await onVideoUpdate(bookId, video.id, video.filename, video.sortOrder, video.title, video.trackNumber, page);
                  }
                }}
                onTrackNotesOpen={(track) => setNotesTarget({ type: 'track', id: track.id, title: track.title, notes: track.notes })}
                onVideoNotesOpen={(video) => setNotesTarget({ type: 'bookVideo', id: video.id, title: video.title || video.filename, notes: video.notes })}
                onChapterEdit={setEditingChapter}
                onChapterDelete={handleDeleteChapter}
                onShowPdf={onShowPdf}
                onToggleVideo={onToggleVideo}
                showVideo={showVideo}
                videoTabRows={videoTabRows}
                onVideoTabs={onVideoTabs}
                tabChips={tabChips}
                trackTabRows={trackTabRows}
                onTrackTab={onTrackTab}
                onAssignToChapter={handleAssignToChapter}
              />
            ))}
        </div>
      )}

      {/* Uncategorized Tracks and Videos */}
      {(() => {
        const filterLower = trackFilter.trim().toLowerCase();
        const matchesFilter = (text: string) => !filterLower || text.toLowerCase().includes(filterLower);
        const uncategorizedTracks = (mediaFilter === "video" ? [] : book.tracks)
          .filter(t => matchesFilter(t.title));
        const uncategorizedVideos = (mediaFilter === "audio" ? [] : (book.videos || []))
          .filter(v => matchesFilter(v.title || v.filename));
        const hasUncategorized = uncategorizedTracks.length > 0 || uncategorizedVideos.length > 0;

        if (!hasUncategorized) return null;

        return (
          <>
            <button
              onClick={() => setUncategorizedExpanded(prev => !prev)}
              onDragOver={handleUncategorizedDragOver}
              onDragLeave={handleUncategorizedDragLeave}
              onDrop={handleUncategorizedDrop}
              className={`w-full flex items-center gap-2 px-3 py-2 text-left rounded transition-colors group ${
                uncategorizedDragOver ? "bg-purple-700 ring-2 ring-purple-400" : "hover:bg-gray-800"
              }`}
            >
              <svg
                className={`w-3 h-3 text-gray-500 transition-transform shrink-0 ${uncategorizedExpanded ? "rotate-90" : ""}`}
                fill="currentColor" viewBox="0 0 24 24"
              >
                <path d="M8 5l8 7-8 7V5z" />
              </svg>
              <span className="text-sm font-semibold text-gray-400">Uncategorized</span>
              <span className="text-xs text-gray-600 ml-1">
                ({uncategorizedTracks.length + uncategorizedVideos.length})
              </span>
            </button>
            {(uncategorizedExpanded || filterLower) && <div className="flex flex-col gap-1">
              {/* Audio Tracks */}
              {uncategorizedTracks
                .sort(compareTracksInBook)
                .map((track) => (
                  <div
                    key={track.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData(
                        "application/x-guitar-item",
                        JSON.stringify({ type: "track", id: track.id })
                      );
                    }}
                    onClick={() => onTrackSelect(track, author, book)}
                    onKeyDown={(e) => e.key === "Enter" && onTrackSelect(track, author, book)}
                    role="button"
                    tabIndex={0}
                    className={`flex items-center gap-2 sm:gap-3 px-2 sm:px-3 py-2 rounded transition-colors group cursor-pointer ${
                      currentTrack?.id === track.id
                        ? "bg-green-900/50 text-green-400"
                        : "hover:bg-gray-800 text-gray-300"
                    }`}
                  >
              {/* Track Number / Play Icon */}
              <span className="w-6 text-center text-xs sm:text-sm flex-shrink-0">
                {currentTrack?.id === track.id ? (
                  <svg className="w-4 h-4 mx-auto" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                ) : (
                  <>
                    <span className="text-gray-500 group-hover:hidden">
                      {track.trackNumber || "-"}
                    </span>
                    <svg className="w-4 h-4 mx-auto hidden group-hover:block text-white" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </>
                )}
              </span>

              {/* Track Title */}
              <LessonRowTitle
                title={track.title}
                className="text-sm sm:text-base"
                badge={<InProgressIndicator trackId={track.id} completed={track.completed} playbackSpeed={track.playbackSpeed} />}
                tabs={tabChips && trackTabRows && onTrackTab ? trackTabRows(track) : []}
                onOpenTab={(rowId) => onTrackTab?.(track, rowId)}
              />

              {/* Quick action icons for linked media */}
              {track.sourceVideoId && videoBySourceId.has(track.sourceVideoId) && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    const linkedVideo = videoBySourceId.get(track.sourceVideoId!);
                    if (linkedVideo) {
                      if (!showVideo && onToggleVideo) onToggleVideo();
                      onVideoSelect(linkedVideo);
                    }
                  }}
                  className="p-2 xl:p-1 text-blue-400 hover:text-blue-300 transition-colors shrink-0"
                  title="Play linked video"
                >
                  <svg className="w-5 h-5 xl:w-4 xl:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                </button>
              )}

              {/* Status cluster: favorite, in-progress, complete (the practice % is beside the title) */}
              <div className="flex items-center gap-1.5 xl:gap-1.5 flex-shrink-0">
                {/* Favorite star */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onTrackFavorite?.(track.id, !track.favorite);
                  }}
                  className={`w-5 h-5 transition-colors ${
                    track.favorite
                      ? "text-yellow-400"
                      : "text-gray-600 hover:text-yellow-400"
                  }`}
                  title={track.favorite ? "Remove from favorites" : "Add to favorites"}
                >
                  <svg className="w-full h-full" fill={track.favorite ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                  </svg>
                </button>

                {/* In progress circle - Larger touch target on mobile */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onTrackInProgress?.(track.id, !track.inProgress);
                  }}
                  className={`w-11 h-11 xl:w-6 xl:h-6 rounded-full flex items-center justify-center transition-colors ${
                    track.inProgress
                      ? "bg-amber-500"
                      : "bg-gray-700 hover:bg-gray-600"
                  }`}
                  title={track.inProgress ? "Mark as not in progress" : "Mark as in progress"}
                >
                  <div className={`w-5 h-5 xl:w-full xl:h-full rounded-full border-2 flex items-center justify-center ${
                    track.inProgress ? "bg-amber-500 border-amber-500" : "border-gray-500"
                  }`}>
                    <svg className={`w-3 h-3 xl:w-full xl:h-full transition-opacity ${track.inProgress ? "text-white opacity-100" : "text-amber-500 opacity-20"}`} fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </div>
                </button>

                {/* Completion circle - Larger touch target on mobile */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onTrackComplete?.(track.id, !track.completed);
                  }}
                  className={`w-11 h-11 xl:w-6 xl:h-6 rounded-full flex items-center justify-center transition-colors ${
                    track.completed
                      ? "bg-green-500"
                      : "bg-gray-700 hover:bg-gray-600"
                  }`}
                  title={track.completed ? "Mark as not completed" : "Mark as completed"}
                >
                  <div className={`w-5 h-5 xl:w-full xl:h-full rounded-full border-2 ${
                    track.completed ? "bg-green-500 border-green-500" : "border-gray-500"
                  }`}>
                    <svg className={`w-full h-full transition-opacity ${track.completed ? "text-white opacity-100" : "text-green-500 opacity-20"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                </button>
              </div>

              {/* Duration and PDF page */}
              <div className="flex items-center gap-1 flex-shrink-0">
                {/* Page number or assignment icon */}
                {book.pdfPath && (
                  track.pdfPage ? (
                    <span className="text-xs text-gray-500 w-8 text-right">p.{track.pdfPage}</span>
                  ) : onAssignPdfPage && currentPdfPage ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAssignPdfPage(track.id, currentPdfPage);
                      }}
                      className="p-0.5 text-gray-500 hover:text-blue-400 xl:opacity-0 xl:group-hover:opacity-100 transition-opacity w-8 flex justify-end"
                      title={`Assign current PDF page (${currentPdfPage})`}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                    </button>
                  ) : (
                    <span className="w-8" />
                  )
                )}
                <span className="text-gray-500 text-sm tabular-nums w-12 text-right">
                  {formatDuration(track.duration)}
                </span>
              </div>

              {/* Chapter assignment dropdown */}
              {book.chapters && book.chapters.length > 0 && (
                <select
                  value=""
                  onChange={async (e) => {
                    e.stopPropagation();
                    const chapterId = e.target.value || null;
                    try {
                      await fetch(`/api/tracks/${track.id}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ chapterId }),
                      });
                      await onLibraryRefresh?.();
                    } catch (error) {
                      console.error('Failed to assign chapter:', error);
                    }
                  }}
                  className="px-2 py-1 bg-gray-700 border border-gray-600 rounded text-xs text-white focus:outline-none focus:border-purple-500 xl:opacity-0 xl:group-hover:opacity-100 transition-opacity flex-shrink-0"
                  onClick={(e) => e.stopPropagation()}
                  title="Move to chapter"
                >
                  <option value="">Move to...</option>
                  {book.chapters.sort((a, b) => a.sortOrder - b.sortOrder).map((chapter) => (
                    <option key={chapter.id} value={chapter.id}>
                      {chapter.name}
                    </option>
                  ))}
                </select>
              )}

              {/* Notes button */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setNotesTarget({ type: 'track', id: track.id, title: track.title, notes: track.notes });
                }}
                className={`p-2 xl:p-1 ${track.notes ? 'text-blue-400' : 'text-gray-500 hover:text-blue-400 xl:opacity-0 xl:group-hover:opacity-100'} transition-opacity flex-shrink-0`}
                title={track.notes ? "Edit notes" : "Add notes"}
              >
                <svg className="w-5 h-5 xl:w-4 xl:h-4" fill={track.notes ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                </svg>
              </button>

              {/* Edit button - Always visible on mobile, hover on desktop */}
              {onTrackUpdate && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingTrack(track);
                  }}
                  className="p-2 xl:p-1 text-gray-500 hover:text-white xl:opacity-0 xl:group-hover:opacity-100 transition-opacity flex-shrink-0"
                  title="Edit track info"
                >
                  <svg className="w-5 h-5 xl:w-4 xl:h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                </button>
              )}

            </div>
          ))}

          {/* Videos */}
          {uncategorizedVideos.length > 0 && uncategorizedVideos
            .sort(compareVideosInBook)
            .map((video) => (
                  <div
                    key={video.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData(
                        "application/x-guitar-item",
                        JSON.stringify({ type: "video", id: video.id })
                      );
                    }}
                    onClick={() => onVideoSelect(video)}
                    onKeyDown={(e) => e.key === "Enter" && onVideoSelect(video)}
                    role="button"
                    tabIndex={0}
                    className={`flex items-center gap-3 px-3 py-2 rounded transition-colors group cursor-pointer ${
                      selectedVideo?.id === video.id
                        ? "bg-blue-900/50 text-blue-400"
                        : "hover:bg-gray-800 text-gray-300"
                    }`}
                  >
                    {/* Video Number / Icon */}
                    <span className="w-6 text-center text-sm flex-shrink-0">
                      {selectedVideo?.id === video.id ? (
                        <svg className="w-4 h-4 mx-auto text-blue-400" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      ) : (
                        <>
                          <span className="text-gray-500 group-hover:hidden">
                            {video.trackNumber || "V"}
                          </span>
                          <svg className="w-4 h-4 mx-auto hidden group-hover:block text-blue-400" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                        </>
                      )}
                    </span>

                    {/* Video Title */}
                    <LessonRowTitle
                      title={video.title || video.filename.replace(/\.[^/.]+$/, '')}
                      badge={<InProgressIndicator trackId={video.id} completed={video.completed} playbackSpeed={video.playbackSpeed} videoBookId={book.id} />}
                      tabs={tabChips && videoTabRows && onVideoTabs ? videoTabRows(video) : []}
                      onOpenTab={(rowId) => onVideoTabs?.(video, rowId)}
                    />

                    {/* Quick action icons */}
                    <div className="flex items-center gap-1">
                      {/* Book icon - jump to PDF page */}
                      {book.pdfPath && video.pdfPage && onShowPdf && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            // If video is showing, toggle to PDF view
                            if (showVideo && onToggleVideo) {
                              onToggleVideo();
                            }
                            onShowPdf(book.pdfPath!, video.pdfPage!);
                          }}
                          className="p-1 text-gray-400 hover:text-blue-400 transition-colors"
                          title={`Jump to PDF page ${video.pdfPage}`}
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                          </svg>
                        </button>
                      )}

                      {/* Its tabs, here rather than in the player: reachable while the
                          book's PDF is open. (Extract audio moved to Edit video info.) */}
                      {onVideoTabs && videoTabRows && (
                        <VideoRowTabs video={video} rows={videoTabRows(video)} onOpen={onVideoTabs} />
                      )}

                      {/* Camera icon - play video */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          // If PDF is showing, toggle to video view
                          if (!showVideo && onToggleVideo) {
                            onToggleVideo();
                          }
                          onVideoSelect(video);
                        }}
                        className="p-1 text-gray-400 hover:text-blue-400 transition-colors"
                        title="Play video"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                      </button>

                      {/* Switch to linked audio track */}
                      {trackByExtractedId.has(video.id) && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const linkedTrack = trackByExtractedId.get(video.id);
                            if (linkedTrack) {
                              if (showVideo && onToggleVideo) onToggleVideo();
                              onTrackSelect(linkedTrack, author, book);
                            }
                          }}
                          className="p-1 text-green-400 hover:text-green-300 transition-colors"
                          title="Play linked audio"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
                          </svg>
                        </button>
                      )}
                    </div>

                    {/* In progress circle */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onVideoInProgress?.(book.id, video.id, !video.inProgress);
                      }}
                      className={`w-11 h-11 xl:w-6 xl:h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${
                        video.inProgress
                          ? "bg-amber-500"
                          : "bg-gray-700 hover:bg-gray-600"
                      }`}
                      title={video.inProgress ? "Mark as not in progress" : "Mark as in progress"}
                    >
                      <div className={`w-5 h-5 xl:w-full xl:h-full rounded-full border-2 flex items-center justify-center ${
                        video.inProgress ? "bg-amber-500 border-amber-500" : "border-gray-500"
                      }`}>
                        <svg className={`w-3 h-3 xl:w-full xl:h-full transition-opacity ${video.inProgress ? "text-white opacity-100" : "text-amber-500 opacity-20"}`} fill="currentColor" viewBox="0 0 24 24">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </div>
                    </button>

                    {/* Completion circle */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onVideoComplete?.(book.id, video.id, !video.completed);
                      }}
                      className={`w-5 h-5 rounded-full border-2 flex-shrink-0 transition-colors ${
                        video.completed
                          ? "bg-green-500 border-green-500"
                          : "border-gray-500 hover:border-green-400"
                      }`}
                      title={video.completed ? "Mark as not completed" : "Mark as completed"}
                    >
                      {video.completed && (
                        <svg className="w-full h-full text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </button>

                    {/* Duration and PDF page */}
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {/* Page number or assignment icon */}
                      {book.pdfPath && (
                        video.pdfPage ? (
                          <span className="text-xs text-gray-500 w-8 text-right">p.{video.pdfPage}</span>
                        ) : onAssignPdfPage && currentPdfPage ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              // We'll need to add a video page assignment handler
                              if (onVideoUpdate) {
                                onVideoUpdate(book.id, video.id, video.filename, video.sortOrder, video.title, video.trackNumber, currentPdfPage);
                              }
                            }}
                            className="p-0.5 text-gray-500 hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity w-8 flex justify-end"
                            title={`Assign current PDF page (${currentPdfPage})`}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                          </button>
                        ) : (
                          <span className="w-8" />
                        )
                      )}
                      {video.duration && (
                        <span className="text-gray-500 text-sm tabular-nums w-12 text-right">
                          {formatDuration(video.duration)}
                        </span>
                      )}
                    </div>

                    {/* Chapter assignment dropdown */}
                    {book.chapters && book.chapters.length > 0 && (
                      <select
                        value=""
                        onChange={async (e) => {
                          e.stopPropagation();
                          const chapterId = e.target.value || null;
                          try {
                            await fetch(`/api/books/${book.id}/videos/${video.id}/update`, {
                              method: 'PUT',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                filename: video.filename,
                                sortOrder: video.sortOrder,
                                title: video.title,
                                trackNumber: video.trackNumber,
                                pdfPage: video.pdfPage,
                                chapterId
                              }),
                            });
                            await onLibraryRefresh?.();
                          } catch (error) {
                            console.error('Failed to assign chapter:', error);
                          }
                        }}
                        className="px-2 py-1 bg-gray-700 border border-gray-600 rounded text-xs text-white focus:outline-none focus:border-purple-500 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                        onClick={(e) => e.stopPropagation()}
                        title="Move to chapter"
                      >
                        <option value="">Move to...</option>
                        {book.chapters.sort((a, b) => a.sortOrder - b.sortOrder).map((chapter) => (
                          <option key={chapter.id} value={chapter.id}>
                            {chapter.name}
                          </option>
                        ))}
                      </select>
                    )}

                    {/* Notes button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setNotesTarget({ type: 'bookVideo', id: video.id, title: video.title || video.filename, notes: video.notes });
                      }}
                      className={`p-1 ${video.notes ? 'text-blue-400' : 'text-gray-500 hover:text-blue-400 opacity-0 group-hover:opacity-100'} transition-opacity flex-shrink-0`}
                      title={video.notes ? "Edit notes" : "Add notes"}
                    >
                      <svg className="w-4 h-4" fill={video.notes ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                      </svg>
                    </button>

                    {/* Edit button */}
                    {onVideoUpdate && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingVideo(video);
                        }}
                        className="p-1 text-gray-500 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                        title="Edit video info"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                        </svg>
                      </button>
                    )}
                  </div>
                ))}
            </div>}
          </>
        );
      })()}
      </RecordingsFold>

      {/* Notes Modal */}
      {notesTarget && (
        <NotesModal
          title={notesTarget.title}
          initialNotes={notesTarget.notes || ""}
          onClose={() => setNotesTarget(null)}
          onSave={async (notes) => {
            if (notesTarget.type === 'track') {
              await onTrackNotesUpdate?.(notesTarget.id, notes);
            } else {
              await onVideoNotesUpdate?.(book.id, notesTarget.id, notes);
            }
          }}
        />
      )}
    </div>
  );
});
