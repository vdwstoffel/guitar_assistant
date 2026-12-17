"use client";

import { useMemo } from "react";
import { getBookCoverUrl } from "@/lib/covers";
import { groupPracticeItems } from "@/lib/practiceGroups";
import { practiceTabRow, type PracticeTabRef, type PracticeTabRow } from "@/lib/practiceTabs";
import { isToday } from "@/lib/relativeDate";
import TabSpeedPill from "../TabSpeedPill";

/** One /api/in-progress item: a song, lesson video, jam track or YouTube video. */
export interface PracticeItem {
  trackId: string | null;
  jamTrackId: string | null;
  bookVideoId: string | null;
  videoId: string | null;
  title: string;
  bookName: string | null;
  authorId: string | null;
  bookId: string | null;
  lastPracticed: string | null;
  isRevisit: boolean;
  tabs?: PracticeTabRef[];
}

/** A book marked In Progress, with what its header shows. */
export interface PracticeBook {
  id: string;
  name: string;
  authorId: string;
  authorName: string;
  completedCount: number;
  totalCount: number;
  coverTrackPath: string | null;
  customCoverPath: string | null;
}

interface Props {
  items: PracticeItem[];
  books: PracticeBook[];
  onGoToTrack: (trackId: string | null, jamTrackId: string | null, authorId: string | null, bookId: string | null, bookVideoId?: string | null, videoId?: string | null) => void;
  /** A tab listed under its song: open that tab. */
  onGoToTab: (row: PracticeTabRow) => void;
}

const doneToday = (item: PracticeItem) => (item.lastPracticed ? isToday(item.lastPracticed) : false);

const ARROW = (
  <svg className="w-4 h-4 text-gray-500 group-hover:text-white transition-colors shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
  </svg>
);

const NOTE_PATH =
  "M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3";

/**
 * Home's In Progress card: each in-progress book (cover, progress, click to
 * open it), the songs picked from it, and their tabs under those. Jam tracks
 * and YouTube videos form one Other group, ordered among the books by what is
 * still to do today. It merges what used to be two cards — a list of songs
 * and a row of covers of the same books. Revisit picks are not here: Home has
 * its own Revisit Old Tracks card (the nav's Practice Next menu keeps them).
 */
export default function InProgressCard({ items, books, onGoToTrack, onGoToTab }: Props) {
  const groups = useMemo(() => groupPracticeItems(items, books, doneToday), [items, books]);
  const hasBooks = books.length > 0;
  if (groups.length === 0) return null;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-gray-800 rounded-lg border border-gray-700 p-4">
      <h2 className="mb-3 text-white font-medium flex items-center gap-2 shrink-0">
        <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
        In Progress
      </h2>
      <div className="overflow-y-auto min-h-0 flex-1 space-y-3">
        {groups.map((group) =>
          group.kind === "book" ? (
            <section key={group.book.id} aria-label={group.book.name}>
              <BookHeader book={group.book} onOpen={() => onGoToTrack(null, null, group.book.authorId, group.book.id)} />
              {/* Songs start under the book's name, past its cover. */}
              <div className="pl-11">
                {group.items.length === 0 ? (
                  <p className="px-3 py-1 text-xs text-gray-500">No song picked yet — open the book to choose one.</p>
                ) : (
                  group.items.map((item) => (
                    <PracticeSongRow key={itemKey(item)} item={item} showBook={false} onGoToTrack={onGoToTrack} onGoToTab={onGoToTab} />
                  ))
                )}
              </div>
            </section>
          ) : (
            <section key="other" aria-label="Other">
              {/* Only worth a label when there are books to set it apart from. */}
              {hasBooks && (
                <h3 className="px-3 pt-1 pb-1 text-[11px] font-medium uppercase tracking-wide text-gray-500">Other</h3>
              )}
              {group.items.map((item) => (
                <PracticeSongRow key={itemKey(item)} item={item} showBook onGoToTrack={onGoToTrack} onGoToTab={onGoToTab} />
              ))}
            </section>
          ),
        )}
      </div>
    </div>
  );
}

function itemKey(item: PracticeItem): string {
  return (item.trackId ?? item.jamTrackId ?? item.bookVideoId ?? item.videoId)!;
}

