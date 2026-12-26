"use client";

import type { BookVideo } from "@/types";

interface BookVideoSwitchProps {
  /** The pane shows the video (else the book's PDF). */
  showingVideo: boolean;
  /** What "Video" opens for the page being read; null greys it out. */
  videoToOpen: BookVideo | null;
  /** Every video printed on the current page; a picker appears for two or more. */
  pageVideos: BookVideo[];
  /** The video on screen, when one is. */
  activeVideoId: string | null;
  onBook: () => void;
  onVideo: (video: BookVideo) => void;
  /** Home only: show the exercise's tab in the panel (adds a Tab segment). */
  onTabs?: () => void;
  /** The panel shows a tab now. */
  showingTab?: boolean;
  /** The exercise's tabs; a picker appears for two or more. */
  tabOptions?: { id: string; name: string }[];
  /** The tab on screen, when one is. */
  activeTabId?: string | null;
  onPickTab?: (id: string) => void;
  /** Home only: put the exercise away (adds a ✕). */
  onClose?: () => void;
}

const label = (v: BookVideo) => v.title ?? v.filename;

/**
 * Book | Video, over the top-left corner of the book pane, for books that
 * come with lesson videos: flip between the page and the video for it
 * without going back to the list. (The PDF viewer's own controls sit
 * top-right.)
 */
export default function BookVideoSwitch({
  showingVideo,
  videoToOpen,
  pageVideos,
  activeVideoId,
  onBook,
  onVideo,
  onTabs,
  showingTab = false,
  tabOptions = [],
  activeTabId = null,
  onPickTab,
  onClose,
}: BookVideoSwitchProps) {
  const segment = (active: boolean) =>
    `flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
      active ? "bg-blue-600 text-white" : "text-gray-300 hover:text-white hover:bg-gray-700"
    }`;
  const pickerValue = (showingVideo ? activeVideoId : videoToOpen?.id) ?? "";

  return (
    <div className="absolute top-2 left-2 z-20 flex items-center gap-1.5 rounded-lg border border-gray-700 bg-gray-900/85 p-1 text-xs backdrop-blur-sm shadow-lg">
      <div role="tablist" aria-label={onTabs ? "Show the book, the video or the tab" : "Show the book or the video"} className="flex items-center gap-0.5">
        <button
          role="tab"
          aria-selected={!showingVideo && !showingTab}
          onClick={onBook}
          className={segment(!showingVideo && !showingTab)}
          title="Show the book's page"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
          Book
        </button>
        <button
          role="tab"
          aria-selected={showingVideo && !showingTab}
          onClick={() => videoToOpen && onVideo(videoToOpen)}
          disabled={!videoToOpen}
          className={segment(showingVideo && !showingTab)}
          title={videoToOpen ? `Watch "${label(videoToOpen)}"` : "No video for this page yet"}
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          Video
        </button>
        {onTabs && (
          <button
            role="tab"
            aria-selected={showingTab}
            onClick={onTabs}
            className={segment(showingTab)}
            title={tabOptions.length > 0 ? "Show this exercise's tab here" : "This exercise's Guitar Tabs — add one here"}
          >
            <span aria-hidden>♫</span>
            Tab
          </button>
        )}
      </div>
      {pageVideos.length > 1 && (
        <select
          aria-label="Videos for this page"
          value={pickerValue}
          onChange={(e) => {
            const picked = pageVideos.find((v) => v.id === e.target.value);
            if (picked) onVideo(picked);
          }}
          className="max-w-48 truncate rounded-md border border-gray-600 bg-gray-800 px-1.5 py-1 text-gray-200 focus:outline-none focus:border-blue-500"
        >
          {pageVideos.map((v) => (
            <option key={v.id} value={v.id}>
              {label(v)}
            </option>
          ))}
        </select>
      )}
      {onTabs && showingTab && tabOptions.length > 1 && (
        <select
          aria-label="Tabs for this exercise"
          value={activeTabId ?? ""}
          onChange={(e) => onPickTab?.(e.target.value)}
          className="max-w-48 truncate rounded-md border border-gray-600 bg-gray-800 px-1.5 py-1 text-gray-200 focus:outline-none focus:border-blue-500"
        >
          {tabOptions.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      )}
      {onClose && (
        <button
          onClick={onClose}
          aria-label="Close"
          title="Put this exercise away"
          className="flex items-center px-2 py-1 rounded-md text-gray-400 hover:text-white hover:bg-gray-700 transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}
