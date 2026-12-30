"use client";

import { useState } from "react";
import type { CursorRef } from "@/lib/bookCursor";
import { getBookCoverUrl } from "@/lib/covers";
import { hasRowsLeftToday, todayStepLabel, type HomeSection, type PracticeItem, type TodayStep } from "@/lib/homeSections";
import type { PracticeBookCard, PracticeEntry } from "@/lib/practiceBooks";
import { practiceTabRow, type PracticeTabRow } from "@/lib/practiceTabs";
import TabChips from "@/components/tabs/TabChips";
import { fromEmptySpace } from "./fromEmptySpace";
import RowTag from "./RowTag";

export type { PracticeItem } from "@/lib/homeSections";

export interface InProgressCardProps {
  sections: HomeSection[];
  /** Whether a row is the exercise loaded in the practice frame now. */
  isSelected: (ref: CursorRef) => boolean;
  /** The player's speed for the exercise loaded now (null for any other), so its row follows a change at once. */
  liveSpeed?: (ref: CursorRef) => number | null;
  isDoneToday: (lastPracticed: string | null) => boolean;
  /** Load an exercise into the practice frame, right here on Home. */
  onSelect: (bookId: string, ref: CursorRef) => void;
  /** Mark complete: the exercise is finished; the server marks the next one. */
  onDone: (bookId: string, ref: CursorRef) => Promise<void>;
  /** A book with nothing in progress: start the item offered. */
  onStart: (bookId: string, ref: CursorRef) => Promise<void>;
  /** A tab chip on a row: open that tab. */
  onGoToTab: (row: PracticeTabRow) => void;
  /** A book's ↗: open it in Lessons. */
  onOpenBook: (book: PracticeBookCard) => void;
  /** Jam tracks and YouTube videos still open in their own sections. */
  onGoToOther: (item: PracticeItem) => void;
  /** How much of today's rows is left, and the one Next opens; null when nothing is in progress. */
  today?: { left: number; next: TodayStep | null } | null;
  /** Next: open that step — a recording as its row would, a tab as its chip would. */
  onOpenToday?: (step: TodayStep) => void;
}

const NOTE_PATH =
  "M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3";

const refOf = (entry: { kind: CursorRef["kind"]; id: string }): CursorRef => ({ kind: entry.kind, id: entry.id });

/**
 * Home's In Progress card. Every book being worked through shows the last
 * exercise finished (Revise) above the one being worked on (Now, with
 * Mark complete), each with its tabs as chips on its own line; clicking
 * either loads it into the practice frame beside the list. Kept calm: no
 * author line, no arrows, a speed only on a slowed-down tab. Jam tracks and
 * YouTube videos form one Other group that still opens their own pages.
 */
export default function InProgressCard(props: InProgressCardProps) {
  const { sections, today, onOpenToday } = props;
  const hasBooks = sections.some((s) => s.kind === "book");
  if (sections.length === 0) return null;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-gray-800 rounded-lg border border-gray-700 p-3">
      <div className="mb-2 px-1 flex items-center gap-2 shrink-0">
        <h2 className="text-white font-medium flex items-center gap-2 shrink-0">
          <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
          In Progress
        </h2>
        {today && <TodayStatus left={today.left} next={today.next} onOpen={onOpenToday} />}
      </div>
      <div className="overflow-y-auto min-h-0 flex-1 space-y-3">
        {sections.map((section) =>
          section.kind === "book" ? (
            <BookBlock key={section.book.id} book={section.book} {...props} />
          ) : (
            <section key="other" aria-label="Other" className="pt-2">
              {/* Only worth a label when there are books to set it apart from. */}
              {hasBooks && (
                <h3 className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-gray-500">Other</h3>
              )}
              {section.items.map((item) => (
                <OtherRow key={(item.trackId ?? item.jamTrackId ?? item.bookVideoId ?? item.videoId)!} item={item} {...props} />
              ))}
            </section>
          ),
        )}
      </div>
    </div>
  );
}

/**
 * The header's right side: how many of today's rows are left (recording or a
 * tab not played yet), and Next — the next thing not played after what's on
 * screen. Next never moves on by itself.
 */
