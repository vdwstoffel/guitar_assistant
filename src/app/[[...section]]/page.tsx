"use client";

import { useState, useEffect, useCallback, useRef, useMemo, type ComponentProps } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import BookGrid from "@/components/BookGrid";
import TrackListView from "@/components/TrackListView";
import JamTrackList from "@/components/JamTrackList";
import GpSongPlayer from "@/components/gp/GpSongPlayer";
import { describeUploadFailures } from "@/lib/gp/uploadErrors";
import { isStandaloneGpSong } from "@/lib/gp/parentLink";
import { trackTabRows } from "@/lib/gp/trackTabRows";
import { isVideoOwner, speedLinkApiPath, tabsApiPath, type TabOwner } from "@/lib/tabOwner";
import { videoForPage, videosOnPage } from "@/lib/video/pageVideo";
import { createLatestRequest } from "@/lib/latestRequest";
import {
  findTrackInBook,
  findVideoInBook,
  freshBookDetail,
  freshTrack,
  freshVideo,
  chipSelection,
  isOnScreenRef,
  recordingShown,
  resolveHomeTab,
  tabsOpenInPanel,
  withHomeTabOwner,
  type HomeTabRequest,
  liveSpeedFor,
  panelControls,
  preferredVideoId,
  tabSelection,
  isTabBookRecording,
  panelTabOwner,
  pickedTabItem,
  tabItemPracticeSelection,
  type PracticeSelection,
  type TabSelection,
} from "@/lib/practice/practiceSelection";
import type { TabBookRow } from "@/lib/tabBook";
import { PRACTICE_PLAYED_EVENT } from "@/lib/metrics/playedEvent";
import { listen, NO_SEEK, pageFor, seekReady, trackChanged, type SeekState } from "@/lib/practice/pendingSeek";
import { createHomeSelector } from "@/lib/practice/homeSelector";
import { runHomeAction } from "@/lib/practice/homeActions";
import type { CursorRef } from "@/lib/bookCursor";
import type { PracticeBookCard } from "@/lib/practiceBooks";
import { openTodayRow, todayTabRow, type PracticeItem, type TodayRow } from "@/lib/homeSections";
import { isPlayedToday } from "@/lib/relativeDate";
import BookVideoSwitch from "@/components/BookVideoSwitch";
import type { PracticeTabRow } from "@/lib/practiceTabs";
import AddRecordingButton from "@/components/gp/AddRecordingButton";
import AddTabFromSongsterr from "@/components/gp/AddTabFromSongsterr";
import BottomPlayer, { MarkerBarState } from "@/components/BottomPlayer";
import MarkersBar from "@/components/MarkersBar";
import PageFlipDialog from "@/components/PageFlipDialog";
import TopNav from "@/components/TopNav";
import Fretboard from "@/components/Fretboard";
import CircleOfFifths from "@/components/CircleOfFifths";
import ChordBuilder from "@/components/ChordBuilder";

import Videos from "@/components/Videos";
import RecordingsView from "@/components/RecordingsView";
import Tools from "@/components/Tools";
import CAGEDSystem from "@/components/CAGEDSystem";
import SongsSection from "@/components/songs/SongsSection";
import HomeView from "@/components/HomeView";
import LeftToday from "@/components/home/LeftToday";
import UploadModal from "@/components/UploadModal";
import VideoPlayer from "@/components/VideoPlayer";
import PracticeLayout from "@/components/practice/PracticeLayout";
import PracticePanel from "@/components/practice/PracticePanel";
import PlayerDock from "@/components/practice/PlayerDock";
import MarkersBarFromState from "@/components/practice/MarkersBarFromState";
import { AuthorSummary, BookSummary, Book, Track, TrackTab, Marker, JamTrack, JamTrackMarker, BookVideo, BookVideoMarker, SearchResultTrack, SearchResultBook, SearchResultJamTrack, SavedLoop, JamTrackLoop, GpSong } from "@/types";
import { applySavedVolume, clampTrackVolume } from "@/lib/trackVolume";
import { applySavedPlaybackSpeed, clampPlaybackSpeed } from "@/lib/playbackSpeed";
import { SPEED_UNLINKED_EVENT, type SpeedUnlinkedDetail } from "@/lib/speedLink";
import TrackTabsModal from "@/components/TrackTabsModal";
import AddAudioDialog from "@/components/AddAudioDialog";
import { focusPlayer } from "@/lib/playerFocus";
import { useFocusedPlayer } from "@/lib/usePlayerFocus";
import { resolvePageFlip } from "@/lib/pageFlips";
import { DEFAULT_SPLIT, loadSplit, saveSplit, splitFromPointer } from "@/lib/splitPane";

type Section = 'home' | 'lessons' | 'videos' | 'fretboard' | 'chords' | 'tools' | 'circle' | 'jamtracks' | 'recordings' | 'caged' | 'songs';

