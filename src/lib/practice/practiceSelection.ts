import type { CursorRef } from "@/lib/bookCursor";
import { clampPlaybackSpeed } from "@/lib/playbackSpeed";
import type { Book, BookVideo, Track, TrackTab } from "@/types";
import { isVideoOwner, type TabOwner } from "@/lib/tabOwner";

/**
 * What the practice frame shows once an exercise is picked on Home: the
 * same fields Lessons sets when a track or video is clicked in its list,
 * worked out without touching the page's state.
 */
export interface PracticeSelection {
  track: Track | null;
  video: BookVideo | null;
  showVideo: boolean;
  pdfPath: string | null;
  pdfPage: number;
}

export function findTrackInBook(book: Book, id: string): Track | undefined {
  return book.tracks.find((t) => t.id === id) ?? book.chapters?.flatMap((ch) => ch.tracks).find((t) => t.id === id);
}

export function findVideoInBook(book: Book, id: string): BookVideo | undefined {
  return (book.videos ?? []).find((v) => v.id === id) ?? book.chapters?.flatMap((ch) => ch.videos ?? []).find((v) => v.id === id);
}

/** A track loads into the player with the book at its page; a video plays in the panel. */
export function homeSelection(book: Book, ref: CursorRef): PracticeSelection | null {
  if (ref.kind === "track") {
    const track = findTrackInBook(book, ref.id);
    if (!track) return null;
    return { track, video: null, showVideo: false, pdfPath: book.pdfPath, pdfPage: track.pdfPage ?? 1 };
  }
  const video = findVideoInBook(book, ref.id);
  if (!video) return null;
  return { track: null, video, showVideo: true, pdfPath: book.pdfPath, pdfPage: video.pdfPage ?? 1 };
}

/** A tab book's exercise on screen: its tab, owned by a recording, with the book at its page. */
export interface TabSelection {
  owner: Track;
  tab: TrackTab;
  pdfPath: string | null;
  pdfPage: number;
}

/** A tab of a tab book: its owning track, and the book open at the tab's page (else the track's, else 1). */
export function tabSelection(book: Book, tabId: string): TabSelection | null {
  for (const owner of [...book.tracks, ...(book.chapters?.flatMap((ch) => ch.tracks) ?? [])]) {
    const tab = (owner.tabs ?? []).find((t) => t.id === tabId);
    if (tab) return { owner, tab, pdfPath: book.pdfPath, pdfPage: tab.pdfPage ?? owner.pdfPage ?? 1 };
  }
  return null;
}

/** A recording of a tab book: its scored tabs are the book's exercises. A lesson video's tabs never are. */
export function isTabBookRecording(book: Book | null, owner: TabOwner): boolean {
  return !!book?.practiseFromTabs && !isVideoOwner(owner) && owner.bookId === book.id;
}

/** Home opening a tab book's exercise: like any pick it replaces what was loaded — nothing plays, the book is at the tab's page. */
export function tabItemPracticeSelection(item: TabSelection): PracticeSelection {
  return { track: null, video: null, showVideo: false, pdfPath: item.pdfPath, pdfPage: item.pdfPage };
}

/**
 * Whose tabs Home's switch bar offers (Tab, the picker), and so whether the
 * bar shows at all: the tab book's exercise opened last — its recording,
 * which it never loads — else the exercise loaded.
 */
export function panelTabOwner(book: Book | null, activeTabItemId: string | null, loaded: TabOwner | null): TabOwner | null {
  if (!book?.practiseFromTabs || !activeTabItemId) return loaded;
  return tabSelection(book, activeTabItemId)?.owner ?? loaded;
}

/** A tab picked for an exercise: a tab book's item when it is one (the page and the row follow it), else null — just that tab. */
export function pickedTabItem(book: Book | null, owner: TabOwner, tabId: string): TabSelection | null {
  return book && isTabBookRecording(book, owner) ? tabSelection(book, tabId) : null;
}

/** The video the panel's "Video" should favour: the one on screen, else the one a track's audio came from. */
export function preferredVideoId(selectedVideo: BookVideo | null, currentTrack: Track | null): string | null {
  return selectedVideo?.id ?? currentTrack?.sourceVideoId ?? null;
}

/** Whether a Home row is the exercise loaded now. A track's row stays selected while its source video plays. */
export function isSelectedRef(track: Track | null, video: BookVideo | null, ref: CursorRef): boolean {
  if (ref.kind === "track") return track?.id === ref.id || (!!video && video.extractedTrackId === ref.id);
  return video?.id === ref.id;
}

/**
 * A tab chip on Home whose exercise isn't on screen yet: what comes with its
 * tab. A track's recording does not load (user, 2026-12-27: the player
 * popping up for a tab was unwanted) — like a tab book's item, whatever was
 * loaded is put away and the book waits behind the tab at the track's page;
 * the row loads the recording. A video loads, paused under the tab, as its
 * row would: it is in the panel, not the player.
 */