function TodayStatus({ left, next, onOpen }: { left: number; next: TodayStep | null; onOpen?: (step: TodayStep) => void }) {
  if (left === 0) return <span className="ml-auto text-xs font-normal text-green-400">All played today</span>;
  const label = next ? todayStepLabel(next) : "";
  return (
    <span className="ml-auto flex items-center gap-3 min-w-0 font-normal">
      <span className="text-xs text-gray-400 tabular-nums shrink-0">{left} left today</span>
      {next && (
        <button
          onClick={() => onOpen?.(next)}
          title={`Next: ${label}`}
          className="flex items-center gap-1 min-w-0 px-2.5 py-1 rounded text-xs text-white bg-blue-600 hover:bg-blue-500"
        >
          <span className="shrink-0">Next:</span>{" "}
          <span className="truncate max-w-[20rem]">{label}</span>
          {/* U+FE0E: the plain triangle, not the emoji. */}
          <span className="shrink-0" aria-hidden>{"\u25B6\uFE0E"}</span>
        </button>
      )}
    </span>
  );
}

/** What the NOW row says when a book has no Now. */
function statusText(book: PracticeBookCard): string {
  if (book.complete) return "Book complete 🎉";
  if (book.startTarget) return "No track in progress";
  return "No tracks in this book yet";
}

