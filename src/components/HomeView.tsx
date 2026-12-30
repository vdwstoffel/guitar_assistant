"use client";

import { useEffect, useMemo, useState } from "react";
import { daySections, nextTodayStep, openTodayStep, otherPracticeItems, rankHomeSections, todayRows, type PracticeItem, type TodayRow } from "@/lib/homeSections";
import { PRACTICE_PLAYED_EVENT } from "@/lib/metrics/playedEvent";
import type { PracticeBookCard } from "@/lib/practiceBooks";
import { isPlayedToday as isDoneToday } from "@/lib/relativeDate";
import InProgressCard, { type InProgressCardProps } from "./home/InProgressCard";

interface HomeViewProps extends Omit<InProgressCardProps, "sections" | "isDoneToday" | "today" | "onOpenToday"> {
  /** Bumped after anything that changes the list: Done, Start, a tab closed. */
  refreshToken: number;
  /** Today's rows for the empty right side; null until the books have loaded once. */
  onTodayRows?: (rows: TodayRow[] | null) => void;
  /** The tab open in the panel, if any: Next moves on from it to the row's next tab. */
  openTabId?: string | null;
}

/**
 * Home's list: the books being worked through (/api/practice-books) and the
 * jam tracks and YouTube videos in progress (/api/in-progress). It sits in
 * the left column of the practice frame; picking an exercise loads it into
 * the player and the panel beside it.
 */
export default function HomeView({ refreshToken, onTodayRows, openTabId = null, ...cardProps }: HomeViewProps) {
  const [books, setBooks] = useState<PracticeBookCard[]>([]);
  const [items, setItems] = useState<PracticeItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // Set when the books could not be fetched, so an outage never reads as "no books".
  const [loadFailed, setLoadFailed] = useState(false);
  // Until the books have answered once, nothing may read as "All played today".
  const [booksLoaded, setBooksLoaded] = useState(false);
  // Bumped when a play is recorded, so a row just played greys out without
  // waiting for the next Mark complete, Start or reload.
  const [playedTick, setPlayedTick] = useState(0);
  useEffect(() => {
    const onPlayed = () => setPlayedTick((n) => n + 1);
    window.addEventListener(PRACTICE_PLAYED_EVENT, onPlayed);
    return () => window.removeEventListener(PRACTICE_PLAYED_EVENT, onPlayed);
  }, []);

  useEffect(() => {
    // Refetches can overlap (Done twice, a tab closed): only the latest may land.
    let cancelled = false;
    const fetchData = async () => {
      try {
        const [booksRes, itemsRes] = await Promise.all([fetch("/api/practice-books"), fetch("/api/in-progress")]);
        const [booksJson, itemsJson] = await Promise.all([
          booksRes.ok ? booksRes.json() : null,
          itemsRes.ok ? itemsRes.json() : null,
        ]);
        if (cancelled) return;
        if (booksJson) {
          setBooks(booksJson);
          setBooksLoaded(true);
        }
        if (itemsJson) setItems(itemsJson);
        setLoadFailed(!booksJson);
      } catch {
        // Keep what is on screen, and say the refresh failed.
        if (!cancelled) setLoadFailed(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    fetchData();
    return () => {
      cancelled = true;
    };
  }, [refreshToken, playedTick]);

  const sections = useMemo(() => rankHomeSections(books, otherPracticeItems(items), isDoneToday), [books, items]);
  // Every book's Revise and Now, then Other: what the header counts (a row
  // counts until its recording and every tab are played) and Next steps
  // through, recording then tabs. In the day's fixed order, not the list's, so finishing a
  // book (which moves it down the list) doesn't send Next back to the top.
  const rows = useMemo(() => todayRows(daySections(books, otherPracticeItems(items)), isDoneToday), [books, items]);
  useEffect(() => {
    onTodayRows?.(booksLoaded ? rows : null);
  }, [booksLoaded, rows, onTodayRows]);
  const today = rows.length
    ? { left: rows.filter((r) => !r.done).length, next: nextTodayStep(rows, cardProps.isSelected, openTabId, isDoneToday) }
    : null;

  return (
    <div className="h-full overflow-hidden bg-gray-900 p-4 flex flex-col">
      {isLoading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-14 bg-gray-800 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {loadFailed && (
            <p role="alert" className="text-sm text-red-400 px-1 pb-3">
              Couldn&apos;t load your books — try reloading the page.
            </p>
          )}
          {sections.length > 0 ? (
            <InProgressCard
              sections={sections}
              isDoneToday={isDoneToday}
              today={today}
              onOpenToday={(step) => openTodayStep(step, cardProps)}
              {...cardProps}
            />
          ) : (
            !loadFailed && <p className="text-sm text-gray-500 p-4">Mark a book In Progress in Lessons and it shows up here.</p>
          )}
        </>
      )}
    </div>
  );
}