function BookHeader({ book, onOpen }: { book: PracticeBook; onOpen: () => void }) {
  const coverUrl = getBookCoverUrl(book);
  const pct = book.totalCount > 0 ? Math.round((book.completedCount / book.totalCount) * 100) : 0;
  return (
    <button
      onClick={onOpen}
      title={`Open ${book.name}`}
      className="w-full flex items-center gap-3 px-3 py-1.5 rounded-md hover:bg-gray-700/50 transition-colors text-left group"
    >
      {coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- streamed from our own API, like every other cover
        <img src={coverUrl} alt="" className="w-8 h-8 rounded object-cover bg-gray-700 shrink-0" loading="lazy" />
      ) : (
        <div className="w-8 h-8 rounded bg-gray-700 flex items-center justify-center shrink-0">
          <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={NOTE_PATH} />
          </svg>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <span className="text-sm font-medium text-white truncate block group-hover:text-green-400 transition-colors">{book.name}</span>
        <span className="text-xs text-gray-500 truncate block">{book.authorName}</span>
      </div>
      {book.totalCount > 0 && (
        <div className="shrink-0 flex items-center gap-2" title={`${book.completedCount} of ${book.totalCount} done`}>
          <div className="w-20 h-1 rounded-full bg-gray-700 overflow-hidden">
            <div className="h-full rounded-full bg-green-500" style={{ width: `${pct}%` }} />
          </div>
          <span className="w-14 text-right text-[11px] text-gray-500 tabular-nums">
            {book.completedCount}/{book.totalCount}
          </span>
        </div>
      )}
      {ARROW}
    </button>
  );
}

function PracticeSongRow({
  item,
  showBook,
  onGoToTrack,
  onGoToTab,
}: {
  item: PracticeItem;
  /** Off under a book header, which already names it. */
  showBook: boolean;
  onGoToTrack: Props["onGoToTrack"];
  onGoToTab: Props["onGoToTab"];
}) {
  const done = doneToday(item);
  const tabs = item.tabs ?? [];
  return (
    <div>
      <button
        onClick={() => onGoToTrack(item.trackId, item.jamTrackId, item.authorId, item.bookId, item.bookVideoId, item.videoId)}
        className={`w-full flex items-center gap-3 px-3 py-2 rounded-md hover:bg-gray-700/50 transition-colors text-left group ${done ? "opacity-50" : ""}`}
      >
        {done ? (
          <svg className="w-4 h-4 text-green-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        ) : item.videoId ? (
          <span className="text-xs bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded shrink-0">YouTube</span>
        ) : item.jamTrackId ? (
          <span className="text-xs bg-purple-500/20 text-purple-400 px-1.5 py-0.5 rounded shrink-0">Jam</span>
        ) : item.bookVideoId ? (
          <span className="text-xs bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded shrink-0">Video</span>
        ) : (
          <svg className="w-4 h-4 text-gray-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={NOTE_PATH} />
          </svg>
        )}
        <div className="min-w-0 flex-1">
          <span className={`text-sm truncate block ${done ? "text-gray-400 line-through" : "text-white"}`}>{item.title}</span>
          {showBook && item.bookName && (
            <span className="text-gray-500 text-xs truncate block">{item.bookName}</span>
          )}
        </div>
        {done && <span className="text-gray-500 text-xs shrink-0">Done today</span>}
        {ARROW}
      </button>
      {/* The song's tabs, in its own tab order, hung off a line under the
          song's icon. Each opens right here on Home. */}
      {tabs.length > 0 && (
        <div className={`ml-5 pl-7 border-l border-gray-700 ${done ? "opacity-50" : ""}`}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => onGoToTab(practiceTabRow(item, tab))}
              className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md hover:bg-gray-700/50 transition-colors text-left group"
            >
              {tab.kind === "gp" && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-900 text-purple-200 border border-purple-700 shrink-0">GP</span>
              )}
              <span className="text-sm truncate flex-1 min-w-0 text-gray-300 group-hover:text-white">{tab.name}</span>
              <TabSpeedPill speed={tab.speed} />
              {ARROW}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