/** One book: its header, then Revise above Now, each with its tabs as chips. */
function BookBlock({ book, isSelected, liveSpeed, isDoneToday, onSelect, onDone, onStart, onGoToTab, onOpenBook }: InProgressCardProps & { book: PracticeBookCard }) {
  const speedOf = (entry: PracticeEntry) => liveSpeed?.(refOf(entry)) ?? entry.speed;
  const pct = book.totalCount > 0 ? Math.round((book.completedCount / book.totalCount) * 100) : 0;
  return (
    // A book with practice left today sits on a slightly lighter background, so it stands out from those done.
    <section
      aria-label={book.name}
      data-today={hasRowsLeftToday(book, isDoneToday) ? "left" : undefined}
      className="rounded-lg py-1 data-[today=left]:bg-gray-700/30"
    >
      <div className="flex items-center gap-3 px-2 py-1">
        <Cover book={book} />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-white truncate">{book.name}</div>
          {book.totalCount > 0 && (
            <div className="mt-1 h-0.5 rounded-full bg-gray-700 overflow-hidden" title={`${book.completedCount} of ${book.totalCount} done`}>
              <div className="h-full rounded-full bg-green-500" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
        {book.totalCount > 0 && (
          <span className="text-[11px] text-gray-500 tabular-nums shrink-0">
            {book.completedCount}/{book.totalCount}
          </span>
        )}
        <button
          onClick={() => onOpenBook(book)}
          aria-label={`Open ${book.name} in Lessons`}
          title="Open in Lessons"
          className="w-6 h-6 flex items-center justify-center rounded text-gray-500 hover:text-white hover:bg-gray-700 shrink-0"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 17L17 7M9 7h8v8" />
          </svg>
        </button>
      </div>

      {/* Rows start under the book's name, past its cover. */}
      <div className="pl-11 space-y-0.5">
        {book.revise && (
          <EntryRow
            entry={book.revise}
            role="revise"
            speed={speedOf(book.revise)}
            selected={isSelected(refOf(book.revise))}
            playedToday={isDoneToday(book.revise.lastPracticed)}
            onSelect={() => onSelect(book.id, refOf(book.revise!))}
            chips={<Chips book={book} entry={book.revise} isDoneToday={isDoneToday} onGoToTab={onGoToTab} />}
          />
        )}
        {book.now ? (
          <EntryRow
            entry={book.now}
            selected={isSelected(refOf(book.now))}
            role="now"
            speed={speedOf(book.now)}
            playedToday={isDoneToday(book.now.lastPracticed)}
            onSelect={() => onSelect(book.id, refOf(book.now!))}
            chips={<Chips book={book} entry={book.now} isDoneToday={isDoneToday} onGoToTab={onGoToTab} />}
            action={<DoneButton title={book.now.title} speed={speedOf(book.now)} onDone={() => onDone(book.id, refOf(book.now!))} />}
          />
        ) : (
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <RowTag role="now" />
            <span className={`text-sm flex-1 ${book.complete ? "text-green-400" : "text-gray-500"}`}>{statusText(book)}</span>
            {book.startTarget && <StartButton title={book.startTarget.title} onStart={() => onStart(book.id, refOf(book.startTarget!))} />}
          </div>
        )}
      </div>
    </section>
  );
}

/** Every row's first line is this tall, so the title, page and button stay on it while chips wrap below. */
const LINE = "h-6 flex items-center";

/** The chips take the room between the title and the slots, lined up on the right. */
const CHIPS = "flex-1 min-w-0 leading-6";

/**
 * The two slots every row ends in, the same width on every row — the page,
 * then one as wide as Mark complete (empty on Revise and Other) — so the
 * chips, the pages and the buttons each line up in a column down the list.
 */
function RowEnd({ page, action }: { page?: number | null; action?: React.ReactNode }) {
  return (
    <>
      <span className={`${LINE} w-9 justify-end shrink-0 text-[11px] text-gray-500 tabular-nums`}>{page != null && `p.${page}`}</span>
      <span data-slot="action" className={`${LINE} min-w-[6.5rem] justify-end gap-2 shrink-0`}>{action}</span>
    </>
  );
}

/**
 * A Revise or Now row: click it to load that exercise. Its tabs sit as chips
 * on the same line, lined up on the right against the page, wrapping (still
 * on the right) when they don't fit. Once its recording or video was played today it is greyed out
 * and struck through — its chips and button stay at full strength, since
 * they are still real choices.
 */
function EntryRow({
  entry,
  role,
  speed,
  selected,
  playedToday,
  onSelect,
  chips,
  action,
}: {
  entry: PracticeEntry;
  role: "revise" | "now";
  /** Its recording's or video's speed: shown beside the title when it isn't 100%. */
  speed: number;
  selected: boolean;
  playedToday: boolean;
  onSelect: () => void;
  chips?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const titleColour = playedToday ? "text-gray-500 line-through" : role === "now" ? "text-white" : "text-gray-300";
  return (
    <div
      data-row
      aria-current={selected ? "true" : undefined}
      onClick={fromEmptySpace(onSelect)}
      className={`flex items-start gap-2 px-2 py-1.5 rounded-md cursor-pointer transition-colors ${
        selected ? "bg-gray-700/70 shadow-[inset_2px_0_0_#3b82f6]" : "hover:bg-gray-700/40"
      }`}
    >
      <button onClick={onSelect} className={`${LINE} gap-2.5 shrink-0 max-w-[50%] min-w-0 text-left`}>
        <RowTag role={role} muted={playedToday} />
        <span className={`text-sm truncate min-w-0 ${titleColour}`}>
          {entry.chapter && <span className="text-gray-500">{entry.chapter} · </span>}
          {entry.title}
        </span>
        {speed !== 100 && (
          <span className="text-[11px] text-amber-400 tabular-nums shrink-0" title={`The ${entry.kind === "video" ? "video" : entry.kind === "tab" ? "tab" : "recording"} plays at ${speed}%`}>
            {speed}%
          </span>
        )}
      </button>
      <div className={CHIPS}>{chips}</div>
      <RowEnd page={entry.pdfPage} action={action} />
    </div>
  );
}

/** A row's tabs as small chips that wrap. A speed shows only when the tab is slowed down. */
function Chips({
  book,
  entry,
  isDoneToday,
  onGoToTab,
}: {
  book: PracticeBookCard;
  entry: PracticeEntry;
  /** A chip played today is struck through, like a row. */
  isDoneToday: (lastPlayed: string | null) => boolean;
  onGoToTab: (row: PracticeTabRow) => void;
}) {
  if (entry.tabs.length === 0) return null;
  const source = {
    trackId: entry.kind === "track" ? entry.id : null,
    jamTrackId: null,
    bookVideoId: entry.kind === "video" ? entry.id : null,
    title: entry.title,
    bookName: book.name,
    authorId: book.authorId,
    bookId: book.id,
    lastPracticed: entry.lastPracticed,
  };
  return (
    <TabChips
      tabs={entry.tabs}
      rowTitle={entry.title}
      align="end"
      isDoneToday={isDoneToday}
      onOpen={(tab) => onGoToTab(practiceTabRow(source, tab))}
    />
  );
}

function Cover({ book }: { book: PracticeBookCard }) {
  const coverUrl = getBookCoverUrl(book);
  return coverUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- streamed from our own API, like every other cover
    <img src={coverUrl} alt="" className="w-8 h-8 rounded object-cover bg-gray-700 shrink-0" loading="lazy" />
  ) : (
    <div className="w-8 h-8 rounded bg-gray-700 flex items-center justify-center shrink-0">
      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={NOTE_PATH} />
      </svg>
    </div>
  );
}

/**
 * Mark complete: the exercise is finished (not "done for today" — playing
 * it is what counts for today); the server marks the next exercise.
 * Held back while the row plays below 100% — the same speed the row shows,
 * which for a linked recording is its slowest tab. Faster than 100% is fine.
 */
function DoneButton({ title, speed, onDone }: { title: string; speed: number; onDone: () => Promise<void> }) {
  const tooSlow = speed < 100;
  return (
    // The reason sits on a wrapper: some browsers show no tooltip on a disabled button.
    <span className="contents" title={tooSlow ? `Get it to 100% first — it plays at ${speed}%` : undefined}>
      <PendingButton
        onClick={onDone}
        disabled={tooSlow}
        ariaLabel={`Mark ${title} complete`}
        title={tooSlow ? undefined : "Mark it complete and move on to the next one"}
        className="shrink-0 text-xs px-2 py-0.5 rounded border border-green-700/80 text-green-300 hover:bg-green-700/20 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
      >
        Mark complete
      </PendingButton>
    </span>
  );
}

function StartButton({ title, onStart }: { title: string; onStart: () => Promise<void> }) {
  return (
    <PendingButton
      onClick={onStart}
      className="shrink-0 max-w-[40%] truncate text-xs px-2 py-0.5 rounded-full border border-blue-700 text-blue-300 hover:bg-blue-700/20 disabled:opacity-50"
    >
      {`Start: ${title}`}
    </PendingButton>
  );
}

/**
 * A button that holds itself disabled until its promise settles, so a
 * double click acts once. If the action fails it says so beside the button,
 * and the button comes back for another try.
 */
function PendingButton({
  onClick,
  disabled = false,
  ariaLabel,
  title,
  className,
  children,
}: {
  onClick: () => Promise<void>;
  /** Not available at all right now (as opposed to busy saving). */
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  className: string;
  children: React.ReactNode;
}) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      {failed && (
        <span role="alert" className="shrink-0 text-xs text-red-400">
          Didn&apos;t save — try again
        </span>
      )}
      <button
        aria-label={ariaLabel}
        title={title}
        disabled={pending || disabled}
        className={className}
        onClick={async () => {
          if (pending || disabled) return;
          setPending(true);
          setFailed(false);
          try {
            await onClick();
          } catch (error) {
            console.error("Home action failed:", error);
            setFailed(true);
          } finally {
            setPending(false);
          }
        }}
      >
        {children}
      </button>
    </>
  );
}