export function chipSelection(book: Book, ref: CursorRef): PracticeSelection | null {
  if (ref.kind !== "track") return homeSelection(book, ref);
  const track = findTrackInBook(book, ref.id);
  if (!track) return null;
  return { track: null, video: null, showVideo: false, pdfPath: book.pdfPath, pdfPage: track.pdfPage ?? 1 };
}

/** Whether a Home row's exercise is on screen: loaded, or a track whose tab a chip opened without its recording. */
export function isOnScreenRef(track: Track | null, video: BookVideo | null, chipTrackId: string | null, ref: CursorRef): boolean {
  return isSelectedRef(track, video, ref) || (ref.kind === "track" && ref.id === chipTrackId);
}

/**
 * Whether the recording's player, and its markers bar, are on screen. A tab
 * filling Home's panel hides them, even the same exercise's (user,
 * 2026-12-27: the tab shows on its own). The recording stays loaded, paused,
 * and comes back with Book — as a video waits under a tab for Video.
 */
export function recordingShown(loaded: boolean, tabInPanel: boolean): boolean {
  return loaded && !tabInPanel;
}

/** Nothing loaded: the practice frame empties and the player folds away. */
export function closedSelection(): PracticeSelection {
  return { track: null, video: null, showVideo: false, pdfPath: null, pdfPage: 1 };
}

/**
 * Which controls the panel's switch bar shows. Home shows it whenever an
 * exercise is loaded, with ♫ Tab and ✕; Lessons keeps its own rule — a
 * book with a PDF and videos — and never shows Tab or Close.
 */
export function panelControls(
  section: string,
  ownerLoaded: boolean,
  bookHasPdfAndVideos: boolean,
): { showSwitch: boolean; showTabs: boolean; showClose: boolean } {
  if (section === "home") return { showSwitch: ownerLoaded, showTabs: ownerLoaded, showClose: ownerLoaded };
  return { showSwitch: bookHasPdfAndVideos, showTabs: false, showClose: false };
}

/*
 * After the server changed a book (Done, Start), swap in its fresh copy —
 * but only where it is still the one on screen: by the time the refetch
 * lands, the user may have picked an exercise from another book.
 */
export function freshBookDetail(shown: Book | null, fresh: Book): Book | null {
  return shown?.id === fresh.id ? fresh : shown;
}

export function freshTrack(loaded: Track | null, fresh: Book): Track | null {
  return loaded && loaded.bookId === fresh.id ? findTrackInBook(fresh, loaded.id) ?? loaded : loaded;
}

export function freshVideo(loaded: BookVideo | null, fresh: Book): BookVideo | null {
  return loaded && loaded.bookId === fresh.id ? findVideoInBook(fresh, loaded.id) ?? loaded : loaded;
}

/**
 * The player's speed for a Home row when that row's exercise is the one
 * loaded (so the row follows a speed change at once); null for any other
 * row, which shows the speed saved with it.
 */
export function liveSpeedFor(track: Track | null, video: BookVideo | null, ref: CursorRef): number | null {
  if (ref.kind === "track" && track?.id === ref.id) return clampPlaybackSpeed(track.playbackSpeed);
  if (ref.kind === "video" && video?.id === ref.id) return clampPlaybackSpeed(video.playbackSpeed);
  return null;
}

/**
 * Which tab the panel's Tab shows for an exercise: the one shown last for
 * it, if it still exists, else its first; null when it has none (the
 * Guitar Tabs list shows instead, so one can be added).
 */
export function homeTabTarget(rows: { id: string }[], lastTabId: string | null): string | null {
  if (lastTabId && rows.some((r) => r.id === lastTabId)) return lastTabId;
  return rows[0]?.id ?? null;
}

/** What a tab request on Home asks for. */
export type HomeTabRequest =
  | { kind: "list" } // the player's ♫: the Guitar Tabs list (add, import, delete, speed link)
  | { kind: "target" } // the Tab segment: the tab shown last, else the first
  | { kind: "tab"; id: string }; // a chip, the picker, the ♫ menu: that very tab

/** The tab id Home's panel shows for a request; null shows the Guitar Tabs list. */
export function resolveHomeTab(rows: { id: string }[], lastTabId: string | null, request: HomeTabRequest): string | null {
  if (request.kind === "list") return null;
  if (request.kind === "tab") return request.id;
  return homeTabTarget(rows, lastTabId);
}

/**
 * Whether tabs open in the practice panel. Only on Home, and only while the
 * panel is on screen (it is hidden below the xl breakpoint): otherwise they
 * open in the docked window, which shows at any width.
 */
export function tabsOpenInPanel(section: string, panelOnScreen: boolean): boolean {
  return section === "home" && panelOnScreen;
}

/** The open Home tab with its exercise updated (the link switch, say), when it is that exercise's. */
export function withHomeTabOwner<T extends { owner: TabOwner; tabId: string | null }>(
  homeTab: T | null,
  id: string,
  apply: (owner: TabOwner) => TabOwner,
): T | null {
  return homeTab && homeTab.owner.id === id ? { ...homeTab, owner: apply(homeTab.owner) } : homeTab;
}
