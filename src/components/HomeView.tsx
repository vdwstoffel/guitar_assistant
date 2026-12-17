"use client";

import { useState, useEffect, useMemo } from "react";
import { AuthorSummary } from "@/types";
import type { PracticeTabRow } from "@/lib/practiceTabs";
import { formatRelativeDate } from "@/lib/relativeDate";
import InProgressCard, { type PracticeBook, type PracticeItem } from "./home/InProgressCard";

interface FavoriteTrack {
  trackId: string;
  title: string;
  bookId: string;
  bookName: string;
  authorId: string;
  authorName: string;
}

interface FavoriteJamTrack {
  jamTrackId: string;
  title: string;
}

interface RevisitItem {
  trackId: string | null;
  jamTrackId: string | null;
  title: string;
  bookName: string | null;
  authorId: string | null;
  bookId: string | null;
  lastPracticed: string | null;
}

interface Props {
  onGoToTrack: (trackId: string | null, jamTrackId: string | null, authorId: string | null, bookId: string | null, bookVideoId?: string | null, videoId?: string | null) => void;
  /** A tab listed under its song: open that tab. */
  onGoToTab: (row: PracticeTabRow) => void;
  /** Bumped when a tab opened from here closes: refetch, speeds may have moved. */
  refreshToken?: number;
  authors: AuthorSummary[];
}