/** A jam track or YouTube video: opens its own page, as before. Its tabs sit as chips on its line. */
function OtherRow({ item, isDoneToday, onGoToOther, onGoToTab }: InProgressCardProps & { item: PracticeItem }) {
  const playedToday = isDoneToday(item.lastPracticed);
  const tabs = item.tabs ?? [];
  const open = () => onGoToOther(item);
  return (
    <div
      data-row
      onClick={fromEmptySpace(open)}
      className="flex items-start gap-2 px-2 py-1.5 rounded-md cursor-pointer hover:bg-gray-700/40 transition-colors"
    >
      <button onClick={open} className={`${LINE} gap-2 shrink-0 max-w-[50%] min-w-0 text-left`}>
        <span className={`text-[10px] uppercase tracking-wide w-14 shrink-0 ${item.videoId ? "text-red-400" : "text-purple-400"}`}>
          {item.videoId ? "YouTube" : "Jam"}
        </span>
        <span className={`text-sm truncate min-w-0 ${playedToday ? "text-gray-500 line-through" : "text-gray-300"}`}>{item.title}</span>
      </button>
      <div className={CHIPS}>
        {tabs.length > 0 && (
          <TabChips tabs={tabs} rowTitle={item.title} align="end" isDoneToday={isDoneToday} onOpen={(tab) => onGoToTab(practiceTabRow(item, tab))} />
        )}
      </div>
      <RowEnd />
    </div>
  );
}