/** A book with everything the player needs, straight from the API (no page state touched). */
async function fetchBookForHome(bookId: string): Promise<Book> {
  const res = await fetch(`/api/books/${bookId}/detail`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const getSectionFromPath = (section: string[] | undefined): Section => {
  if (!section || section.length === 0) return 'home';
  const first = section[0];
  if (first === 'home' || first === 'lessons' || first === 'videos' || first === 'fretboard' || first === 'chords' || first === 'tools' || first === 'circle' || first === 'jamtracks' || first === 'recordings' || first === 'caged' || first === 'songs') {
    return first;
  }
  return 'home';
};

export default function Home() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Lightweight library data (authors with book summaries, no tracks/markers)
  const [authors, setAuthors] = useState<AuthorSummary[]>([]);
  const [jamTracks, setJamTracks] = useState<JamTrack[]>([]);

  // Navigation state
  const [selectedAuthorId, setSelectedAuthorId] = useState<string | null>(null);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [selectedBookDetail, setSelectedBookDetail] = useState<Book | null>(null);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [currentAuthorId, setCurrentAuthorId] = useState<string | null>(null);
  const [currentBookId, setCurrentBookId] = useState<string | null>(null);
  const [currentJamTrackId, setCurrentJamTrackId] = useState<string | null>(null);
  // Guitar Pro songs live in the Jam Tracks section but are their own thing:
  // they synthesise every instrument rather than playing a recording, so the
  // waveform player does not apply to them. Exactly one of the two kinds is
  // selected at a time.
  const [gpSongs, setGpSongs] = useState<GpSong[]>([]);
  const [currentGpSongId, setCurrentGpSongId] = useState<string | null>(null);
  const [isUploadingGp, setIsUploadingGp] = useState(false);
  const currentGpSong = useMemo(
    () => gpSongs.find((g) => g.id === currentGpSongId) ?? null,
    [gpSongs, currentGpSongId],
  );

  const refreshGpSongs = useCallback(async () => {
    try {
      const res = await fetch("/api/gpsongs");
      if (res.ok) setGpSongs(await res.json());
    } catch {
      /* the list just stays as it is */
    }
  }, []);

  useEffect(() => {
    void refreshGpSongs();
  }, [refreshGpSongs]);

  const handleGpUpload = useCallback(
    async (files: FileList) => {
      setIsUploadingGp(true);
      try {
        const body = new FormData();
        for (const file of Array.from(files)) body.append("files", file);
        const res = await fetch("/api/gpsongs/upload", { method: "POST", body });
        const data = await res.json().catch(() => ({}));
        const failure = describeUploadFailures(data.results);
        if (failure) alert(failure);
        await refreshGpSongs();
      } finally {
        setIsUploadingGp(false);
      }
    },
    [refreshGpSongs],
  );

  // A song is one entry; these decide which of its two sources is showing.
  const [isLinking, setIsLinking] = useState(false);
  const addTabInputRef = useRef<HTMLInputElement>(null);
  const [showAddAudio, setShowAddAudio] = useState(false);
  const [addAudioError, setAddAudioError] = useState<string | null>(null);

  /** The tab belonging to the selected jam track, if it has one. */
  const linkedGpSong = useMemo(
    () => (currentJamTrackId ? gpSongs.find((g) => g.jamTrackId === currentJamTrackId) ?? null : null),
    [gpSongs, currentJamTrackId],
  );

  const handleGpSongDelete = useCallback(
    async (id: string) => {
      setGpSongs((prev) => prev.filter((g) => g.id !== id));
      setCurrentGpSongId((prev) => (prev === id ? null : prev));
      try {
        await fetch(`/api/gpsongs/${id}`, { method: "DELETE" });
      } catch {
        // Put it back rather than leave the list lying about what exists.
        await refreshGpSongs();
      }
    },
    [refreshGpSongs],
  );

  /**
   * Import Guitar Pro files as tabs on one lesson exercise (track or video).
   *
   * Resolves to a message to show in the modal rather than alerting here:
   * the modal is a focused panel, and an alert over it reads as the page
   * complaining rather than the form.
   */
  const handleGpImportOnto = useCallback(
    async (owner: TabOwner, files: FileList): Promise<string | null> => {
      const body = new FormData();
      for (const file of Array.from(files)) body.append("files", file);
      body.append(isVideoOwner(owner) ? "bookVideoId" : "trackId", owner.id);
      try {
        const res = await fetch("/api/gpsongs/upload", { method: "POST", body });
        const data = await res.json().catch(() => ({}));
        await refreshGpSongs();
        const failure = describeUploadFailures(data.results);
        if (!res.ok || failure) return failure || data.error || "Could not import that file.";
        return null;
      } catch {
        return "Could not reach the server.";
      }
    },
    [refreshGpSongs],
  );

  const handleGpSongPatch = useCallback(async (id: string, patch: Partial<GpSong>) => {
    setGpSongs((prev) => prev.map((g) => (g.id === id ? { ...g, ...patch } : g)));
    try {
      await fetch(`/api/gpsongs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
    } catch {
      /* the optimistic update stands; it is a preference, not data */
    }
  }, []);

  // The player saves its own sections; this only keeps the list's copy
  // current, which is what the player is given when the song is reopened.
  const handleGpSectionsChange = useCallback((id: string, sections: GpSong["sections"]) => {
    setGpSongs((prev) => prev.map((g) => (g.id === id ? { ...g, sections } : g)));
  }, []);

  // Ref so fetchLibrary callback can access current selectedBookId
  const selectedBookIdRef = useRef<string | null>(null);
  selectedBookIdRef.current = selectedBookId;

  // Derive lightweight objects from IDs
  const selectedAuthor = useMemo(() =>
    authors.find(a => a.id === selectedAuthorId) || null,
    [authors, selectedAuthorId]
  );

  const focusedPlayerId = useFocusedPlayer();

  const currentJamTrack = useMemo(() =>
    jamTracks.find(jt => jt.id === currentJamTrackId) || null,
    [jamTracks, currentJamTrackId]
  );

  /**
   * A jam track showing its tab in place of the PDF is the one place a
   * recording and a score are on screen together, so it is the only place
   * the two have to agree on who gets Space. Everywhere else the audio
   * player keeps the keyboard it has always had, and nothing is marked.
   */
  const sharingKeyboard = !!currentJamTrack && !!linkedGpSong;
  // Null means nothing has been clicked into yet, which the audio owns —
  // the same default `keyboardOwner` applies.
  const tabHasKeyboard = sharingKeyboard && focusedPlayerId === "tab";
  const audioHasKeyboard = sharingKeyboard && !tabHasKeyboard;

  const nowPlaying = useMemo<{ id: string; name: string } | null>(() => {
    if (currentTrack) return { id: currentTrack.id, name: currentTrack.title };
    if (currentJamTrack) return { id: currentJamTrack.id, name: currentJamTrack.title };
    return null;
  }, [currentTrack, currentJamTrack]);

  const [isScanning, setIsScanning] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingJamTracks, setIsUploadingJamTracks] = useState(false);
  const [isImportingFromYouTube, setIsImportingFromYouTube] = useState(false);
  const [isImportingSongsterrTrack, setIsImportingSongsterrTrack] = useState(false);
  const [extractingVideoId, setExtractingVideoId] = useState<string | null>(null);
  const [pageFlipAnticipation, setPageFlipAnticipation] = useState(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("pageFlipAnticipation");
      return stored === null ? true : stored === "true";
    }
    return true;
  });
  const handlePageFlipAnticipationChange = useCallback((value: boolean) => {
    setPageFlipAnticipation(value);
    localStorage.setItem("pageFlipAnticipation", String(value));
  }, []);

  // Flatten all books from all authors for the library grid
  const allBooks = useMemo(() =>
    authors.flatMap((author) =>
      author.books.map((book) => ({ book, author }))
    ),
    [authors]
  );
  // The exercise whose Guitar Tabs list is open: a lesson track or video.
  const [tabsOwner, setTabsOwner] = useState<TabOwner | null>(null);
  // Set when a tab was picked from the player's ♫ menu: the dialog opens
  // straight into that tab and closes with it. (Home shows tabs in its
  // practice panel instead — see homeTab.)
  const [tabsInitialId, setTabsInitialId] = useState<string | null>(null);
  // A tab book's exercise opened last (its tab): its row is highlighted, as
  // the playing recording's is. Opening one never loads the recording.
  const [activeTabItemId, setActiveTabItemId] = useState<string | null>(null);
  // Home: a track whose tab a chip opened. Its row is highlighted and the
  // panel's Tab follows it, but its recording is not loaded — the row does that.
  const [homeChipTrackId, setHomeChipTrackId] = useState<string | null>(null);
  // Both kinds, because the ♫ badge is the only thing on screen saying an
  // exercise has tabs at all, and an import alone used to leave it at 0.
  const currentTabRows = useMemo(
    () => currentTrack
      ? trackTabRows(currentTrack.tabs ?? [], gpSongs.filter((g) => g.trackId === currentTrack.id))
      : [],
    [currentTrack, gpSongs],
  );
  // A video row's ♫: its tabs open beside whatever the right pane shows (the
  // book's PDF, usually) — the video is not selected, so nothing switches.
  const handleVideoTabs = useCallback((video: BookVideo, rowId: string | null) => {
    setTabsInitialId(rowId);
    setTabsOwner(video);
  }, []);
  const [homeRefreshToken, setHomeRefreshToken] = useState(0);
  // Home's rows for today (HomeView): the right side lists what's left while
  // nothing is loaded. Null until the books have loaded.
  const [homeTodayRows, setHomeTodayRows] = useState<TodayRow[] | null>(null);
  // Home: the tab shown in the practice panel, in place of the book or the
  // video (null shows those). Lessons opens tabs in its docked window.
  const [homeTab, setHomeTab] = useState<{ owner: TabOwner; tabId: string | null } | null>(null);
  // The tab Home's panel actually shows — homeTab.tabId is only the one it
  // opened on; a Practice click in its Guitar Tabs list changes it. Next
  // moves on from this one.
  const [homeShownTabId, setHomeShownTabId] = useState<string | null>(null);
  // The tab last shown on Home for each exercise, so Tab reopens it.
  const homeLastTabRef = useRef(new Map<string, string>());
  // A tab saved from Home's panel: refetch the list once the save lands, so
  // its chip shows the speed just set. (Closing the panel flushes the
  // editor's pending save as it unmounts, which lands here too.)
  const refreshHomeAfterSave = useCallback((save: Promise<unknown>) => {
    save.then(() => setHomeRefreshToken((n) => n + 1)).catch(() => {});
  }, []);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<BookVideo | null>(null);
  // Any lesson video's tabs, both kinds, for the ♫ on its row in the list.
  // Stable until the imports change, so the memoised chapter rows keep it.
  const videoTabRows = useCallback(
    (video: BookVideo) =>
      trackTabRows(video.tabs ?? [], gpSongs.filter((g) => g.bookVideoId === video.id)),
    [gpSongs],
  );
  // Any lesson track's tabs, both kinds, for the chips on its row in Lessons.
  const lessonTrackTabRows = useCallback(
    (track: Track) => trackTabRows(track.tabs ?? [], gpSongs.filter((g) => g.trackId === track.id)),
    [gpSongs],
  );
  // The selected lesson video's tabs, both kinds, for its ♫ menu.
  const currentVideoTabRows = useMemo(
    () => selectedVideo
      ? trackTabRows(selectedVideo.tabs ?? [], gpSongs.filter((g) => g.bookVideoId === selectedVideo.id))
      : [],
    [selectedVideo, gpSongs],
  );
  const [showVideo, setShowVideo] = useState(false);

  // Helper: update a track inside selectedBookDetail (both uncategorized and chapter tracks)
  // Short-circuits to avoid cloning chapters/tracks that don't contain the target track
  const updateTrackInBookDetail = useCallback((trackId: string, updater: (track: Track) => Track) => {
    setSelectedBookDetail(prev => {
      if (!prev) return prev;

      // Only map uncategorized tracks if the target is among them
      const hasUncategorized = prev.tracks.some(t => t.id === trackId);
      const newTracks = hasUncategorized
        ? prev.tracks.map(t => t.id === trackId ? updater(t) : t)
        : prev.tracks;

      // Only clone chapters that contain the target track
      let chaptersChanged = false;
      const newChapters = prev.chapters?.map(ch => {
        if (!ch.tracks.some(t => t.id === trackId)) return ch;
        chaptersChanged = true;
        return {
          ...ch,
          tracks: ch.tracks.map(t => t.id === trackId ? updater(t) : t),
        };
      });

      if (!hasUncategorized && !chaptersChanged) return prev;

      return {
        ...prev,
        tracks: newTracks,
        chapters: newChapters,
      };
    });
  }, []);


  // PDF state
  const [pdfPath, setPdfPath] = useState<string | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfVersion, setPdfVersion] = useState(0);
  // Reported by PdfViewer. Scroll mode is width-bound, so the PDF gets a
  // bigger share of the split; fit-to-page is height-bound and gains nothing.
  const [isFitToPage, setIsFitToPage] = useState(true);
  const listPaneWidth = isFitToPage ? "xl:w-1/2" : "xl:w-1/3";
  const pdfPaneWidth = isFitToPage ? "xl:w-1/2" : "xl:w-2/3";

  // Where the divider sits on the Jam Tracks view, as a fraction of the pane
  // the two halves share. Read on mount rather than in the initialiser: this
  // page renders on the server too, where localStorage does not exist.
  const [jamSplit, setJamSplit] = useState(DEFAULT_SPLIT);
  // Beside the track list, where the score's Sections panel is drawn (see
  // GpSongPlayer's sectionsHost) — state, not a ref, so the player re-renders
  // into it once it is mounted.
  const [sectionsHost, setSectionsHost] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    setJamSplit(loadSplit());
  }, []);
  const jamSplitRef = useRef<HTMLDivElement>(null);

  // alphaTab lays a score out on window resize, not on container resize, so
  // without this the staff keeps the width it was rendered at and the SVG
  // simply stretches. Called once the drag is over, not on every frame of it
  // — a full re-layout of the score is far too expensive to do per pointer
  // move. (The waveform redraws itself as the pane moves; it watches its own
  // container.)
  //
  // In a frame of its own so the new width has been committed to the DOM
  // before anything measures it; dispatched straight from the handler, the
  // score would re-lay out to the width it is about to stop having.
  const relayoutAfterSplit = () => {
    requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
  };

  // Pointer capture rather than window listeners, so the drag survives the
  // cursor crossing the score (or leaving the window) mid-gesture.
  const startSplitDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);

    const onMove = (ev: PointerEvent) => {
      const bounds = jamSplitRef.current?.getBoundingClientRect();
      if (bounds) setJamSplit(splitFromPointer(ev.clientX, bounds));
    };
    const onUp = () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      setJamSplit((split) => {
        saveSplit(split);
        return split;
      });
      relayoutAfterSplit();
    };

    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  };

  const resetSplit = () => {
    setJamSplit(DEFAULT_SPLIT);
    saveSplit(DEFAULT_SPLIT);
    relayoutAfterSplit();
  };

  // Marker bar state from BottomPlayer
  const [markerBarState, setMarkerBarState] = useState<MarkerBarState | null>(null);

  // Audio time state (used for page sync)
  const [currentAudioTime, setCurrentAudioTime] = useState(0);
  const [audioIsPlaying, setAudioIsPlaying] = useState(false);
  const seekFnRef = useRef<((time: number, andPlay?: boolean) => void) | null>(null);
  // A tab-book row's 🔊 (lib/practice/pendingSeek): whose seek function
  // seekFnRef holds, and a play from the marker waiting for its recording
  // to load.
  const seekStateRef = useRef<SeekState>(NO_SEEK);
  const lastAutoFlipPage = useRef<number | null>(null);

  // Page-flip dialog state (editFlipId is set when editing an existing flip)
  const [pageFlipDialog, setPageFlipDialog] = useState<{ open: boolean; timestamp: number; defaultPage: number; editFlipId?: string } | null>(null);

  // Mobile responsive state
  const [mobileView, setMobileView] = useState<'library' | 'player' | 'pdf'>('library');

  // Refs for stable BottomPlayer callbacks (avoids new function references every render)
  const currentJamTrackRef = useRef(currentJamTrack);
  currentJamTrackRef.current = currentJamTrack;
  const currentTrackRef = useRef(currentTrack);
  currentTrackRef.current = currentTrack;

  // Get active section from URL path
  const activeSection = getSectionFromPath(params.section as string[] | undefined);

  // Helper to update library URL with artist/album params
  const updateLibraryUrl = (
    artistId: string | null,
    albumId: string | null,
    trackId?: string | null
  ) => {
    const params = new URLSearchParams();
    if (artistId) params.set('artist', artistId);
    if (albumId) params.set('album', albumId);
    if (trackId) params.set('track', trackId);
    const newUrl = params.toString() ? `/lessons?${params.toString()}` : '/lessons';
    window.history.replaceState({}, '', newUrl);
  };

  const updateJamTrackUrl = (jamTrackId: string | null) => {
    const newUrl = jamTrackId ? `/jamtracks?track=${jamTrackId}` : '/jamtracks';
    window.history.replaceState({}, '', newUrl);
  };

  const returnToBookGrid = () => {
    setSelectedBookId(null);
    setSelectedBookDetail(null);
    setCurrentTrack(null);
    setCurrentAuthorId(null);
    setCurrentBookId(null);
    updateLibraryUrl(null, null);
  };

  const handleSectionChange = (section: Section) => {
    window.dispatchEvent(new Event('practiceSessionFlush'));
    if (section === 'lessons') {
      // Clicking Lessons returns to the book grid rather than sitting in
      // whichever book happened to be open.
      returnToBookGrid();
    } else {
      setCurrentTrack(null);
      setCurrentAuthorId(null);
      setCurrentBookId(null);
    }
    if (section !== 'jamtracks') {
      setCurrentJamTrackId(null);
    }
    router.push(`/${section}`);
  };

  const fetchBookDetail = useCallback(async (bookId: string): Promise<Book | null> => {
    try {
      const response = await fetch(`/api/books/${bookId}/detail`);
      if (response.ok) {
        const bookData: Book = await response.json();
        setSelectedBookDetail(bookData);

        // Update currentTrack if it belongs to this book
        setCurrentTrack(prev => {
          if (!prev) return prev;
          const found = bookData.tracks.find(t => t.id === prev.id)
            || bookData.chapters?.flatMap(ch => ch.tracks).find(t => t.id === prev.id);
          return found || prev;
        });

        return bookData;
      }
    } catch (error) {
      console.error("Error fetching book detail:", error);
    }
    return null;
  }, []);

  const fetchLibrary = useCallback(async (restoreFromUrl = false) => {
    try {
      const response = await fetch("/api/library");
      if (response.ok) {
        const data = await response.json();
        const authorsData: AuthorSummary[] = data.authors || [];
        const jamTracksData = (data.jamTracks || []).map((jt: JamTrack) => ({
          ...jt,
          markers: jt.markers ?? [],
        }));
        setAuthors(authorsData);
        setJamTracks(jamTracksData);

        // Restore state from URL on initial load
        if (restoreFromUrl) {
          const bookId = searchParams.get('album');
          const trackId = searchParams.get('track');
          const videoId = searchParams.get('video');
          const jamTrackId = searchParams.get('track'); // For jamtracks section

          // Restore library selection (book/track/video)
          if (bookId) {
            // Find the book and its author across all authors
            let foundBook: BookSummary | null = null;
            let foundAuthor: AuthorSummary | null = null;
            for (const author of authorsData) {
              const book = author.books.find((b: BookSummary) => b.id === bookId);
              if (book) {
                foundBook = book;
                foundAuthor = author;
                break;
              }
            }

            if (foundBook && foundAuthor) {
              setSelectedAuthorId(foundAuthor.id);
              setSelectedBookId(bookId);
              if (foundBook.pdfPath) {
                setPdfPath(foundBook.pdfPath);
              }
              const bookDetail = await fetchBookDetail(bookId);

              // Restore video selection if specified in URL
              if (videoId && bookDetail) {
                const video = bookDetail.videos?.find((v: BookVideo) => v.id === videoId)
                  ?? bookDetail.chapters?.flatMap((ch: { videos: BookVideo[] }) => ch.videos).find((v: BookVideo) => v.id === videoId);
                if (video) {
                  setTimeout(() => handleVideoSelect(video), 0);
                }
              }
              // Restore track selection if specified in URL
              else if (trackId && bookDetail) {
                const track = bookDetail.tracks?.find((t: Track) => t.id === trackId)
                  ?? bookDetail.chapters?.flatMap((ch: { tracks: Track[] }) => ch.tracks).find((t: Track) => t.id === trackId);
                if (track) {
                  setCurrentTrack(track);
                  setCurrentAuthorId(foundAuthor.id);
                  setCurrentBookId(bookId);
                }
              }
            }
          }

          // Restore jam track selection if on jamtracks section
          if (jamTrackId && window.location.pathname.includes('jamtracks')) {
            const jamTrack = jamTracksData.find((jt: JamTrack) => jt.id === jamTrackId);
            if (jamTrack) {
              // Use setTimeout to ensure state is set after component mounts
              setTimeout(() => {
                handleJamTrackSelect(jamTrack);
              }, 0);
            }
          }

          return;
        }

        // Refresh current book detail if one is selected
        const bookId = selectedBookIdRef.current;
        if (bookId) {
          await fetchBookDetail(bookId);
        }
      }
    } catch (error) {
      console.error("Error fetching library:", error);
    }
  }, [searchParams, fetchBookDetail]);

  // Attach a Guitar Pro file to the jam track that is open.
  const handleAddTab = useCallback(
    async (files: FileList) => {
      if (!currentJamTrackId) return;
      setIsLinking(true);
      try {
        const body = new FormData();
        for (const file of Array.from(files)) body.append("files", file);
        body.append("jamTrackId", currentJamTrackId);
        const res = await fetch("/api/gpsongs/upload", { method: "POST", body });
        const data = await res.json().catch(() => ({}));
        const failure = describeUploadFailures(data.results);
        if (!res.ok || failure) {
          alert(failure || data.error || "Could not add that tab.");
        }
        await refreshGpSongs();
      } finally {
        setIsLinking(false);
      }
    },
    [currentJamTrackId, refreshGpSongs],
  );

  // The same attachment, from a Songsterr link rather than a file. Resolves
  // to a message for the field to show rather than alerting: a bad link is
  // the form's problem, and it is the form the user is looking at.
  const handleAddTabFromSongsterr = useCallback(
    async (url: string): Promise<string | null> => {
      if (!currentJamTrackId) return "Open a jam track first.";
      setIsLinking(true);
      try {
        const res = await fetch("/api/gpsongs/songsterr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, jamTrackId: currentJamTrackId }),
        });
        const data = await res.json().catch(() => ({}));
        await refreshGpSongs();
        const failure = describeUploadFailures(data.results);
        if (!res.ok || failure) return failure || data.error || "Could not import that link.";
        return null;
      } catch {
        return "Could not reach the server.";
      } finally {
        setIsLinking(false);
      }
    },
    [currentJamTrackId, refreshGpSongs],
  );

  /*
   * The same import from the "+ Add track" menu, with no parent: a tab
   * imported this way is a track in its own right rather than the score
   * beside a recording, which is what a parentless GpSong already means.
   */
  const handleImportSongsterrTrack = useCallback(
    async (url: string): Promise<string | null> => {
      setIsImportingSongsterrTrack(true);
      try {
        const res = await fetch("/api/gpsongs/songsterr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
        });
        const data = await res.json().catch(() => ({}));
        await refreshGpSongs();
        const failure = describeUploadFailures(data.results);
        if (!res.ok || failure) return failure || data.error || "Could not import that link.";
        return null;
      } catch {
        return "Could not reach the server.";
      } finally {
        setIsImportingSongsterrTrack(false);
      }
    },
    [refreshGpSongs],
  );

  // Attach an audio recording to the tab-only song that is open: upload it,
  // then point the tab at the jam track the upload created.
  // Both ways of adding audio end the same way: the new jam track becomes
  // this song's recording, and the pair then lives under the jam track.
  const linkAudioToSong = useCallback(
    async (jamTrackId: string) => {
      if (!currentGpSongId) return;
      await fetch(`/api/gpsongs/${currentGpSongId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jamTrackId }),
      });
      await Promise.all([refreshGpSongs(), fetchLibrary()]);
      setCurrentGpSongId(null);
      setCurrentJamTrackId(jamTrackId);
      setShowAddAudio(false);
    },
    [currentGpSongId, refreshGpSongs, fetchLibrary],
  );

  const handleAddAudio = useCallback(
    async (files: FileList) => {
      if (!currentGpSongId) return;
      setIsLinking(true);
      setAddAudioError(null);
      try {
        const body = new FormData();
        for (const file of Array.from(files)) body.append("files", file);
        const res = await fetch("/api/jamtracks/upload", { method: "POST", body });
        const data = await res.json().catch(() => ({}));
        const made = (data.results ?? []).find(
          (r: { success: boolean; jamTrackId?: string }) => r.success && r.jamTrackId,
        );
        if (!res.ok || !made) {
          setAddAudioError(data.results?.[0]?.error || "Could not add that audio file.");
          return;
        }
        await linkAudioToSong(made.jamTrackId);
      } finally {
        setIsLinking(false);
      }
    },
    [currentGpSongId, linkAudioToSong],
  );

  const handleAddAudioUrl = useCallback(
    async (url: string) => {
      if (!currentGpSongId) return;
      setIsLinking(true);
      setAddAudioError(null);
      try {
        // The same import "+ Add track" uses, which already takes a title:
        // the pair ends up listed under the jam track, so hand it this song's
        // name rather than letting the video's title rename it. Passing one
        // also skips the route's metadata lookup, so its `needsTitle` fallback
        // cannot arise here.
        const res = await fetch("/api/jamtracks/youtube", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, title: currentGpSong?.title }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.jamTrack?.id) {
          setAddAudioError(data.error || "Could not fetch the audio for that link.");
          return;
        }
        await linkAudioToSong(data.jamTrack.id);
      } catch {
        setAddAudioError("Could not reach the server while fetching that link.");
      } finally {
        setIsLinking(false);
      }
    },
    [currentGpSongId, currentGpSong?.title, linkAudioToSong],
  );


  useEffect(() => {
    fetchLibrary(true); // Restore from URL on initial load
  }, []);

  // Restore selection from URL params on cross-section navigation
  // (router.push updates searchParams, but the initial-load effect won't re-run)
  const prevSearchParamsRef = useRef<string>('');
  useEffect(() => {
    const paramsStr = searchParams.toString();
    // Skip initial render (handled by fetchLibrary(true) above)
    if (!prevSearchParamsRef.current) {
      prevSearchParamsRef.current = paramsStr;
      return;
    }
    // Skip if params didn't actually change
    if (paramsStr === prevSearchParamsRef.current) return;
    prevSearchParamsRef.current = paramsStr;

    const bookId = searchParams.get('album');
    const trackId = searchParams.get('track');
    const videoId = searchParams.get('video');

    if (bookId && authors.length > 0) {
      // Find the book's author from already-loaded library data
      let foundAuthor: AuthorSummary | null = null;
      let foundBook: BookSummary | null = null;
      for (const author of authors) {
        const book = author.books.find((b: BookSummary) => b.id === bookId);
        if (book) {
          foundAuthor = author;
          foundBook = book;
          break;
        }
      }
      if (foundAuthor && foundBook) {
        setSelectedAuthorId(foundAuthor.id);
        setSelectedBookId(bookId);
        setCurrentJamTrackId(null);
        if (foundBook.pdfPath) {
          setPdfPath(foundBook.pdfPath);
        }
        fetchBookDetail(bookId).then((bookDetail) => {
          if (!bookDetail) return;
          if (videoId) {
            const video = bookDetail.videos?.find((v: BookVideo) => v.id === videoId)
              ?? bookDetail.chapters?.flatMap((ch: { videos: BookVideo[] }) => ch.videos).find((v: BookVideo) => v.id === videoId);
            if (video) handleVideoSelect(video);
          } else if (trackId) {
            const track = bookDetail.tracks?.find((t: Track) => t.id === trackId)
              ?? bookDetail.chapters?.flatMap((ch: { tracks: Track[] }) => ch.tracks).find((t: Track) => t.id === trackId);
            if (track) {
              setCurrentTrack(track);
              setCurrentAuthorId(foundAuthor!.id);
              setCurrentBookId(bookId);
              // A tab-book row's 🔊 keeps the book at that exercise's page.
              const page = pageFor(seekStateRef.current, track.id, track.pdfPage);
              if (page) {
                lastAutoFlipPage.current = page;
                setPdfPage(page);
              }
            }
          }
        });
      }
    }

    // Handle jam track navigation
    if (activeSection === 'jamtracks' && trackId) {
      const jamTrack = jamTracks.find((jt: JamTrack) => jt.id === trackId);
      if (jamTrack) {
        handleJamTrackSelect(jamTrack);
      }
    }
  }, [searchParams]);

  const handleBookSelect = (book: BookSummary, author: AuthorSummary) => {
    setSelectedAuthorId(author.id);
    setSelectedBookId(book.id);
    setSelectedBookDetail(null);
    setCurrentTrack(null);
    setCurrentAuthorId(null);
    setCurrentBookId(null);
    setCurrentJamTrackId(null);
    if (book.pdfPath) {
      setPdfPath(book.pdfPath);
    }
    updateLibraryUrl(author.id, book.id);
    fetchBookDetail(book.id);
  };

  const handleScan = async () => {
    setIsScanning(true);
    try {
      const response = await fetch("/api/library/scan", { method: "POST" });
      if (response.ok) {
        await fetchLibrary();
      }
    } catch (error) {
      console.error("Error scanning library:", error);
    } finally {
      setIsScanning(false);
    }
  };

  const handleUpload = async (files: FileList, authorName?: string, bookName?: string) => {
    setIsUploading(true);
    try {
      const formData = new FormData();
      for (let i = 0; i < files.length; i++) {
        formData.append("files", files[i]);
      }
      if (authorName) formData.append("authorName", authorName);
      if (bookName) formData.append("bookName", bookName);

      const response = await fetch("/api/library/upload", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        await fetchLibrary();
      }
    } catch (error) {
      console.error("Error uploading files:", error);
    } finally {
      setIsUploading(false);
    }
  };

  const handlePdfBookUpload = async (file: File, authorName: string, bookName: string) => {
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("pdf", file);
      formData.append("authorName", authorName);
      formData.append("bookName", bookName);

      const response = await fetch("/api/books/upload-pdf", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        await fetchLibrary();
      }
    } catch (error) {
      console.error("Error uploading PDF book:", error);
    } finally {
      setIsUploading(false);
    }
  };

  const handleJamTrackUpload = async (files: FileList) => {
    setIsUploadingJamTracks(true);
    try {
      const formData = new FormData();
      for (let i = 0; i < files.length; i++) {
        formData.append("files", files[i]);
      }

      const response = await fetch("/api/jamtracks/upload", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        await fetchLibrary();
      }
    } catch (error) {
      console.error("Error uploading jam tracks:", error);
    } finally {
      setIsUploadingJamTracks(false);
    }
  };

  const handleYouTubeImport = async (url: string, title?: string) => {
    setIsImportingFromYouTube(true);
    try {
      const response = await fetch("/api/jamtracks/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, title }),
      });

      if (!response.ok) {
        const data = await response.json();
        const error = new Error(data.error || "Failed to import from YouTube");
        (error as Error & { needsTitle?: boolean }).needsTitle = data.needsTitle === true;
        throw error;
      }

      await fetchLibrary();
    } catch (error) {
      console.error("Error importing from YouTube:", error);
      throw error;
    } finally {
      setIsImportingFromYouTube(false);
    }
  };

  const handleTrackSelect = (track: Track) => {
    setCurrentTrack(track);
    setCurrentAuthorId(selectedAuthorId);
    setCurrentBookId(selectedBookId);
    setCurrentJamTrackId(null);
    setSelectedVideo(null);
    setShowVideo(false);
    if (selectedBookDetail?.pdfPath) {
      setPdfPath(selectedBookDetail.pdfPath);
    }
    // Always reset to track's initial PDF page on selection (including re-select)
    if (track.pdfPage) {
      lastAutoFlipPage.current = track.pdfPage;
      setPdfPage(track.pdfPage);
    }
    // Update URL with track selection
    updateLibraryUrl(selectedAuthorId, selectedBookId, track.id);
  };

  const handleVideoSelect = (video: BookVideo) => {
    setSelectedVideo(video);
    // Only show video if no video was previously selected, otherwise maintain current view mode
    if (!selectedVideo) {
      setShowVideo(true);
    }
    setCurrentTrack(null);
    setCurrentAuthorId(null);
    setCurrentBookId(null);
    setCurrentJamTrackId(null);
    if (video.pdfPage && selectedBookDetail?.pdfPath) {
      setPdfPath(selectedBookDetail.pdfPath);
      setPdfPage(video.pdfPage);
    }
  };

  const handleGoToTrackFromMetrics = (
    trackId: string | null,
    jamTrackId: string | null,
    authorId: string | null,
    bookId: string | null,
    bookVideoId?: string | null,
    videoId?: string | null,
  ) => {
    if (videoId) {
      router.push(`/videos?video=${videoId}`);
      return;
    }

    if (jamTrackId) {
      router.push(`/jamtracks?track=${jamTrackId}`);
      return;
    }

    if (bookId) {
      const params = new URLSearchParams();
      if (authorId) params.set('artist', authorId);
      params.set('album', bookId);
      if (trackId) params.set('track', trackId);
      if (bookVideoId) params.set('video', bookVideoId);
      router.push(`/lessons?${params.toString()}`);
    }
  };

  // ── Practising from Home ───────────────────────────────────────────
  // Home loads an exercise into the same player and panel Lessons uses,
  // without leaving the page. Each pick fetches its book fresh (a few tens
  // of milliseconds), so markers, volume or speed changed a moment ago are
  // never served stale from a copy; the latest click wins if two overlap.
  // Nothing here touches selectedBookId: an effect on it clears the
  // selected video, which would undo picking a lesson video on Home.
  const nextHomeTabs = useMemo(createLatestRequest, []);

  const applyPracticeSelection = useCallback((selection: PracticeSelection, book: Book | null) => {
    // Another exercise (or none) goes back to its book or video.
    setHomeTab(null);
    setActiveTabItemId(null);
    setHomeChipTrackId(null);
    setSelectedBookDetail(book);
    setCurrentTrack(selection.track);
    setCurrentAuthorId(selection.track && book ? book.authorId : null);
    setCurrentBookId(selection.track && book ? book.id : null);
    setCurrentJamTrackId(null);
    setSelectedVideo(selection.video);
    setShowVideo(selection.showVideo);
    setPdfPath(selection.pdfPath);
    setPdfPage(selection.pdfPage);
    lastAutoFlipPage.current = selection.pdfPage;
  }, []);

  // Picks and ✕ on Home (lib/practice/homeSelector): only the newest lands,
  // and a row whose exercise is gone refreshes the list. A tab book's rows
  // are tabs; they open through openHomeTabItem (below — it needs
  // openTabsFor), reached through a ref since the selector is built once.
  const openHomeTabItemRef = useRef<(selection: TabSelection, book: Book) => void>(() => {});
  const homeSelector = useMemo(
    () =>
      createHomeSelector({
        fetchBook: fetchBookForHome,
        apply: applyPracticeSelection,
        applyTab: (selection, book) => openHomeTabItemRef.current(selection, book),
        onMissing: () => setHomeRefreshToken((n) => n + 1),
        onError: (error) => console.error("Failed to load the exercise:", error),
      }),
    [applyPracticeSelection],
  );
  const handleHomeSelect = (bookId: string, ref: CursorRef) => {
    homeSelector.select(bookId, ref);
  };
  const handleHomeClose = () => homeSelector.close();

  /**
   * After the server changed a book's progress: swap in its fresh copy where
   * it is still on screen (the user may have picked another book meanwhile),
   * and refresh the list.
   */
  const refreshHomeBook = async (bookId: string) => {
    try {
      const fresh = await fetchBookForHome(bookId);
      setSelectedBookDetail((prev) => freshBookDetail(prev, fresh));
      setCurrentTrack((prev) => freshTrack(prev, fresh));
      setSelectedVideo((prev) => freshVideo(prev, fresh));
    } catch (error) {
      console.error("Failed to refresh the book:", error);
    }
    setHomeRefreshToken((n) => n + 1);
  };

  const postHomeAction = (path: string, ref: CursorRef) => () =>
    fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ref) });

  const handleHomeDone = (bookId: string, ref: CursorRef) =>
    runHomeAction(postHomeAction("/api/practice/complete", ref), () => refreshHomeBook(bookId));

  const handleHomeStart = (bookId: string, ref: CursorRef) =>
    runHomeAction(postHomeAction("/api/practice/start", ref), () => refreshHomeBook(bookId));

  // A tab book's row is selected while its tab is the one opened last; the
  // recording it belongs to is never loaded by it. A track's row is, too,
  // while a chip's tab of it is on screen without its recording.
  const homeIsSelected = useCallback(
    (ref: CursorRef) => (ref.kind === "tab" ? activeTabItemId === ref.id : isOnScreenRef(currentTrack, selectedVideo, homeChipTrackId, ref)),
    [currentTrack, selectedVideo, activeTabItemId, homeChipTrackId],
  );
  // The loaded exercise's row follows the player's speed as it changes. A
  // tab's speed is its own, not the player's.
  const homeLiveSpeed = useCallback(
    (ref: CursorRef) => (ref.kind === "tab" ? null : liveSpeedFor(currentTrack, selectedVideo, ref)),
    [currentTrack, selectedVideo],
  );

  const tabRowsFor = (owner: TabOwner) =>
    trackTabRows(
      owner.tabs ?? [],
      gpSongs.filter((g) => (isVideoOwner(owner) ? g.bookVideoId === owner.id : g.trackId === owner.id)),
    );

  /**
   * Opens an exercise's tabs. On Home they fill the practice panel, like the
   * book or the video (lib/practice/practiceSelection resolveHomeTab): the
   * player's ♫ shows the Guitar Tabs list, the Tab segment the tab shown
   * last (else the first, else the list), a chip or the picker that very
   * tab. Elsewhere — Lessons, or Home on a screen too narrow for the panel —
   * they open in the docked window as they always have.
   */
  const showTabsFor = (owner: TabOwner, request: HomeTabRequest) => {
    const panelOnScreen = typeof window !== "undefined" && window.matchMedia("(min-width: 1280px)").matches;
    if (tabsOpenInPanel(activeSection, panelOnScreen)) {
      const tabId = resolveHomeTab(tabRowsFor(owner), homeLastTabRef.current.get(owner.id) ?? null, request);
      if (tabId) homeLastTabRef.current.set(owner.id, tabId);
      setHomeTab({ owner, tabId });
      return;
    }
    setTabsInitialId(request.kind === "tab" ? request.id : null);
    setTabsOwner(owner);
  };

  // A recording of the tab book on screen: its tabs are that book's exercises
  // (click on, plays counted). A lesson video's tabs never are.
  const isTabBookOwner = (owner: TabOwner) => isTabBookRecording(selectedBookDetail, owner);

  /** Any tabs but a tab book's exercises (the player's ♫, a video's, a chip's): no tab book row stays selected. */
  const openTabsFor = (owner: TabOwner, request: HomeTabRequest) => {
    if (!isTabBookOwner(owner)) setActiveTabItemId(null);
    showTabsFor(owner, request);
  };

  /**
   * A tab book's exercise: its tab opens (click on) with the book at its
   * page, and its row is selected. In Lessons a loaded recording stays
   * loaded — the exercise's own is reference, one 🔊 away.
   */
  const showTabItem = (selection: TabSelection) => {
    setPdfPath(selection.pdfPath);
    lastAutoFlipPage.current = selection.pdfPage;
    setPdfPage(selection.pdfPage);
    setActiveTabItemId(selection.tab.id);
    showTabsFor(selection.owner, { kind: "tab", id: selection.tab.id });
  };

  /**
   * Home: a tab book's row, its book just fetched. Like any pick on Home it
   * replaces what was loaded (the player folds away) and its book becomes
   * the one on screen — the panel's tab counts as an exercise only when its
   * book is (isTabBookOwner), and the switch bar follows the item.
   */
  const openHomeTabItem = (selection: TabSelection, book: Book) => {
    applyPracticeSelection(tabItemPracticeSelection(selection), book);
    showTabItem(selection);
  };
  openHomeTabItemRef.current = openHomeTabItem;

  /**
   * A tab chip on a Lessons track row: like a click on the row, the track
   * loads (one already loaded keeps its playback and page), then the tab
   * opens in the docked window. Through a ref, so the memoised chapter rows
   * get a callback that never changes.
   */
  const openLessonTrackTab = (track: Track, rowId: string) => {
    if (currentTrack?.id !== track.id) handleTrackSelect(track);
    openTabsFor(track, { kind: "tab", id: rowId });
  };
  const openLessonTrackTabRef = useRef(openLessonTrackTab);
  openLessonTrackTabRef.current = openLessonTrackTab;
  const handleLessonTrackTab = useCallback((track: Track, rowId: string) => openLessonTrackTabRef.current(track, rowId), []);

  /** A tab chip on Home's list: its exercise need not be the loaded one. */
  const openHomeTabs = async (bookId: string, ref: CursorRef, initialTabId: string | null) => {
    const request = nextHomeTabs();
    try {
      const book = await fetchBookForHome(bookId);
      const owner: TabOwner | undefined = ref.kind === "video" ? findVideoInBook(book, ref.id) : findTrackInBook(book, ref.id);
      if (!owner || !request.isLatest()) return;
      // An exercise already on screen keeps its page and playback. Else a
      // track's recording stays unloaded (the player folds away, the book
      // waits behind the tab) and a video loads under it (chipSelection).
      if (!isOnScreenRef(currentTrack, selectedVideo, homeChipTrackId, ref)) {
        const selection = chipSelection(book, ref);
        if (selection) applyPracticeSelection(selection, book);
        if (ref.kind === "track") setHomeChipTrackId(ref.id);
      }
      openTabsFor(owner, initialTabId ? { kind: "tab", id: initialTabId } : { kind: "target" });
    } catch (error) {
      console.error("Failed to open the tab:", error);
    }
  };

  const handleGoToTabFromHome = async (row: PracticeTabRow) => {
    // A jam track's score already sits beside its recording.
    if (row.jamTrackId) {
      handleGoToTrackFromMetrics(null, row.jamTrackId, null, null);
      return;
    }
    if (!(row.trackId || row.bookVideoId) || !row.bookId) return;
    const ref: CursorRef = row.bookVideoId ? { kind: "video", id: row.bookVideoId } : { kind: "track", id: row.trackId! };
    await openHomeTabs(row.bookId, ref, row.id);
  };

  const handleHomeOpenBook = (book: PracticeBookCard) => {
    handleGoToTrackFromMetrics(null, null, book.authorId, book.id);
  };

  const handleHomeGoToOther = (item: PracticeItem) => {
    handleGoToTrackFromMetrics(item.trackId, item.jamTrackId, item.authorId, item.bookId, item.bookVideoId, item.videoId);
  };

  const handleJamTrackSelect = async (jamTrack: JamTrack) => {
    setCurrentJamTrackId(jamTrack.id);
    setCurrentTrack(null);
    setCurrentAuthorId(null);
    setCurrentBookId(null);

    updateJamTrackUrl(jamTrack.id);
  };

  // Search result handlers
  const handleSearchTrackSelect = async (result: SearchResultTrack) => {
    // Set selection state before navigating (handleTrackSelect reads these)
    setSelectedAuthorId(result.book.authorId);
    setSelectedBookId(result.book.id);
    updateLibraryUrl(result.book.authorId, result.book.id, result.id);
    router.push("/lessons");

    // Fetch book detail, then select the track
    const bookDetail = await fetchBookDetail(result.book.id);
    if (bookDetail) {
      const track = bookDetail.tracks.find(t => t.id === result.id)
        || bookDetail.chapters?.flatMap(ch => ch.tracks).find(t => t.id === result.id);
      if (track) {
        handleTrackSelect(track);
      }
    }
  };

  const handleSearchBookSelect = (result: SearchResultBook) => {
    const authorSummary: AuthorSummary = { id: result.authorId, name: result.author.name, books: [] };
    const bookSummary: BookSummary = {
      id: result.id, name: result.name, authorId: result.authorId,
      pdfPath: result.pdfPath, inProgress: false, trackCount: 0, coverTrackPath: null, customCoverPath: null,
    };
    handleBookSelect(bookSummary, authorSummary);
    router.push("/lessons");
  };

  const handleSearchJamTrackSelect = (result: SearchResultJamTrack) => {
    const jamTrack = jamTracks.find(jt => jt.id === result.id);
    if (jamTrack) {
      handleJamTrackSelect(jamTrack);
    }
    router.push("/jamtracks");
  };

  const handleMarkerAdd = async (
    trackId: string,
    name: string,
    timestamp: number,
  ) => {
    const isJamTrack = jamTracks.some(jt => jt.id === trackId);
    try {
      if (isJamTrack) {
        const response = await fetch(`/api/jamtracks/${trackId}/markers`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, timestamp }),
        });
        if (response.ok) {
          const newMarker: JamTrackMarker = await response.json();
          setJamTracks(prev =>
            prev.map(jt => jt.id === trackId ? { ...jt, markers: [...jt.markers, newMarker] } : jt)
          );
        }
        return;
      }
      const response = await fetch("/api/markers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackId, name, timestamp }),
      });
      if (response.ok) {
        const newMarker: Marker = await response.json();
        setCurrentTrack(prev =>
          prev?.id === trackId ? { ...prev, markers: [...prev.markers, newMarker] } : prev
        );
        updateTrackInBookDetail(trackId, t => ({ ...t, markers: [...t.markers, newMarker] }));
      }
    } catch (error) {
      console.error("Error adding marker:", error);
    }
  };

  const findJamTrackForMarker = (markerId: string): JamTrack | undefined =>
    jamTracks.find(jt => jt.markers.some(m => m.id === markerId));

  const handleMarkerUpdate = async (markerId: string, timestamp: number) => {
    const owningJamTrack = findJamTrackForMarker(markerId);
    try {
      if (owningJamTrack) {
        const response = await fetch(`/api/jamtracks/${owningJamTrack.id}/markers/${markerId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ timestamp }),
        });
        if (response.ok) {
          setJamTracks(prev => prev.map(jt =>
            jt.id === owningJamTrack.id
              ? { ...jt, markers: jt.markers.map(m => m.id === markerId ? { ...m, timestamp } : m) }
              : jt
          ));
        }
        return;
      }
      const response = await fetch(`/api/markers/${markerId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timestamp }),
      });
      if (response.ok) {
        const updateMarkers = (markers: Marker[]) =>
          markers.map(m => m.id === markerId ? { ...m, timestamp } : m);
        setCurrentTrack(prev =>
          prev ? { ...prev, markers: updateMarkers(prev.markers) } : prev
        );
        updateTrackInBookDetail(currentTrack?.id || '', t => ({ ...t, markers: updateMarkers(t.markers) }));
      }
    } catch (error) {
      console.error("Error updating marker:", error);
    }
  };

  const handleMarkerRename = async (markerId: string, name: string) => {
    const owningJamTrack = findJamTrackForMarker(markerId);
    try {
      if (owningJamTrack) {
        const response = await fetch(`/api/jamtracks/${owningJamTrack.id}/markers/${markerId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        });
        if (response.ok) {
          setJamTracks(prev => prev.map(jt =>
            jt.id === owningJamTrack.id
              ? { ...jt, markers: jt.markers.map(m => m.id === markerId ? { ...m, name } : m) }
              : jt
          ));
        }
        return;
      }
      const response = await fetch(`/api/markers/${markerId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (response.ok) {
        const updateMarkers = (markers: Marker[]) =>
          markers.map(m => m.id === markerId ? { ...m, name } : m);
        setCurrentTrack(prev =>
          prev ? { ...prev, markers: updateMarkers(prev.markers) } : prev
        );
        updateTrackInBookDetail(currentTrack?.id || '', t => ({ ...t, markers: updateMarkers(t.markers) }));
      }
    } catch (error) {
      console.error("Error renaming marker:", error);
    }
  };

  const handleMarkerDelete = async (markerId: string) => {
    const owningJamTrack = findJamTrackForMarker(markerId);
    try {
      if (owningJamTrack) {
        const response = await fetch(`/api/jamtracks/${owningJamTrack.id}/markers/${markerId}`, {
          method: "DELETE",
        });
        if (response.ok) {
          setJamTracks(prev => prev.map(jt =>
            jt.id === owningJamTrack.id
              ? { ...jt, markers: jt.markers.filter(m => m.id !== markerId) }
              : jt
          ));
        }
        return;
      }
      const response = await fetch(`/api/markers/${markerId}`, {
        method: "DELETE",
      });
      if (response.ok) {
        const removeMarker = (markers: Marker[]) => markers.filter(m => m.id !== markerId);
        setCurrentTrack(prev =>
          prev ? { ...prev, markers: removeMarker(prev.markers) } : prev
        );
        updateTrackInBookDetail(currentTrack?.id || '', t => ({ ...t, markers: removeMarker(t.markers) }));
      }
    } catch (error) {
      console.error("Error deleting marker:", error);
    }
  };

  const handleMarkersClear = async (trackId: string) => {
    const isJamTrack = jamTracks.some(jt => jt.id === trackId);
    try {
      if (isJamTrack) {
        const response = await fetch(`/api/jamtracks/${trackId}/markers/clear`, {
          method: "DELETE",
        });
        if (response.ok) {
          setJamTracks(prev => prev.map(jt =>
            jt.id === trackId ? { ...jt, markers: [] } : jt
          ));
        }
        return;
      }
      const response = await fetch(`/api/markers/clear/${trackId}`, {
        method: "DELETE",
      });
      if (response.ok) {
        setCurrentTrack(prev =>
          prev?.id === trackId ? { ...prev, markers: [] } : prev
        );
        updateTrackInBookDetail(trackId, t => ({ ...t, markers: [] }));
      }
    } catch (error) {
      console.error("Error clearing markers:", error);
    }
  };

  const handleLoopSave = async (
    trackId: string,
    name: string,
    startTime: number,
    endTime: number
  ) => {
    const isJamTrack = jamTracks.some(jt => jt.id === trackId);
    try {
      if (isJamTrack) {
        const response = await fetch(`/api/jamtracks/${trackId}/loops`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, startTime, endTime }),
        });
        if (response.ok) {
          const newLoop: JamTrackLoop = await response.json();
          setJamTracks(prev =>
            prev.map(jt => jt.id === trackId ? { ...jt, loops: [...jt.loops, newLoop] } : jt)
          );
        }
        return;
      }
      const response = await fetch("/api/loops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackId, name, startTime, endTime }),
      });
      if (response.ok) {
        const newLoop: SavedLoop = await response.json();
        setCurrentTrack(prev =>
          prev?.id === trackId ? { ...prev, loops: [...prev.loops, newLoop] } : prev
        );
        updateTrackInBookDetail(trackId, t => ({ ...t, loops: [...t.loops, newLoop] }));
      }
    } catch (error) {
      console.error("Error saving loop:", error);
    }
  };

  const findJamTrackForLoop = (loopId: string): JamTrack | undefined =>
    jamTracks.find(jt => jt.loops.some(l => l.id === loopId));

  const handleLoopDelete = async (loopId: string) => {
    const owningJamTrack = findJamTrackForLoop(loopId);
    try {
      if (owningJamTrack) {
        const response = await fetch(`/api/jamtracks/${owningJamTrack.id}/loops/${loopId}`, {
          method: "DELETE",
        });
        if (response.ok) {
          setJamTracks(prev => prev.map(jt =>
            jt.id === owningJamTrack.id
              ? { ...jt, loops: jt.loops.filter(l => l.id !== loopId) }
              : jt
          ));
        }
        return;
      }
      const response = await fetch(`/api/loops/${loopId}`, { method: "DELETE" });
      if (response.ok) {
        const removeLoop = (loops: SavedLoop[]) => loops.filter(l => l.id !== loopId);
        setCurrentTrack(prev =>
          prev ? { ...prev, loops: removeLoop(prev.loops) } : prev
        );
        updateTrackInBookDetail(currentTrack?.id || '', t => ({ ...t, loops: removeLoop(t.loops) }));
      }
    } catch (error) {
      console.error("Error deleting loop:", error);
    }
  };

  const updateVideoInBookDetail = useCallback(
    (videoId: string, updater: (video: BookVideo) => BookVideo) => {
      setSelectedBookDetail(prev => {
        if (!prev) return prev;
        // Not one of this book's videos (callers may pass any id, e.g. a
        // speed event for a track): leave the detail untouched, no re-render.
        const isOurs = prev.videos?.some(v => v.id === videoId)
          || prev.chapters?.some(ch => ch.videos?.some(v => v.id === videoId));
        if (!isOurs) return prev;
        const newVideos = prev.videos?.map(v => (v.id === videoId ? updater(v) : v));
        let chaptersChanged = false;
        const newChapters = prev.chapters?.map(ch => {
          if (!ch.videos?.some(v => v.id === videoId)) return ch;
          chaptersChanged = true;
          return { ...ch, videos: ch.videos.map(v => (v.id === videoId ? updater(v) : v)) };
        });
        return {
          ...prev,
          videos: newVideos,
          ...(chaptersChanged ? { chapters: newChapters } : {}),
        };
      });
    },
    []
  );

  const applyVideoMarkers = (
    videoId: string,
    updater: (markers: BookVideoMarker[]) => BookVideoMarker[]
  ) => {
    setSelectedVideo(prev =>
      prev?.id === videoId ? { ...prev, markers: updater(prev.markers ?? []) } : prev
    );
    updateVideoInBookDetail(videoId, v => ({ ...v, markers: updater(v.markers ?? []) }));
  };

  // Apply an update to the book detail's tracks, both the loose ones and those
  // nested in chapters. `update` must return the same array reference when it
  // changes nothing, so an unrelated track's save doesn't re-render the book.
  const updateTracksInBookDetail = useCallback(
    (update: (tracks: Track[]) => Track[]) => {
      setSelectedBookDetail(prev => {
        if (!prev) return prev;
        const newTracks = update(prev.tracks ?? []);
        let chaptersChanged = false;
        const newChapters = prev.chapters?.map(ch => {
          const chTracks = update(ch.tracks ?? []);
          if (chTracks === ch.tracks) return ch;
          chaptersChanged = true;
          return { ...ch, tracks: chTracks };
        });
        if (newTracks === prev.tracks && !chaptersChanged) return prev;
        return {
          ...prev,
          tracks: newTracks,
          ...(chaptersChanged ? { chapters: newChapters } : {}),
        };
      });
    },
    []
  );

  // Keep the in-memory track in step with the volume BottomPlayer just saved,
  // so re-selecting it restores the new volume instead of the one the last
  // library fetch returned. Same for playback speed below.
  const handleTrackVolumeChange = useCallback((trackId: string, volume: number) => {
    const clamped = clampTrackVolume(volume);
    setJamTracks(prev => applySavedVolume(prev, trackId, clamped));
    setCurrentTrack(prev => (prev?.id === trackId ? { ...prev, volume: clamped } : prev));
    updateTracksInBookDetail(tracks => applySavedVolume(tracks, trackId, clamped));
  }, [updateTracksInBookDetail]);

  const handleTrackPlaybackSpeedChange = useCallback((trackId: string, speed: number) => {
    const clamped = clampPlaybackSpeed(speed);
    setJamTracks(prev => applySavedPlaybackSpeed(prev, trackId, clamped));
    setCurrentTrack(prev =>
      prev?.id === trackId ? { ...prev, playbackSpeed: clamped } : prev
    );
    updateTracksInBookDetail(tracks => applySavedPlaybackSpeed(tracks, trackId, clamped));
  }, [updateTracksInBookDetail]);

  // "Link speed to tabs" (lib/speedLink). The flag lives on the lesson track
  // or video, so every copy the page holds has to hear about it: the playing
  // track or selected video (the player's 🔗), the book's list, and the
  // Guitar Tabs list's snapshot (the toggle). By id alone, because the unlink
  // event carries nothing else; ids are UUIDs, so a track's never matches a
  // video's.
  const setSpeedLink = useCallback((id: string, linked: boolean) => {
    const apply = <T extends TabOwner>(o: T): T =>
      !!o.linkSpeedToTabs === linked ? o : { ...o, linkSpeedToTabs: linked };
    setCurrentTrack(prev => (prev?.id === id ? apply(prev) : prev));
    setSelectedVideo(prev => (prev?.id === id ? apply(prev) : prev));
    setTabsOwner(prev => (prev?.id === id ? apply(prev) : prev));
    // Home's panel holds its own copy of the exercise: keep its 🔗 switch current.
    setHomeTab(prev => withHomeTabOwner(prev, id, apply));
    updateTrackInBookDetail(id, apply);
    updateVideoInBookDetail(id, apply);
  }, [updateTrackInBookDetail, updateVideoInBookDetail]);

  // A lesson video's speed can change outside the page's own handlers — its
  // row's speed pill clears it (saving null, announcing 100). Mirror every
  // such change into the page's copies of that video, or selecting it again
  // later would hand the player the old speed. Track ids are ignored:
  // updateVideoInBookDetail leaves the detail alone for an id it lacks.
  useEffect(() => {
    const onSpeed = (event: Event) => {
      const { trackId: id, speed } = (event as CustomEvent<{ trackId: string; speed: number }>).detail;
      const apply = (v: BookVideo) => (v.playbackSpeed === speed ? v : { ...v, playbackSpeed: speed });
      setSelectedVideo(prev => (prev?.id === id ? apply(prev) : prev));
      updateVideoInBookDetail(id, apply);
    };
    window.addEventListener('playbackSpeedChange', onSpeed);
    return () => window.removeEventListener('playbackSpeedChange', onSpeed);
  }, [updateVideoInBookDetail]);

  // Clearing a row's speed pill switches the link off. The server unlinks on
  // that same save; this keeps the page from waiting for a refetch to agree.
  // (The player's speed control does not unlink: it lasts until reload.)
  useEffect(() => {
    const onUnlinked = (event: Event) => {
      setSpeedLink((event as CustomEvent<SpeedUnlinkedDetail>).detail.trackId, false);
    };
    window.addEventListener(SPEED_UNLINKED_EVENT, onUnlinked);
    return () => window.removeEventListener(SPEED_UNLINKED_EVENT, onUnlinked);
  }, [setSpeedLink]);

  // The speed each track or video is playing at right now, by id, from every
  // `playbackSpeedChange` (players on load and on a hand-set speed, the
  // linked push). On a linked song a hand-set speed is not stored — it lasts
  // until reload — so switching the link off has to send it, or the speed you
  // hear is lost and the slowest tab's comes back.
  const liveSpeedsRef = useRef(new Map<string, number>());
  useEffect(() => {
    const onSpeed = (event: Event) => {
      const { trackId: id, speed } = (event as CustomEvent<{ trackId: string; speed: number }>).detail;
      liveSpeedsRef.current.set(id, speed);
    };
    window.addEventListener('playbackSpeedChange', onSpeed);
    return () => window.removeEventListener('playbackSpeedChange', onSpeed);
  }, []);

  const handleSpeedLinkToggle = useCallback(async (owner: TabOwner, linked: boolean) => {
    setSpeedLink(owner.id, linked);
    const live = linked ? undefined : liveSpeedsRef.current.get(owner.id);
    try {
      const res = await fetch(speedLinkApiPath(owner), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          live === undefined ? { linkSpeedToTabs: linked } : { linkSpeedToTabs: linked, playbackSpeed: live }
        ),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (error) {
      console.error("Failed to save the speed link:", error);
      setSpeedLink(owner.id, !linked);
    }
  }, [setSpeedLink]);

  // The Guitar Tabs list worked out a new speed for a linked exercise: mirror
  // it into the page's copies and the open player (BottomPlayer or
  // VideoPlayer, both listening on `playbackSpeedChange` by id). Nothing is
  // saved here — the server stored the same value when the tab itself was
  // saved (lib/speedLinkSync), or when the link was switched on.
  const handleLinkedSpeed = useCallback((owner: TabOwner, speed: number) => {
    const clamped = clampPlaybackSpeed(speed);
    if (isVideoOwner(owner)) {
      setSelectedVideo(prev => (prev?.id === owner.id ? { ...prev, playbackSpeed: clamped } : prev));
      updateVideoInBookDetail(owner.id, v => ({ ...v, playbackSpeed: clamped }));
    } else {
      handleTrackPlaybackSpeedChange(owner.id, clamped);
    }
    window.dispatchEvent(new CustomEvent('playbackSpeedChange', {
      detail: { trackId: owner.id, speed: clamped },
    }));
  }, [handleTrackPlaybackSpeedChange, updateVideoInBookDetail]);

  const handleVideoVolumeChange = (videoId: string, volume: number) => {
    setSelectedVideo(prev => (prev?.id === videoId ? { ...prev, volume } : prev));
    updateVideoInBookDetail(videoId, v => ({ ...v, volume }));
  };

  const handleVideoPlaybackSpeedChange = (videoId: string, playbackSpeed: number) => {
    setSelectedVideo(prev => (prev?.id === videoId ? { ...prev, playbackSpeed } : prev));
    updateVideoInBookDetail(videoId, v => ({ ...v, playbackSpeed }));
  };

  const handleVideoMarkerAdd = async (
    bookId: string,
    videoId: string,
    name: string,
    timestamp: number
  ) => {
    try {
      const response = await fetch(`/api/books/${bookId}/videos/${videoId}/markers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, timestamp }),
      });
      if (response.ok) {
        const newMarker: BookVideoMarker = await response.json();
        applyVideoMarkers(videoId, markers => [...markers, newMarker]);
      }
    } catch (error) {
      console.error("Error adding video marker:", error);
    }
  };

  const handleVideoMarkerRename = async (
    bookId: string,
    videoId: string,
    markerId: string,
    name: string
  ) => {
    try {
      const response = await fetch(
        `/api/books/${bookId}/videos/${videoId}/markers/${markerId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        }
      );
      if (response.ok) {
        applyVideoMarkers(videoId, markers =>
          markers.map(m => (m.id === markerId ? { ...m, name } : m))
        );
      }
    } catch (error) {
      console.error("Error renaming video marker:", error);
    }
  };

  const handleVideoMarkerDelete = async (
    bookId: string,
    videoId: string,
    markerId: string
  ) => {
    try {
      const response = await fetch(
        `/api/books/${bookId}/videos/${videoId}/markers/${markerId}`,
        { method: "DELETE" }
      );
      if (response.ok) {
        applyVideoMarkers(videoId, markers => markers.filter(m => m.id !== markerId));
      }
    } catch (error) {
      console.error("Error deleting video marker:", error);
    }
  };

  const handleVideoMarkersClear = async (bookId: string, videoId: string) => {
    try {
      const response = await fetch(
        `/api/books/${bookId}/videos/${videoId}/markers/clear`,
        { method: "DELETE" }
      );
      if (response.ok) {
        applyVideoMarkers(videoId, () => []);
      }
    } catch (error) {
      console.error("Error clearing video markers:", error);
    }
  };

  // A lesson exercise's scored tabs changed: change every copy the page
  // holds — the book's list, and the playing track or the selected video.
  // The Guitar Tabs list keeps its own copy, seeded when it opened.
  const updateOwnerTabs = (owner: TabOwner, change: (tabs: TrackTab[]) => TrackTab[]) => {
    if (isVideoOwner(owner)) {
      updateVideoInBookDetail(owner.id, v => ({ ...v, tabs: change(v.tabs ?? []) }));
      setSelectedVideo(prev =>
        prev?.id === owner.id ? { ...prev, tabs: change(prev.tabs ?? []) } : prev
      );
    } else {
      updateTrackInBookDetail(owner.id, t => ({ ...t, tabs: change(t.tabs ?? []) }));
      setCurrentTrack(prev =>
        prev?.id === owner.id ? { ...prev, tabs: change(prev.tabs ?? []) } : prev
      );
    }
  };

  const handleTabCreate = async (
    owner: TabOwner,
    name: string,
    alphatex: string | null,
    tempo: number
  ) => {
    const res = await fetch(tabsApiPath(owner), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, alphatex, tempo }),
    });
    const tab: TrackTab = await res.json();
    updateOwnerTabs(owner, tabs => [...tabs, tab]);
    return tab;
  };

  // By the tab's own exercise, not the current one: a tab can be open while
  // another track is playing, or on Home with nothing selected at all.
  const handleTabUpdate = async (owner: TabOwner, tabId: string, updates: { name?: string; alphatex?: string | null; tempo?: number; playbackSpeed?: number | null }) => {
    await fetch(`${tabsApiPath(owner)}/${tabId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    updateOwnerTabs(owner, tabs => tabs.map(t => (t.id === tabId ? { ...t, ...updates } : t)));
  };

  const handleTabDelete = async (owner: TabOwner, tabId: string) => {
    await fetch(`${tabsApiPath(owner)}/${tabId}`, {
      method: "DELETE",
    });
    updateOwnerTabs(owner, tabs => tabs.filter(t => t.id !== tabId));
  };

  const handleMetadataUpdate = async (
    trackId: string,
    title: string,
    authorName: string,
    bookName: string,
    trackNumber: number,
    pdfPage?: number | null,
    tempo?: number | null,
    timeSignature?: string,
    chapterId?: string | null
  ) => {
    const response = await fetch(`/api/tracks/${trackId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, author: authorName, book: bookName, trackNumber, pdfPage, tempo, timeSignature }),
    });

    if (!response.ok) {
      throw new Error("Failed to update metadata");
    }

    // Update chapterId separately using PATCH
    if (chapterId !== undefined) {
      await fetch(`/api/tracks/${trackId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId }),
      });
    }

    // Fetch library to refresh all data - derived states will update automatically
    await fetchLibrary();
  };

  const handleTempoChange = async (tempo: number | null, timeSignature: string) => {
    if (currentJamTrack) {
      try {
        const response = await fetch(`/api/jamtracks/${currentJamTrack.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tempo, timeSignature }),
        });

        if (!response.ok) {
          throw new Error("Failed to update jam track tempo");
        }

        setJamTracks(prev => prev.map(jt =>
          jt.id === currentJamTrack.id ? { ...jt, tempo, timeSignature } : jt
        ));
      } catch (error) {
        console.error("Error updating jam track tempo:", error);
      }
      return;
    }

    if (!currentTrack) return;

    try {
      const response = await fetch(`/api/tracks/${currentTrack.id}/tempo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tempo, timeSignature }),
      });

      if (!response.ok) {
        throw new Error("Failed to update tempo");
      }

      setCurrentTrack(prev =>
        prev?.id === currentTrack.id ? { ...prev, tempo, timeSignature } : prev
      );
      updateTrackInBookDetail(currentTrack.id, t => ({ ...t, tempo, timeSignature }));
    } catch (error) {
      console.error("Error updating tempo:", error);
    }
  };

  const handleBookUpdate = async (
    bookId: string,
    bookName: string,
    authorName: string
  ) => {
    const response = await fetch(`/api/books/${bookId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookName, authorName }),
    });

    if (!response.ok) {
      throw new Error("Failed to update book metadata");
    }

    await fetchLibrary();
  };

  const handleBookDelete = async (bookId: string) => {
    const response = await fetch(`/api/books/${bookId}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      throw new Error("Failed to delete book");
    }

    // Clear selection if the deleted book was selected
    if (selectedBookId === bookId) {
      setSelectedBookId(null);
      setSelectedBookDetail(null);
    }

    await fetchLibrary();
  };

  const handleBookResetProgress = async (bookId: string) => {
    const response = await fetch(`/api/books/${bookId}/reset-progress`, {
      method: "POST",
    });

    if (!response.ok) {
      throw new Error("Failed to reset book progress");
    }

    await fetchLibrary();
    // Refresh book detail so the track/video rows drop their status badges
    if (selectedBookId === bookId) {
      const detailRes = await fetch(`/api/books/${bookId}/detail`);
      if (detailRes.ok) {
        setSelectedBookDetail(await detailRes.json());
      }
    }
  };

  const handleCoverUpload = async (bookId: string, file: File) => {
    const formData = new FormData();
    formData.append("cover", file);
    const response = await fetch(`/api/books/${bookId}/cover`, {
      method: "POST",
      body: formData,
    });
    if (!response.ok) {
      throw new Error("Failed to upload cover");
    }
    await fetchLibrary();
    // Refresh book detail if currently viewing this book
    if (selectedBookId === bookId) {
      const detailRes = await fetch(`/api/books/${bookId}/detail`);
      if (detailRes.ok) {
        setSelectedBookDetail(await detailRes.json());
      }
    }
  };

  const handleCoverUploadFromUrl = async (bookId: string, url: string) => {
    const response = await fetch(`/api/books/${bookId}/cover`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data?.error || "Failed to upload cover from URL");
    }
    await fetchLibrary();
    if (selectedBookId === bookId) {
      const detailRes = await fetch(`/api/books/${bookId}/detail`);
      if (detailRes.ok) {
        setSelectedBookDetail(await detailRes.json());
      }
    }
  };

  const handleCoverDelete = async (bookId: string) => {
    const response = await fetch(`/api/books/${bookId}/cover`, {
      method: "DELETE",
    });
    if (!response.ok) {
      throw new Error("Failed to delete cover");
    }
    await fetchLibrary();
    if (selectedBookId === bookId) {
      const detailRes = await fetch(`/api/books/${bookId}/detail`);
      if (detailRes.ok) {
        setSelectedBookDetail(await detailRes.json());
      }
    }
  };

  const handleBookInProgress = async (bookId: string, inProgress: boolean) => {
    const response = await fetch(`/api/books/${bookId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inProgress }),
    });

    if (!response.ok) {
      throw new Error("Failed to update book in-progress status");
    }

    // Update lightweight authors data - only clone the author that contains the target book
    setAuthors((prevAuthors) =>
      prevAuthors.map((author) => {
        if (!author.books.some(b => b.id === bookId)) return author;
        return {
          ...author,
          books: author.books.map((book) =>
            book.id === bookId ? { ...book, inProgress } : book
          ),
        };
      })
    );
    // Update book detail if it's the currently selected book
    setSelectedBookDetail(prev =>
      prev?.id === bookId ? { ...prev, inProgress } : prev
    );
    // Starting a book with nothing picked marks its first unfinished
    // exercise on the server: fetch so the list shows it.
    if (inProgress) {
      fetchLibrary();
      if (selectedBookDetail?.id === bookId) fetchBookDetail(bookId);
    }
  };

  const handleBookPractiseFromTabs = async (bookId: string, practiseFromTabs: boolean) => {
    const response = await fetch(`/api/books/${bookId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ practiseFromTabs }),
    });

    if (!response.ok) {
      throw new Error("Failed to switch Practise from tabs");
    }

    // Switching on may mark tabs in progress (the book's place carried over).
    if (selectedBookDetail?.id === bookId) await fetchBookDetail(bookId);
    fetchLibrary();
  };

  const handleTrackComplete = async (trackId: string, completed: boolean) => {
    const response = await fetch(`/api/tracks/${trackId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed }),
    });

    if (!response.ok) {
      throw new Error("Failed to update track completed status");
    }

    setCurrentTrack(prev =>
      prev?.id === trackId ? { ...prev, completed, inProgress: completed ? false : prev?.inProgress ?? false } : prev
    );
    updateTrackInBookDetail(trackId, t => ({ ...t, completed, inProgress: completed ? false : t.inProgress }));

    // Refresh when the server may have changed other rows too: completing
    // an exercise in a book being worked through marks the next one in
    // progress (lib/bookCursorSync), and a linked video follows its track.
    const track = selectedBookDetail?.tracks.find(t => t.id === trackId)
      || selectedBookDetail?.chapters?.flatMap(ch => ch.tracks).find(t => t.id === trackId);
    if ((completed || track?.sourceVideoId) && selectedBookDetail) {
      fetchBookDetail(selectedBookDetail.id);
      fetchLibrary();
    }
  };

  const handleTrackInProgress = async (trackId: string, inProgress: boolean) => {
    const response = await fetch(`/api/tracks/${trackId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inProgress }),
    });

    if (!response.ok) {
      throw new Error("Failed to update track in-progress status");
    }

    setCurrentTrack(prev =>
      prev?.id === trackId ? { ...prev, inProgress, completed: inProgress ? false : prev?.completed ?? false } : prev
    );
    updateTrackInBookDetail(trackId, t => ({ ...t, inProgress, completed: inProgress ? false : t.completed }));

    // If linked to a video, refresh book detail to pick up synced video status
    const track = selectedBookDetail?.tracks.find(t => t.id === trackId)
      || selectedBookDetail?.chapters?.flatMap(ch => ch.tracks).find(t => t.id === trackId);
    if (track?.sourceVideoId && selectedBookDetail) {
      fetchBookDetail(selectedBookDetail.id);
      fetchLibrary();
    }
  };

  const handleTrackFavorite = async (trackId: string, favorite: boolean) => {
    const response = await fetch(`/api/tracks/${trackId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ favorite }),
    });

    if (!response.ok) {
      throw new Error("Failed to update track favorite status");
    }

    setCurrentTrack(prev =>
      prev?.id === trackId ? { ...prev, favorite } : prev
    );
    updateTrackInBookDetail(trackId, t => ({ ...t, favorite }));
  };

  const handleTrackNotesUpdate = async (trackId: string, notes: string | null) => {
    const response = await fetch(`/api/tracks/${trackId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes }),
    });

    if (!response.ok) {
      throw new Error("Failed to update track notes");
    }

    setCurrentTrack(prev =>
      prev?.id === trackId ? { ...prev, notes } : prev
    );
    updateTrackInBookDetail(trackId, t => ({ ...t, notes }));
  };

  const handleVideoNotesUpdate = async (bookId: string, videoId: string, notes: string | null) => {
    const video = selectedBookDetail?.videos?.find(v => v.id === videoId)
      || selectedBookDetail?.chapters?.flatMap(ch => ch.videos).find(v => v.id === videoId);
    if (!video) return;

    const response = await fetch(`/api/books/${bookId}/videos/${videoId}/update`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: video.filename, sortOrder: video.sortOrder, notes }),
    });

    if (response.ok) {
      await fetchBookDetail(bookId);
    }
  };

  const handleAssignPdfPage = async (trackId: string, page: number) => {
    const response = await fetch(`/api/tracks/${trackId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pdfPage: page }),
    });

    if (!response.ok) {
      throw new Error("Failed to assign PDF page");
    }

    setCurrentTrack(prev =>
      prev?.id === trackId ? { ...prev, pdfPage: page } : prev
    );
    updateTrackInBookDetail(trackId, t => ({ ...t, pdfPage: page }));
  };

  // ── Tab books (Book.practiseFromTabs) ──────────────────────────────
  // The book's exercises are its recordings' tabs. Opening one shows the tab
  // (click on) with the book at its page; the recording stays unloaded — it
  // is reference, one 🔊 away.

  const handleTabItemOpen = (row: TabBookRow) => {
    if (!selectedBookDetail) return;
    const selection = tabSelection(selectedBookDetail, row.tab.id);
    if (selection) showTabItem(selection);
  };

  // 🔊: the recording plays from the exercise's marker, with the book
  // staying at the exercise's page rather than the recording's. An open tab
  // stays open; the keyboard goes to the recording (lib/playerFocus), as a
  // click into it would.
  const handleTabItemListen = (row: TabBookRow) => {
    if (!row.marker) return;
    handleTrackSelect(row.track);
    if (row.page !== null) {
      lastAutoFlipPage.current = row.page;
      setPdfPage(row.page);
    }
    focusPlayer("audio");
    // Set before the track-change effect runs, which keeps it (and the page
    // it carries) for this recording.
    const { state, seek } = listen(seekStateRef.current, { trackId: row.track.id, time: row.marker.timestamp, page: row.page });
    seekStateRef.current = state;
    if (seek) seekFnRef.current?.(seek.time, seek.play);
  };

  const patchTabItem = async (
    row: TabBookRow,
    patch: { name?: string; pdfPage?: number | null; chapterId?: string | null; completed?: boolean; inProgress?: boolean }
  ) => {
    const response = await fetch(`/api/tracks/${row.track.id}/tabs/${row.tab.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!response.ok) {
      throw new Error("Failed to update the exercise");
    }
    // Refetch: completing one may mark the next in progress on the server.
    if (selectedBookDetail) await fetchBookDetail(selectedBookDetail.id);
  };

  const handleTabItemProgress = (row: TabBookRow, patch: { completed?: boolean; inProgress?: boolean }) =>
    patchTabItem(row, patch);

  const handleTabItemAssignPage = (row: TabBookRow, page: number) => patchTabItem(row, { pdfPage: page });

  const handleTabItemSave = (row: TabBookRow, name: string, pdfPage: number | null, chapterId: string | null) =>
    patchTabItem(row, { name, pdfPage, chapterId });

  // Drag onto a chapter, or "Move to…": the tab lists under that chapter.
  const handleTabItemMoveToChapter = async (row: TabBookRow, chapterId: string | null) => {
    try {
      await patchTabItem(row, { chapterId });
    } catch (error) {
      console.error("Failed to move the exercise:", error);
      alert("Failed to move the exercise to that chapter");
    }
  };

  // A tab book's rows grey out once played today, as Home's do: refetch the
  // book when a play is recorded (playing a tab in it counts).
  const tabBookInLessons = activeSection === 'lessons' && selectedBookDetail?.practiseFromTabs ? selectedBookDetail.id : null;
  useEffect(() => {
    if (!tabBookInLessons) return;
    const onPlayed = () => fetchBookDetail(tabBookInLessons);
    window.addEventListener(PRACTICE_PLAYED_EVENT, onPlayed);
    return () => window.removeEventListener(PRACTICE_PLAYED_EVENT, onPlayed);
  }, [tabBookInLessons, fetchBookDetail]);

  // PDF handlers
  const handlePdfUpload = async (bookId: string, file: File) => {
    const formData = new FormData();
    formData.append("pdf", file);

    try {
      const response = await fetch(`/api/books/${bookId}/pdf`, {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        await fetchLibrary();
      }
    } catch (error) {
      console.error("Error uploading PDF:", error);
    }
  };

  const handlePdfDelete = async (bookId: string) => {
    try {
      const response = await fetch(`/api/books/${bookId}/pdf`, {
        method: "DELETE",
      });

      if (response.ok) {
        await fetchLibrary();
        setPdfPath(null);
      }
    } catch (error) {
      console.error("Error deleting PDF:", error);
    }
  };

  const handleAudioUploadForBook = async (bookId: string, files: FileList) => {
    const formData = new FormData();
    for (let i = 0; i < files.length; i++) {
      formData.append("files", files[i]);
    }
    try {
      const response = await fetch(`/api/books/${bookId}/tracks`, {
        method: "POST",
        body: formData,
      });
      if (response.ok) {
        await fetchLibrary();
      }
    } catch (error) {
      console.error("Error uploading audio for book:", error);
    }
  };

  // One request per file, in order: videos are large, and the route reads
  // each one into memory. The book refreshes once, after the last.
  const handleVideoUpload = async (
    bookId: string,
    files: File[],
    onProgress?: (done: number, total: number) => void,
  ) => {
    let uploaded = 0;
    for (const [i, file] of files.entries()) {
      const formData = new FormData();
      formData.append("video", file);
      try {
        const response = await fetch(`/api/books/${bookId}/videos`, {
          method: "POST",
          body: formData,
        });
        if (response.ok) uploaded++;
        else console.error(`Failed to upload ${file.name}: HTTP ${response.status}`);
      } catch (error) {
        console.error(`Error uploading ${file.name}:`, error);
      }
      onProgress?.(i + 1, files.length);
    }
    if (uploaded > 0) await fetchLibrary();
  };

  const handleVideoDelete = async (bookId: string, videoId: string) => {
    try {
      const response = await fetch(`/api/books/${bookId}/videos/${videoId}`, {
        method: "DELETE",
      });

      if (response.ok) {
        await fetchLibrary();
      }
    } catch (error) {
      console.error("Error deleting video:", error);
    }
  };

  const handleVideoUpdate = async (
    bookId: string,
    videoId: string,
    filename: string,
    sortOrder: number,
    title?: string | null,
    trackNumber?: number | null,
    pdfPage?: number | null,
    chapterId?: string | null,
    completed?: boolean
  ) => {
    try {
      const response = await fetch(`/api/books/${bookId}/videos/${videoId}/update`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ filename, sortOrder, title, trackNumber, pdfPage, chapterId, completed }),
      });

      if (response.ok) {
        await fetchLibrary();
      } else {
        const data = await response.json();
        alert(data.error || "Failed to update video");
      }
    } catch (error) {
      console.error("Error updating video:", error);
      alert("Failed to update video");
    }
  };

  const handleVideoComplete = async (bookId: string, videoId: string, completed: boolean) => {
    // Get the current video to pass its required fields - search both book-level and chapter videos
    const video = selectedBookDetail?.videos?.find(v => v.id === videoId)
      || selectedBookDetail?.chapters?.flatMap(ch => ch.videos).find(v => v.id === videoId);
    if (!video) return;

    await handleVideoUpdate(
      bookId,
      videoId,
      video.filename,
      video.sortOrder,
      video.title,
      video.trackNumber,
      video.pdfPage,
      video.chapterId,
      completed
    );

    // Refresh when the server may have changed other rows too: completing
    // marks the book's next exercise in progress (lib/bookCursorSync), and
    // an extracted track follows its video.
    if (completed || video.extractedTrackId) {
      fetchBookDetail(bookId);
    }
    if (completed) fetchLibrary();
  };

  const handleVideoInProgress = async (bookId: string, videoId: string, inProgress: boolean) => {
    const video = selectedBookDetail?.videos?.find(v => v.id === videoId)
      || selectedBookDetail?.chapters?.flatMap(ch => ch.videos).find(v => v.id === videoId);
    if (!video) return;

    const response = await fetch(`/api/books/${bookId}/videos/${videoId}/update`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: video.filename, sortOrder: video.sortOrder, inProgress }),
    });

    if (response.ok) {
      await fetchLibrary();
      // Refresh book detail to pick up synced track status
      if (video.extractedTrackId) {
        fetchBookDetail(bookId);
      }
    }
  };

  const handleExtractAudio = async (video: BookVideo) => {
    if (extractingVideoId) return;
    setExtractingVideoId(video.id);
    try {
      const response = await fetch(
        `/api/books/${video.bookId}/videos/${video.id}/extract-audio`,
        { method: "POST" }
      );
      const data = await response.json();
      if (response.ok) {
        await fetchLibrary();
        // Refresh book detail to pick up the new track with sourceVideoId link
        fetchBookDetail(video.bookId);
      } else {
        alert(data.error || "Failed to extract audio");
      }
    } catch (error) {
      console.error("Error extracting audio:", error);
      alert("Failed to extract audio from video");
    } finally {
      setExtractingVideoId(null);
    }
  };

  const handleBulkVideoUpload = async (files: File[], authorName: string, bookName: string) => {
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append("authorName", authorName);
        formData.append("bookName", bookName);
        formData.append("videos", file);

        const response = await fetch("/api/videos/upload", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || `Failed to upload ${file.name}`);
        }
      }
      await fetchLibrary();
    } catch (error) {
      console.error("Error uploading videos:", error);
      throw error;
    }
  };

  const handlePdfConvert = async (bookId: string) => {
    try {
      const response = await fetch(`/api/books/${bookId}/pdf`, {
        method: "PATCH",
      });

      if (response.ok) {
        // Increment version to bust the cache and force reload
        setPdfVersion((v) => v + 1);
      } else {
        const data = await response.json();
        console.error("PDF conversion failed:", data.error);
      }
    } catch (error) {
      console.error("Error converting PDF:", error);
    }
  };

  const handleShowPdf = (bookPdfPath: string, page?: number) => {
    setPdfPath(bookPdfPath);
    if (page) {
      setPdfPage(page);
    }
  };

  // Jam Track handlers
  const handleJamTrackUpdate = async (
    jamTrackId: string,
    title: string,
    tempo: number | null,
    timeSignature: string
  ) => {
    const response = await fetch(`/api/jamtracks/${jamTrackId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, tempo, timeSignature }),
    });

    if (!response.ok) {
      throw new Error("Failed to update jam track");
    }

    const updatedJamTrack = await response.json();

    // Update local state
    setJamTracks((prev) =>
      prev.map((jt) => (jt.id === jamTrackId ? updatedJamTrack : jt))
    );
  };

  const handleJamTrackComplete = async (jamTrackId: string, completed: boolean) => {
    const response = await fetch(`/api/jamtracks/${jamTrackId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed }),
    });

    if (!response.ok) {
      throw new Error("Failed to update jam track completed status");
    }

    // Update local state
    setJamTracks((prev) =>
      prev.map((jt) => (jt.id === jamTrackId ? { ...jt, completed, inProgress: completed ? false : jt.inProgress } : jt))
    );
  };

  const handleJamTrackInProgress = async (jamTrackId: string, inProgress: boolean) => {
    const response = await fetch(`/api/jamtracks/${jamTrackId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inProgress }),
    });

    if (!response.ok) {
      throw new Error("Failed to update jam track in-progress status");
    }

    // Update local state
    setJamTracks((prev) =>
      prev.map((jt) => (jt.id === jamTrackId ? { ...jt, inProgress, completed: inProgress ? false : jt.completed } : jt))
    );
  };

  const handleJamTrackFavorite = async (jamTrackId: string, favorite: boolean) => {
    const response = await fetch(`/api/jamtracks/${jamTrackId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ favorite }),
    });

    if (!response.ok) {
      throw new Error("Failed to update jam track favorite status");
    }

    setJamTracks((prev) =>
      prev.map((jt) => (jt.id === jamTrackId ? { ...jt, favorite } : jt))
    );
  };

  const handleJamTrackDelete = async (jamTrackId: string) => {
    const response = await fetch(`/api/jamtracks/${jamTrackId}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      throw new Error("Failed to delete jam track");
    }

    // Update local state
    setJamTracks((prev) => prev.filter((jt) => jt.id !== jamTrackId));

    if (currentJamTrackId === jamTrackId) {
      setCurrentJamTrackId(null);
    }
  };

  // Refetch the current jam track after PDF add/rename/delete
  const refreshCurrentJamTrack = useCallback(async () => {
    if (!currentJamTrackRef.current) return;
    const res = await fetch(`/api/jamtracks/${currentJamTrackRef.current.id}`);
    if (res.ok) {
      const updated = await res.json();
      setJamTracks((prev) => prev.map((jt) => (jt.id === updated.id ? updated : jt)));
    }
  }, []);

  // Refetch the current track (incl. pageFlips) after a page-flip is added/deleted
  const refreshCurrentTrack = useCallback(async () => {
    const track = currentTrackRef.current;
    if (!track) return;
    const bookId = track.bookId;
    const res = await fetch(`/api/books/${bookId}/detail`);
    if (res.ok) {
      const bookData = await res.json();
      // Find the refreshed track in the book data
      const allTracks: Track[] = [
        ...(bookData.tracks ?? []),
        ...(bookData.chapters ?? []).flatMap((ch: { tracks: Track[] }) => ch.tracks),
      ];
      const refreshed = allTracks.find((t) => t.id === track.id);
      if (refreshed) {
        setCurrentTrack(refreshed);
        updateTrackInBookDetail(refreshed.id, () => refreshed);
      }
    }
  }, [updateTrackInBookDetail]);

  // Refs for handler functions so useCallback wrappers stay stable.
  // Handlers internally branch on whether the target is a track or jam track.
  const handleMarkerAddRef = useRef(handleMarkerAdd);
  handleMarkerAddRef.current = handleMarkerAdd;
  const handleMarkerUpdateRef = useRef(handleMarkerUpdate);
  handleMarkerUpdateRef.current = handleMarkerUpdate;
  const handleMarkerRenameRef = useRef(handleMarkerRename);
  handleMarkerRenameRef.current = handleMarkerRename;
  const handleMarkerDeleteRef = useRef(handleMarkerDelete);
  handleMarkerDeleteRef.current = handleMarkerDelete;
  const handleMarkersClearRef = useRef(handleMarkersClear);
  handleMarkersClearRef.current = handleMarkersClear;

  const stableOnMarkerAdd = useCallback((trackId: string, name: string, timestamp: number) => {
    handleMarkerAddRef.current(trackId, name, timestamp);
  }, []);

  const stableOnMarkerUpdate = useCallback((markerId: string, timestamp: number) => {
    handleMarkerUpdateRef.current(markerId, timestamp);
  }, []);

  const stableOnMarkerRename = useCallback((markerId: string, name: string) => {
    handleMarkerRenameRef.current(markerId, name);
  }, []);

  const stableOnMarkerDelete = useCallback((markerId: string) => {
    handleMarkerDeleteRef.current(markerId);
  }, []);

  const stableOnMarkersClear = useCallback((trackId: string) => {
    handleMarkersClearRef.current(trackId);
  }, []);

  const handleLoopSaveRef = useRef(handleLoopSave);
  handleLoopSaveRef.current = handleLoopSave;
  const handleLoopDeleteRef = useRef(handleLoopDelete);
  handleLoopDeleteRef.current = handleLoopDelete;

  const stableOnLoopSave = useCallback(
    (trackId: string, name: string, startTime: number, endTime: number) => {
      handleLoopSaveRef.current(trackId, name, startTime, endTime);
    },
    []
  );

  const stableOnLoopDelete = useCallback((loopId: string) => {
    handleLoopDeleteRef.current(loopId);
  }, []);

  // Page-flip save/delete handlers (stable via refs). Lesson tracks only:
  // jam tracks show a Guitar Pro score rather than a PDF, so there are no
  // pages to turn.
  const refreshCurrentJamTrackRef = useRef(refreshCurrentJamTrack);
  refreshCurrentJamTrackRef.current = refreshCurrentJamTrack;
  const refreshCurrentTrackRef = useRef(refreshCurrentTrack);
  refreshCurrentTrackRef.current = refreshCurrentTrack;

  const savePageFlip = useCallback(async (page: number, timestamp: number, editFlipId?: string) => {
    try {
      if (currentTrackRef.current) {
        const base = `/api/tracks/${currentTrackRef.current.id}/pageflips`;
        if (editFlipId) {
          await fetch(`${base}/${editFlipId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pdfPage: page }),
          });
        } else {
          await fetch(base, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ timestamp, pdfPage: page }),
          });
        }
        await refreshCurrentTrackRef.current();
      }
    } catch (err) {
      console.error("Failed to save page flip:", err);
    }
  }, []);

  const handlePageFlipDelete = useCallback(async (id: string) => {
    try {
      if (currentTrackRef.current) {
        await fetch(`/api/tracks/${currentTrackRef.current.id}/pageflips/${id}`, {
          method: "DELETE",
        });
        await refreshCurrentTrackRef.current();
      }
    } catch (err) {
      console.error("Failed to delete page flip:", err);
    }
  }, []);

  const stableOnTimeUpdate = useCallback((time: number, playing: boolean) => {
    setCurrentAudioTime(time);
    setAudioIsPlaying(playing);
  }, []);

  // BottomPlayer reports a seek function each time a recording finishes
  // loading; a 🔊 waiting for that recording plays it from the marker now.
  const stableOnSeekReady = useCallback((seekFn: (time: number, andPlay?: boolean) => void) => {
    seekFnRef.current = seekFn;
    const { state, seek } = seekReady(seekStateRef.current, currentTrackRef.current?.id ?? null);
    seekStateRef.current = state;
    if (seek) seekFn(seek.time, seek.play);
  }, []);

  // Reset page flip tracking when track/jamtrack/activePdf changes
  const prevTrackIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (currentTrack?.id !== prevTrackIdRef.current) {
      lastAutoFlipPage.current = null;
      prevTrackIdRef.current = currentTrack?.id ?? null;
      // A 🔊 waiting for another recording is dropped (lib/practice/pendingSeek).
      seekStateRef.current = trackChanged(seekStateRef.current, currentTrack?.id ?? null);
      // Immediately navigate to track's initial pdfPage on selection — or,
      // after a tab-book row's 🔊, to that exercise's page.
      const page = currentTrack ? pageFor(seekStateRef.current, currentTrack.id, currentTrack.pdfPage) : null;
      if (page) {
        setPdfPage(page);
        lastAutoFlipPage.current = page;
      }
    }
  }, [currentTrack?.id, currentTrack?.pdfPage]);

  // Auto-flip the PDF page using resolvePageFlip. Lesson tracks only — a jam
  // track shows a Guitar Pro score, which scrolls itself.
  useEffect(() => {
    const flips = currentTrack?.pageFlips ?? [];
    if (flips.length === 0) return;
    const target = resolvePageFlip(
      flips,
      currentAudioTime,
      pageFlipAnticipation ? 1 : 0,
      currentTrack?.pdfPage ?? null,
    );
    if (target != null && target !== lastAutoFlipPage.current) {
      lastAutoFlipPage.current = target;
      setPdfPage(target);
    }
  }, [currentTrack?.id, currentTrack?.pdfPage, currentAudioTime, pageFlipAnticipation, currentTrack?.pageFlips]);

  // Auto-navigate to video's PDF page when video changes
  useEffect(() => {
    if (selectedVideo?.pdfPage) {
      setPdfPage(selectedVideo.pdfPage);
    }
  }, [selectedVideo?.id, selectedVideo?.pdfPage]);

  // Book | Video switch over the book pane (books that have lesson videos):
  // "Video" opens the video printed on the page being read — see
  // lib/video/pageVideo. While a video plays, pdfPage follows it (above).
  const bookVideos = useMemo(
    () => selectedBookDetail
      ? [...(selectedBookDetail.videos ?? []), ...(selectedBookDetail.chapters ?? []).flatMap(ch => ch.videos ?? [])]
      : [],
    [selectedBookDetail],
  );
  // On Home a track's own source video comes first (lib/practice/practiceSelection);
  // Lessons keeps choosing as it always has.
  // Home: the track a chip opened the tab of, its recording not loaded.
  const homeChipTrack = homeChipTrackId && selectedBookDetail ? findTrackInBook(selectedBookDetail, homeChipTrackId) ?? null : null;
  const videoPreferenceId = activeSection === 'home'
    ? preferredVideoId(selectedVideo, currentTrack ?? homeChipTrack)
    : selectedVideo?.id ?? null;
  const videoToOpen = useMemo(
    () => videoForPage(bookVideos, pdfPage, videoPreferenceId),
    [bookVideos, pdfPage, videoPreferenceId],
  );
  const pageVideos = useMemo(() => videosOnPage(bookVideos, pdfPage), [bookVideos, pdfPage]);
  const bookPdfPath = selectedBookDetail?.pdfPath ?? null;
  const showBookVideoSwitch = !!bookPdfPath && bookVideos.length > 0;

  // Reset video state when selected book changes
  useEffect(() => {
    setSelectedVideo(null);
    setShowVideo(false);
  }, [selectedBookId]);


  // The practice frame's parts, built once and shared by Lessons and Home
  // (components/practice). Only one of the two sections renders at a time.
  const practiceItem = currentTrack || currentJamTrack;
  // Whether the book / video panel is on screen: Lessons shows it once a
  // book is open, Home always does.
  const practicePanelShown = activeSection === 'home' || !!selectedBookId;
  // The exercise on Home whose tabs the panel's ♫ Tab and picker open: a tab
  // book's item opened last (its recording, never loaded), else the one loaded,
  // else the track a chip opened the tab of.
  const homeOwner: TabOwner | null = panelTabOwner(selectedBookDetail, activeTabItemId, currentTrack ?? selectedVideo ?? homeChipTrack);
  const panelSwitch = panelControls(activeSection, !!homeOwner, showBookVideoSwitch);
  // On Home a tab can fill the panel. The recording then folds away with its
  // markers, paused, and comes back with Book (recordingShown).
  const homeShowsTab = activeSection === 'home' && !!homeTab;
  const recordingVisible = recordingShown(!!practiceItem, homeShowsTab);
  const playerDock = (
    <PlayerDock open={recordingVisible}>
      <BottomPlayer
        track={currentTrack || currentJamTrack}
        active={!homeShowsTab}
        onMarkerAdd={stableOnMarkerAdd}
        onMarkerUpdate={stableOnMarkerUpdate}
        onMarkerRename={stableOnMarkerRename}
        onMarkerDelete={stableOnMarkerDelete}
        onMarkersClear={stableOnMarkersClear}
        onLoopSave={stableOnLoopSave}
        onLoopDelete={stableOnLoopDelete}
        onVolumeChange={handleTrackVolumeChange}
        onPlaybackSpeedChange={handleTrackPlaybackSpeedChange}
        externalMarkersBar={true}
        onMarkerBarStateChange={setMarkerBarState}
        onTimeUpdate={stableOnTimeUpdate}
        onSeekReady={stableOnSeekReady}
        onTrackTabs={currentTrack ? () => openTabsFor(currentTrack, { kind: "list" }) : undefined}
        onTrackTabOpen={currentTrack ? (id) => openTabsFor(currentTrack, { kind: "tab", id }) : undefined}
        trackTabRows={currentTabRows}
        currentPdfPage={pdfPage}
        onPageFlipAdd={(t, p) => setPageFlipDialog({ open: true, timestamp: t, defaultPage: p })}
        pageFlips={currentTrack?.pageFlips ?? []}
        onPageFlipEdit={(id) => {
          const flip = currentTrack?.pageFlips?.find((f) => f.id === id);
          if (flip) {
            setPageFlipDialog({ open: true, timestamp: flip.timestamp, defaultPage: flip.pdfPage, editFlipId: id });
          }
        }}
        onPageFlipDelete={handlePageFlipDelete}
      />
    </PlayerDock>
  );
  const markersBarHandlers = {
    onRename: (markerId: string, name: string) => handleMarkerRename(markerId, name),
    onDelete: (markerId: string) => handleMarkerDelete(markerId),
    onClearAll: () => {
      if (currentTrack) handleMarkersClear(currentTrack.id);
    },
    onTempoChange: handleTempoChange,
    pageFlipAnticipation,
    onPageFlipAnticipationChange: handlePageFlipAnticipationChange,
  };
  // Beside the page in fit-to-page mode, else full width under the frame.
  const fitToPageMarkers = isFitToPage && practiceItem && markerBarState && markerBarState.showMarkers ? (
    <MarkersBarFromState state={markerBarState} markers={practiceItem.markers} layout="vertical" visible={true} {...markersBarHandlers} />
  ) : null;
  const fullWidthMarkers = practiceItem && recordingVisible && markerBarState && !(isFitToPage && pdfPath && practicePanelShown) ? (
    <MarkersBarFromState state={markerBarState} markers={practiceItem.markers} visible={markerBarState.showMarkers} {...markersBarHandlers} />
  ) : null;
  const practiceVideo = selectedVideo && showVideo ? (
    <VideoPlayer
      video={selectedVideo}
      markers={selectedVideo.markers ?? []}
      onAddMarker={(name, timestamp) =>
        handleVideoMarkerAdd(selectedVideo.bookId, selectedVideo.id, name, timestamp)
      }
      onRenameMarker={(markerId, name) =>
        handleVideoMarkerRename(selectedVideo.bookId, selectedVideo.id, markerId, name)
      }
      onDeleteMarker={(markerId) =>
        handleVideoMarkerDelete(selectedVideo.bookId, selectedVideo.id, markerId)
      }
      onClearMarkers={() =>
        handleVideoMarkersClear(selectedVideo.bookId, selectedVideo.id)
      }
      onVolumeChange={(volume) =>
        handleVideoVolumeChange(selectedVideo.id, volume)
      }
      onPlaybackSpeedChange={(speed) =>
        handleVideoPlaybackSpeedChange(selectedVideo.id, speed)
      }
      tabRows={currentVideoTabRows}
      onTabs={() => openTabsFor(selectedVideo, { kind: "list" })}
      onTabOpen={(id) => openTabsFor(selectedVideo, { kind: "tab", id })}
      active={!homeShowsTab}
    />
  ) : null;
  // What any tab view of an exercise is wired to: Lessons' docked window and
  // Home's panel share it. `afterSave` runs on each tab save (Home refreshes
  // its list so chip speeds follow).
  const tabViewProps = (
    owner: TabOwner,
    afterSave?: (save: Promise<unknown>) => void,
  ): Omit<ComponentProps<typeof TrackTabsModal>, "onClose"> => ({
    owner,
    gpSongs: gpSongs.filter((g) => (isVideoOwner(owner) ? g.bookVideoId === owner.id : g.trackId === owner.id)),
    onTabCreate: (name, alphatex, tempo) => {
      const created = handleTabCreate(owner, name, alphatex, tempo);
      afterSave?.(created);
      return created;
    },
    onTabUpdate: (tabId, updates) => {
      const save = handleTabUpdate(owner, tabId, updates);
      afterSave?.(save);
      return save;
    },
    onTabDelete: (tabId) => {
      const deleted = handleTabDelete(owner, tabId);
      afterSave?.(deleted);
      return deleted;
    },
    onGpImport: (files) => {
      const imported = handleGpImportOnto(owner, files);
      afterSave?.(imported);
      return imported;
    },
    onGpDelete: handleGpSongDelete,
    onGpSectionsChange: handleGpSectionsChange,
    onGpPatch: (id, patch) => {
      const save = handleGpSongPatch(id, patch);
      afterSave?.(save);
    },
    onSpeedLinkChange: (linked) => handleSpeedLinkToggle(owner, linked),
    onLinkedSpeed: (speed) => handleLinkedSpeed(owner, speed),
  });
  // Home: a tab open in the practice panel, in place of the book or video.
  const homeTabView = activeSection === 'home' && homeTab ? (
    <TrackTabsModal
      key={homeTab.owner.id}
      {...tabViewProps(homeTab.owner, refreshHomeAfterSave)}
      tabBook={isTabBookOwner(homeTab.owner)}
      inline
      initialPracticeId={homeTab.tabId}
      onShownTabChange={setHomeShownTabId}
      onClose={() => {
        setHomeTab(null);
        // A GP file deleted or the link switched in the list: refresh the chips.
        setHomeRefreshToken((n) => n + 1);
      }}
    />
  ) : null;
  // That exercise's tabs, for the panel's Tab picker.
  const homeTabOptions = (homeOwner ? tabRowsFor(homeOwner) : []).map((r) => ({ id: r.id, name: r.name }));

  const practicePanel = (
    <PracticePanel
      switchBar={panelSwitch.showSwitch ? (
        <BookVideoSwitch
          showingVideo={!!selectedVideo && showVideo}
          videoToOpen={videoToOpen}
          pageVideos={pageVideos}
          activeVideoId={selectedVideo?.id ?? null}
          onBook={() => {
            setHomeTab(null);
            if (bookPdfPath) handleShowPdf(bookPdfPath);
            setShowVideo(false);
          }}
          onVideo={(video) => {
            setHomeTab(null);
            // On Home the video is now the exercise: a tab book's item, or a
            // chip's track, is put away.
            if (activeSection === 'home') {
              setActiveTabItemId(null);
              setHomeChipTrackId(null);
            }
            if (video.id !== selectedVideo?.id) handleVideoSelect(video);
            setShowVideo(true);
          }}
          onTabs={panelSwitch.showTabs && homeOwner ? () => openTabsFor(homeOwner, { kind: "target" }) : undefined}
          showingTab={!!homeTabView}
          tabOptions={panelSwitch.showTabs ? homeTabOptions : []}
          activeTabId={homeTab?.tabId ?? null}
          onPickTab={(id) => {
            if (!homeOwner) return;
            // A tab book's item: the page and the selected row follow it.
            const item = pickedTabItem(selectedBookDetail, homeOwner, id);
            if (item) showTabItem(item);
            else openTabsFor(homeOwner, { kind: "tab", id });
          }}
          onClose={panelSwitch.showClose ? handleHomeClose : undefined}
        />
      ) : null}
      tabView={homeTabView}
      videoPlayer={practiceVideo}
      pdf={pdfPath ? { path: pdfPath, page: pdfPage, onPageChange: setPdfPage, version: pdfVersion, onFitToPageChange: setIsFitToPage } : null}
      sidebar={fitToPageMarkers}
      emptyText={activeSection === 'home' ? "Pick a track to practise" : "Select a book with a PDF or jam track with sheets"}
      empty={activeSection === 'home' && !homeOwner && !practiceItem && homeTodayRows?.length ? (
        <LeftToday
          rows={homeTodayRows}
          isDoneToday={isPlayedToday}
          onOpen={(row) => openTodayRow(row, { onSelect: handleHomeSelect, onGoToOther: handleHomeGoToOther })}
          onOpenTab={(row, tab) => handleGoToTabFromHome(todayTabRow(row, tab))}
        />
      ) : null}
    />
  );

  return (
    <div className="h-screen flex flex-col bg-gray-900">
      {/* Top Navigation */}
      <TopNav
        activeSection={activeSection}
        onSectionChange={handleSectionChange}
        onSearchTrackSelect={handleSearchTrackSelect}
        onSearchBookSelect={handleSearchBookSelect}
        onSearchJamTrackSelect={handleSearchJamTrackSelect}
        onGoToTrack={handleGoToTrackFromMetrics}
        nowPlaying={nowPlaying}
      />

      {/* Section Content */}
      {activeSection === 'home' ? (
        <PracticeLayout
          list={
            <HomeView
              refreshToken={homeRefreshToken}
              isSelected={homeIsSelected}
              liveSpeed={homeLiveSpeed}
              onSelect={handleHomeSelect}
              onDone={handleHomeDone}
              onStart={handleHomeStart}
              onGoToTab={handleGoToTabFromHome}
              onOpenBook={handleHomeOpenBook}
              onGoToOther={handleHomeGoToOther}
              onTodayRows={setHomeTodayRows}
              openTabId={homeTab ? homeShownTabId : null}
            />
          }
          player={playerDock}
          panel={practicePanel}
          listWidthClass={`${listPaneWidth} xl:border-r border-gray-700`}
          panelWidthClass={pdfPaneWidth}
          markersBar={fullWidthMarkers}
        />
      ) : activeSection === 'lessons' ? (
        <PracticeLayout
          list={
            <>
              {selectedBookId && !selectedBookDetail ? (
                <div className="h-full flex items-center justify-center bg-gray-900">
                  <div className="w-8 h-8 border-4 border-gray-600 border-t-gray-400 rounded-full animate-spin"></div>
                </div>
              ) : selectedBookDetail && selectedAuthor ? (
                <TrackListView
                  author={selectedAuthor}
                  book={selectedBookDetail}
                  currentTrack={currentTrack}
                  selectedVideo={selectedVideo}
                  showVideo={showVideo}
                  onTrackSelect={handleTrackSelect}
                  onVideoSelect={handleVideoSelect}
                  onToggleVideo={() => setShowVideo(!showVideo)}
                  onBack={returnToBookGrid}
                  onBookUpdate={handleBookUpdate}
                  onCoverUpload={handleCoverUpload}
                  onCoverUploadFromUrl={handleCoverUploadFromUrl}
                  onCoverDelete={handleCoverDelete}
                  onBookDelete={handleBookDelete}
                  onBookResetProgress={handleBookResetProgress}
                  onTrackUpdate={handleMetadataUpdate}
                  onTrackComplete={handleTrackComplete}
                  onTrackInProgress={handleTrackInProgress}
                  onTrackFavorite={handleTrackFavorite}
                  onBookInProgress={handleBookInProgress}
                  onShowPdf={handleShowPdf}
                  onPdfUpload={handlePdfUpload}
                  onPdfDelete={handlePdfDelete}
                  onPdfConvert={handlePdfConvert}
                  currentPdfPage={pdfPage}
                  onAssignPdfPage={handleAssignPdfPage}
                  onVideoUpload={handleVideoUpload}
                  onVideoDelete={handleVideoDelete}
                  onVideoUpdate={handleVideoUpdate}
                  onVideoComplete={handleVideoComplete}
                  onVideoInProgress={handleVideoInProgress}
                  onTrackNotesUpdate={handleTrackNotesUpdate}
                  onVideoNotesUpdate={handleVideoNotesUpdate}
                  onAudioUpload={handleAudioUploadForBook}
                  onLibraryRefresh={fetchLibrary}
                  onExtractAudio={handleExtractAudio}
                  extractingVideoId={extractingVideoId}
                  videoTabRows={videoTabRows}
                  onVideoTabs={handleVideoTabs}
                  trackTabRows={lessonTrackTabRows}
                  onTrackTab={handleLessonTrackTab}
                  onBookPractiseFromTabs={handleBookPractiseFromTabs}
                  activeTabItemId={activeTabItemId}
                  onTabItemOpen={handleTabItemOpen}
                  onTabItemListen={handleTabItemListen}
                  onTabItemProgress={handleTabItemProgress}
                  onTabItemAssignPage={handleTabItemAssignPage}
                  onTabItemSave={handleTabItemSave}
                  onTabItemMoveToChapter={handleTabItemMoveToChapter}
                />
              ) : (
                <BookGrid
                  books={allBooks}
                  onBookSelect={handleBookSelect}
                  onScan={handleScan}
                  onUploadClick={() => setIsUploadModalOpen(true)}
                  isScanning={isScanning}
                  isUploading={isUploading}
                />
              )}
            </>
          }
          player={playerDock}
          panel={selectedBookId ? practicePanel : null}
          listWidthClass={selectedBookId ? `${listPaneWidth} xl:border-r border-gray-700` : ''}
          panelWidthClass={pdfPaneWidth}
          markersBar={fullWidthMarkers}
          footer={
            <>
              {/* Mobile Bottom Navigation - Only visible on mobile */}
              <div className="xl:hidden fixed bottom-0 left-0 right-0 bg-gray-800 border-t border-gray-700 z-30 safe-area-inset-bottom">
                <div className="flex">
                  <button
                    className={`flex-1 flex flex-col items-center justify-center py-3 gap-1 ${
                      mobileView === 'library' ? 'text-blue-400' : 'text-gray-400'
                    }`}
                    onClick={() => setMobileView('library')}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7h18M3 12h18M3 17h18" />
                    </svg>
                    <span className="text-xs">Lessons</span>
                  </button>
                  <button
                    className={`flex-1 flex flex-col items-center justify-center py-3 gap-1 ${
                      mobileView === 'player' ? 'text-blue-400' : 'text-gray-400'
                    } ${!currentTrack && !currentJamTrack ? 'opacity-50' : ''}`}
                    onClick={() => currentTrack || currentJamTrack ? setMobileView('player') : null}
                    disabled={!currentTrack && !currentJamTrack}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span className="text-xs">Player</span>
                  </button>
                  <button
                    className={`flex-1 flex flex-col items-center justify-center py-3 gap-1 ${
                      mobileView === 'pdf' ? 'text-blue-400' : 'text-gray-400'
                    } ${!pdfPath ? 'opacity-50' : ''}`}
                    onClick={() => pdfPath ? setMobileView('pdf') : null}
                    disabled={!pdfPath}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <span className="text-xs">PDF</span>
                  </button>
                </div>
              </div>
            </>
          }
        />
      ) : activeSection === 'jamtracks' ? (
        <div className="flex h-full overflow-hidden" ref={jamSplitRef}>
          {/* Left side: track list (top) stacked over the waveform (bottom) */}
          <div
            style={{ width: `${jamSplit * 100}%` }}
            className="flex flex-col min-h-0 min-w-0 border-r border-gray-700"
            // Anything on this side — picking a track, scrubbing the waveform,
            // jumping to a marker — is working with the recording, so it takes
            // the keyboard back from a tab beside it. Capture, so it still
            // counts when a child stops the event.
            onPointerDownCapture={() => focusPlayer("audio")}
          >
            {/*
              The list rarely needs the pane's full width, so while a score is
              on screen its Sections panel takes the right of this area
              instead of a column beside the score.
            */}
            <div className="flex-1 min-h-0 flex">
            <div className="flex-1 min-w-0 overflow-y-auto">
              <JamTrackList
                jamTracks={jamTracks}
                currentJamTrackId={currentJamTrack?.id ?? null}
                onSelect={(id) => {
                  const jt = jamTracks.find((t) => t.id === id);
                  if (jt) {
                    setCurrentGpSongId(null);
                    handleJamTrackSelect(jt);
                  }
                }}
                onUpload={handleJamTrackUpload}
                isUploading={isUploadingJamTracks}
                onYouTubeImport={handleYouTubeImport}
                isImportingFromYouTube={isImportingFromYouTube}
                // Only tabs that stand alone; one attached to a jam track is
                // shown as part of that entry, not as a second row.
                gpSongs={gpSongs.filter(isStandaloneGpSong)}
                jamTrackIdsWithTab={gpSongs.map((g) => g.jamTrackId).filter((id): id is string => !!id)}
                currentGpSongId={currentGpSongId}
                onSelectGpSong={(id) => {
                  setCurrentGpSongId(id);
                  setCurrentJamTrackId(null);
                }}
                onGpUpload={handleGpUpload}
                isUploadingGp={isUploadingGp}
                onSongsterrImport={handleImportSongsterrTrack}
                isImportingFromSongsterr={isImportingSongsterrTrack}
                onDeleteGpSong={handleGpSongDelete}
                onToggleGpFavorite={(id) => {
                  const song = gpSongs.find((g) => g.id === id);
                  if (song) handleGpSongPatch(id, { favorite: !song.favorite });
                }}
              />
            </div>
            {(currentGpSong || (sharingKeyboard && linkedGpSong)) && (
              <div
                ref={setSectionsHost}
                className="w-2/5 min-w-[180px] shrink-0 overflow-y-auto border-l border-gray-700"
              />
            )}
            </div>
            {currentJamTrack && (
              <div
                // The focus marker, which only appears when a tab is on
                // screen beside this player and there is something to tell
                // apart. Bordered on all sides rather than just the top, so
                // it reads as "this panel is selected" rather than as a
                // stray rule above the transport.
                className={`shrink-0 ${
                  audioHasKeyboard
                    ? "border-2 border-purple-500 bg-purple-500/[0.04]"
                    : "border-t border-gray-700"
                }`}
              >
                <BottomPlayer
                  track={currentJamTrack}
                  compact={true}
                  externalMarkersBar={true}
                  onMarkerBarStateChange={setMarkerBarState}
                  onMarkerAdd={stableOnMarkerAdd}
                  onMarkerUpdate={stableOnMarkerUpdate}
                  onMarkerRename={stableOnMarkerRename}
                  onMarkerDelete={stableOnMarkerDelete}
                  onMarkersClear={stableOnMarkersClear}
                  onLoopSave={stableOnLoopSave}
                  onLoopDelete={stableOnLoopDelete}
                  onVolumeChange={handleTrackVolumeChange}
                  onPlaybackSpeedChange={handleTrackPlaybackSpeedChange}
                  onTimeUpdate={stableOnTimeUpdate}
                  onSeekReady={stableOnSeekReady}
                />
              </div>
            )}
            {currentJamTrack && markerBarState && markerBarState.showMarkers && (
              <div className="shrink-0 border-t border-gray-700">
                <MarkersBar
                  markers={currentJamTrack.markers}
                  visible={markerBarState.showMarkers}
                  leadIn={markerBarState.leadIn}
                  editingMarkerId={markerBarState.editingMarkerId}
                  editingMarkerName={markerBarState.editingMarkerName}
                  currentTime={markerBarState.currentTime}
                  onLeadInChange={markerBarState.setLeadIn}
                  onAddMarker={markerBarState.addMarker}
                  onJumpToMarker={markerBarState.jumpToMarker}
                  onStartEdit={(id, name) => {
                    markerBarState.setEditingMarkerId(id);
                    markerBarState.setEditingMarkerName(name);
                  }}
                  onEditNameChange={markerBarState.setEditingMarkerName}
                  onSaveEdit={(markerId, name) => {
                    handleMarkerRename(markerId, name);
                    markerBarState.setEditingMarkerId(null);
                  }}
                  onCancelEdit={() => markerBarState.setEditingMarkerId(null)}
                  onDelete={(markerId) => handleMarkerDelete(markerId)}
                  onClearAll={() => handleMarkersClear(currentJamTrack.id)}
                  formatTime={markerBarState.formatTime}
                  isCountingIn={markerBarState.isCountingIn}
                  currentCountInBeat={markerBarState.currentCountInBeat}
                  totalCountInBeats={markerBarState.totalCountInBeats}
                  trackTempo={markerBarState.trackTempo}
                  trackTimeSignature={markerBarState.trackTimeSignature}
                  onTempoChange={handleTempoChange}
                  pageFlipAnticipation={pageFlipAnticipation}
                  onPageFlipAnticipationChange={handlePageFlipAnticipationChange}
                />
              </div>
            )}
          </div>
          {/*
            Drag to give the recording or the score more room; double-click
            to go back to an even split. A flex child between the two panes
            rather than something absolutely positioned over their seam, so
            there is nothing to get the hit-testing or the z-order wrong.

            Deliberately a sibling of the left pane and not a child of it:
            that pane claims the keyboard on pointer-down, and resizing the
            view should not change which half Space belongs to.
          */}
          <div
            onPointerDown={startSplitDrag}
            onDoubleClick={resetSplit}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize the recording and score panes"
            aria-valuenow={Math.round(jamSplit * 100)}
            title="Drag to resize · double-click to even up"
            className="w-1.5 shrink-0 cursor-col-resize bg-transparent hover:bg-blue-500/50 transition-colors"
          />
          {/* Right side: the song's score, filling top to bottom */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col">
            {(currentGpSong || currentJamTrack) && (
              <div className="shrink-0 flex items-center gap-2 px-3 pt-3">
                {/*
                  Only the recording is offered here. A song missing its tab
                  is offered the import in the empty panel below, where the
                  score will appear — one invitation each, not two.
                */}
                {!currentJamTrack && (
                  <AddRecordingButton
                    busy={isLinking}
                    onClick={() => {
                      setAddAudioError(null);
                      setShowAddAudio(true);
                    }}
                  />
                )}
                <span className="text-xs text-gray-500 truncate">
                  {currentGpSong?.title ?? currentJamTrack?.title}
                </span>
              </div>
            )}
            <input
              ref={addTabInputRef}
              type="file"
              accept=".gp,.gp3,.gp4,.gp5,.gpx"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handleAddTab(e.target.files);
                e.target.value = "";
              }}
            />
            <div className="flex-1 min-h-0">
            {currentGpSong ? (
              <div className="h-full min-h-0 p-3">
                <GpSongPlayer
                  key={currentGpSong.id}
                  song={currentGpSong}
                  onUpdate={(patch) => handleGpSongPatch(currentGpSong.id, patch)}
                  onSectionsChange={(sections) => handleGpSectionsChange(currentGpSong.id, sections)}
                  sectionsHost={sectionsHost}
                />
              </div>
            ) : sharingKeyboard && linkedGpSong ? (
              <div
                className={`h-full min-h-0 p-3 ${
                  tabHasKeyboard ? "border-2 border-purple-500 bg-purple-500/[0.04]" : ""
                }`}
              >
                <GpSongPlayer
                  key={linkedGpSong.id}
                  song={linkedGpSong}
                  onUpdate={(patch) => handleGpSongPatch(linkedGpSong.id, patch)}
                  onSectionsChange={(sections) => handleGpSectionsChange(linkedGpSong.id, sections)}
                  sectionsHost={sectionsHost}
                  // Beside the recording, not over it: Space follows whichever
                  // of the two was last clicked into.
                  keyboard="shared"
                />
              </div>
            ) : currentJamTrack ? (
              <div className="h-full flex flex-col items-center justify-center gap-3 text-gray-500 px-6 text-center">
                <p>No tab for this song yet.</p>
                <div className="w-full max-w-lg flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => addTabInputRef.current?.click()}
                    disabled={isLinking}
                    className="px-3 py-1.5 text-xs rounded bg-gray-700 hover:bg-gray-600 text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isLinking ? "Adding…" : "🎼 Import a Guitar Pro file"}
                  </button>
                  <span className="text-xs text-gray-600">or</span>
                  <AddTabFromSongsterr onImport={handleAddTabFromSongsterr} busy={isLinking} />
                </div>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center text-gray-500">
                Select a jam track to get started
              </div>
            )}
            </div>
          </div>
        </div>
      ) : activeSection === 'songs' ? (
        <SongsSection />
      ) : activeSection === 'videos' ? (
        <div className="flex-1 min-h-0">
          <Videos initialVideoId={searchParams.get('video')} />
        </div>
      ) : activeSection === 'recordings' ? (
        <RecordingsView />
      ) : activeSection === 'tools' ? (
        <Tools />
      ) : activeSection === 'circle' ? (
        <CircleOfFifths />
      ) : activeSection === 'chords' ? (
        <ChordBuilder />
      ) : activeSection === 'caged' ? (
        <CAGEDSystem />
      ) : (
        <Fretboard onTrackVolumeChange={handleTrackVolumeChange} />
      )}

      {/* Upload Modal */}
      <UploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onAudioUpload={handleUpload}
        onPdfBookUpload={handlePdfBookUpload}
        onVideoUpload={handleBulkVideoUpload}
        authors={authors}
      />

      {tabsOwner && (
        <TrackTabsModal
          // Its tab list is local state seeded from owner.tabs at mount, so a
          // pick from another exercise's ♫ menu must mount a fresh dialog.
          key={tabsOwner.id}
          {...tabViewProps(tabsOwner)}
          tabBook={isTabBookOwner(tabsOwner)}
          onClose={() => {
            setTabsOwner(null);
            setTabsInitialId(null);
          }}
          initialPracticeId={tabsInitialId}
        />
      )}

      {showAddAudio && (
        <AddAudioDialog
          busy={isLinking}
          error={addAudioError}
          onCancel={() => setShowAddAudio(false)}
          onFiles={handleAddAudio}
          onUrl={handleAddAudioUrl}
        />
      )}

      {pageFlipDialog?.open && (
        <PageFlipDialog
          isOpen={pageFlipDialog.open}
          title={pageFlipDialog.editFlipId ? "Edit Page Flip" : "Add Page Flip"}
          timestamp={pageFlipDialog.timestamp}
          defaultPage={pageFlipDialog.defaultPage}
          formatTime={(seconds) => {
            const mins = Math.floor(seconds / 60);
            const secs = Math.floor(seconds % 60);
            return `${mins}:${secs.toString().padStart(2, "0")}`;
          }}
          onSave={(page) => {
            const { timestamp, editFlipId } = pageFlipDialog;
            setPageFlipDialog(null);
            savePageFlip(page, timestamp, editFlipId);
          }}
          onCancel={() => setPageFlipDialog(null)}
          onDelete={
            pageFlipDialog.editFlipId
              ? () => {
                  const { editFlipId } = pageFlipDialog;
                  setPageFlipDialog(null);
                  if (editFlipId) handlePageFlipDelete(editFlipId);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