export default function HomeView({ onGoToTrack, onGoToTab, refreshToken = 0, authors }: Props) {
  const [tracks, setTracks] = useState<FavoriteTrack[]>([]);
  const [jamTracks, setJamTracks] = useState<FavoriteJamTrack[]>([]);
  const [inProgressItems, setInProgressItems] = useState<PracticeItem[]>([]);
  const [revisitItems, setRevisitItems] = useState<RevisitItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Refetches can overlap (close, reopen, close): only the latest may land.
    let cancelled = false;
    const fetchData = async () => {
      try {
        const [favRes, ipRes, revisitRes] = await Promise.all([
          fetch("/api/favorites"),
          fetch("/api/in-progress"),
          fetch("/api/revisit-tracks"),
        ]);
        const [fav, inProgress, revisit] = await Promise.all([
          favRes.ok ? favRes.json() : null,
          ipRes.ok ? ipRes.json() : null,
          revisitRes.ok ? revisitRes.json() : null,
        ]);
        // Checked after every await, so a superseded response never lands.
        if (cancelled) return;
        if (fav) {
          setTracks(fav.tracks);
          setJamTracks(fav.jamTracks);
        }
        if (inProgress) setInProgressItems(inProgress);
        if (revisit) setRevisitItems(revisit);
      } catch {
        // Silently handle errors
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
    return () => {
      cancelled = true;
    };
  }, [refreshToken]);

  const inProgressBooks = useMemo(() => {
    const books: PracticeBook[] = [];
    for (const author of authors) {
      for (const book of author.books) {
        if (book.inProgress) {
          books.push({
            id: book.id,
            name: book.name,
            authorId: author.id,
            authorName: author.name,
            completedCount: book.completedCount ?? 0,
            totalCount: book.totalCount ?? 0,
            coverTrackPath: book.coverTrackPath ?? null,
            customCoverPath: book.customCoverPath ?? null,
          });
        }
      }
    }
    return books;
  }, [authors]);

  const hasFavorites = tracks.length > 0 || jamTracks.length > 0;

  return (
    <div className="h-full overflow-hidden bg-gray-900 p-4 sm:p-6">
      {/* Loading */}
      {isLoading && (
        <div className="max-w-4xl mx-auto space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-14 bg-gray-800 rounded-lg animate-pulse" />
          ))}
        </div>
      )}

      {!isLoading && (
        <div className="h-full flex flex-col lg:flex-row gap-4 lg:gap-6">
          {/* Left column - 50% */}
          <div className="lg:w-1/2 min-h-0 flex flex-col gap-4">
          {/* In Progress: the books being worked through, their songs and tabs */}
          {(inProgressItems.length > 0 || inProgressBooks.length > 0) && (
            <InProgressCard
              items={inProgressItems}
              books={inProgressBooks}
              onGoToTrack={onGoToTrack}
              onGoToTab={onGoToTab}
            />
          )}
          </div>

          {/* Right column - 50% */}
          <div className="lg:w-1/2 min-h-0 flex flex-col gap-4">
              {/* Favorites */}
              {hasFavorites && (
                <div className="flex-1 min-h-0 flex flex-col bg-gray-800 rounded-lg border border-gray-700 p-4">
                  <h2 className="text-white font-medium mb-3 flex items-center gap-2 shrink-0">
                    <svg className="w-5 h-5 text-yellow-400" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                    Favorites
                  </h2>
                  <div className="space-y-1 overflow-y-auto min-h-0 flex-1">
                    {tracks.map((track) => (
                      <button
                        key={track.trackId}
                        onClick={() => onGoToTrack(track.trackId, null, track.authorId, track.bookId)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-gray-700/50 transition-colors text-left group"
                      >
                        <svg className="w-4 h-4 text-yellow-400 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                        </svg>
                        <div className="min-w-0 flex-1">
                          <span className="text-white text-sm truncate block">{track.title}</span>
                          <span className="text-gray-500 text-xs truncate block">{track.authorName} - {track.bookName}</span>
                        </div>
                        <svg className="w-4 h-4 text-gray-500 group-hover:text-white transition-colors shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                        </svg>
                      </button>
                    ))}
                    {jamTracks.map((jt) => (
                      <button
                        key={jt.jamTrackId}
                        onClick={() => onGoToTrack(null, jt.jamTrackId, null, null)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-gray-700/50 transition-colors text-left group"
                      >
                        <svg className="w-4 h-4 text-yellow-400 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                        </svg>
                        <div className="min-w-0 flex-1">
                          <span className="text-white text-sm truncate block">{jt.title}</span>
                          <span className="text-xs text-purple-400">Jam Track</span>
                        </div>
                        <svg className="w-4 h-4 text-gray-500 group-hover:text-white transition-colors shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                        </svg>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Revisit Old Tracks */}
              {revisitItems.length > 0 && (
                <div className="flex-1 min-h-0 flex flex-col bg-gray-800 rounded-lg border border-gray-700 p-4">
                  <h2 className="text-white font-medium mb-3 flex items-center gap-2 shrink-0">
                    <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Revisit Old Tracks
                  </h2>
                  <div className="space-y-1 overflow-y-auto min-h-0 flex-1">
                    {revisitItems.map((item) => (
                      <button
                        key={item.trackId ?? item.jamTrackId}
                        onClick={() => onGoToTrack(item.trackId, item.jamTrackId, item.authorId, item.bookId)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md hover:bg-gray-700/50 transition-colors text-left group"
                      >
                        {item.jamTrackId ? (
                          <span className="text-xs bg-purple-500/20 text-purple-400 px-1.5 py-0.5 rounded shrink-0">Jam</span>
                        ) : (
                          <svg className="w-4 h-4 text-green-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                        <div className="min-w-0 flex-1">
                          <span className="text-white text-sm truncate block">{item.title}</span>
                          {item.bookName && (
                            <span className="text-gray-500 text-xs truncate block">{item.bookName}</span>
                          )}
                        </div>
                        {item.lastPracticed && (
                          <span className="text-gray-500 text-xs shrink-0">
                            {formatRelativeDate(item.lastPracticed)}
                          </span>
                        )}
                        <svg className="w-4 h-4 text-gray-500 group-hover:text-white transition-colors shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                        </svg>
                      </button>
                    ))}
                  </div>
                </div>
              )}
          </div>
        </div>
      )}
    </div>
  );
}
