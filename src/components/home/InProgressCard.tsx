"use client";

import { useState } from "react";
import type { CursorRef } from "@/lib/bookCursor";
import { getBookCoverUrl } from "@/lib/covers";
import type { HomeSection, PracticeItem } from "@/lib/homeSections";
import type { PracticeBookCard, PracticeEntry } from "@/lib/practiceBooks";
import { practiceTabRow, type PracticeTabRef, type PracticeTabRow } from "@/lib/practiceTabs";

export type { PracticeItem } from "@/lib/homeSections";

export interface InProgressCardProps {
  sections: HomeSection[];
  /** The book whose exercise is loaded in the practice frame: it is the one shown open. */
  openBookId: string | null;
  /** Whether a row is the exercise loaded in the practice frame now. */
  isSelected: (ref: CursorRef) => boolean;
  isDoneToday: (lastPracticed: string | null) => boolean;
  /** Load an exercise into the practice frame, right here on Home. */
  onSelect: (bookId: string, ref: CursorRef) => void;
  /** ✓ Done: complete it; the server marks the next one. */
  onDone: (bookId: string, ref: CursorRef) => Promise<void>;
  /** A book with nothing in progress: start the item offered. */
  onStart: (bookId: string, ref: CursorRef) => Promise<void>;
  /** A tab chip under Now: open that tab. */
  onGoToTab: (row: PracticeTabRow) => void;
  /** The open book's ↗: open it in Lessons. */
  onOpenBook: (book: PracticeBookCard) => void;
  /** Jam tracks and YouTube videos still open in their own sections. */
  onGoToOther: (item: PracticeItem) => void;
}

const NOTE_PATH =
  "M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3";

const refOf = (entry: { kind: CursorRef["kind"]; id: string }): CursorRef => ({ kind: entry.kind, id: entry.id });

/**
 * Home's In Progress card, kept quiet: every book is one line — its name and
 * Now exercise, with a ✓ to complete it — and only the book whose exercise
 * is loaded opens, showing the last one finished (↺, for revision), Now, and
 * Now's tabs as chips. Clicking a line loads that book's exercise into the
 * practice frame beside the list, which opens it. Jam tracks and YouTube
 * videos form one Other group that still opens their own pages.
 */
export default function InProgressCard(props: InProgressCardProps) {
  const { sections, openBookId } = props;
  const hasBooks = sections.some((s) => s.kind === "book");
  if (sections.length === 0) return null;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-gray-800 rounded-lg border border-gray-700 p-3">
      <h2 className="mb-2 px-1 text-white font-medium flex items-center gap-2 shrink-0">
        <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
        In Progress
      </h2>
      <div className="overflow-y-auto min-h-0 flex-1 space-y-0.5">
        {sections.map((section) =>
          section.kind === "book" ? (
            section.book.id === openBookId ? (
              <OpenBook key={section.book.id} book={section.book} {...props} />
            ) : (
              <BookLine key={section.book.id} book={section.book} {...props} />
            )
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

/** What a book's line or status says when it has no Now. */
function statusText(book: PracticeBookCard): string {
  if (book.complete) return "Book complete 🎉";
  if (book.startTarget) return "No track in progress";
  return "No tracks in this book yet";
}

/** A collapsed book: one line. Clicking it loads Now (or Revise, for a book with no Now). */
function BookLine({ book, isDoneToday, onSelect, onDone, onStart }: InProgressCardProps & { book: PracticeBookCard }) {
  const target = book.now ?? book.revise;
  const dimmed = book.now ? isDoneToday(book.now.lastPracticed) : false;
  const content = (
    <>
      <Cover book={book} />
      <span className="text-sm text-white truncate max-w-[45%] shrink-0">{book.name}</span>
      <span className="text-gray-600 shrink-0">·</span>
      <span className={`text-sm truncate flex-1 min-w-0 ${book.now ? "text-gray-300" : book.complete ? "text-green-400" : "text-gray-500"}`}>
        {book.now ? book.now.title : statusText(book)}
      </span>
    </>
  );
  return (
    <section aria-label={book.name} className={`flex items-center gap-2 rounded-md pr-2 hover:bg-gray-700/40 transition-colors ${dimmed ? "opacity-50" : ""}`}>
      {target ? (
        <button onClick={() => onSelect(book.id, refOf(target))} className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 text-left">
          {content}
        </button>
      ) : (
        <div className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5">{content}</div>
      )}
      {book.now ? (
        <DoneButton title={book.now.title} onDone={() => onDone(book.id, refOf(book.now!))} />
      ) : (
        book.startTarget && <StartButton title={book.startTarget.title} onStart={() => onStart(book.id, refOf(book.startTarget!))} />
      )}
    </section>
  );
}

/** The book whose exercise is loaded: Revise above Now, and Now's tabs as chips. */
function OpenBook({ book, isSelected, isDoneToday, onSelect, onDone, onStart, onGoToTab, onOpenBook }: InProgressCardProps & { book: PracticeBookCard }) {
  const pct = book.totalCount > 0 ? Math.round((book.completedCount / book.totalCount) * 100) : 0;
  const nowDone = book.now ? isDoneToday(book.now.lastPracticed) : false;
  return (
    <section aria-label={book.name} className="rounded-lg bg-gray-900/40 border border-gray-700/60 px-2 py-2 my-1">
      <div className="flex items-center gap-2 px-1">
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

      <div className="mt-1.5 pl-9 space-y-0.5">
        {book.revise && (
          <EntryRow entry={book.revise} selected={isSelected(refOf(book.revise))} onSelect={() => onSelect(book.id, refOf(book.revise!))}>
            <span className="text-xs text-gray-400 truncate flex-1 min-w-0">↺ {book.revise.title}</span>
          </EntryRow>
        )}
        {book.now ? (
          <>
            <EntryRow
              entry={book.now}
              selected={isSelected(refOf(book.now))}
              dimmed={nowDone}
              onSelect={() => onSelect(book.id, refOf(book.now!))}
              action={<DoneButton title={book.now.title} onDone={() => onDone(book.id, refOf(book.now!))} />}
            >
              <span className="text-sm text-white truncate flex-1 min-w-0">{book.now.title}</span>
            </EntryRow>
            <Chips book={book} entry={book.now} dimmed={nowDone} onGoToTab={onGoToTab} />
          </>
        ) : (
          <div className="flex items-center gap-2 px-2 py-1">
            <span className={`text-sm flex-1 ${book.complete ? "text-green-400" : "text-gray-500"}`}>{statusText(book)}</span>
            {book.startTarget && <StartButton title={book.startTarget.title} onStart={() => onStart(book.id, refOf(book.startTarget!))} />}
          </div>
        )}
      </div>
    </section>
  );
}

/** A Revise or Now row in the open book: click it to load that exercise. */
function EntryRow({
  entry,
  selected,
  dimmed = false,
  onSelect,
  action,
  children,
}: {
  entry: PracticeEntry;
  selected: boolean;
  dimmed?: boolean;
  onSelect: () => void;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      aria-current={selected ? "true" : undefined}
      className={`flex items-center gap-2 rounded-md transition-colors ${
        selected ? "bg-gray-700/70 shadow-[inset_2px_0_0_#3b82f6]" : "hover:bg-gray-700/40"
      } ${dimmed ? "opacity-50" : ""}`}
    >
      <button onClick={onSelect} className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1 text-left">
        {children}
        {entry.pdfPage !== null && <span className="text-[11px] text-gray-500 shrink-0 tabular-nums">p.{entry.pdfPage}</span>}
      </button>
      {action && <span className="pr-1 shrink-0">{action}</span>}
    </div>
  );
}

/** Now's tabs as small chips that wrap. A speed shows only when the tab is slowed down. */
function Chips({
  book,
  entry,
  dimmed,
  onGoToTab,
}: {
  book: PracticeBookCard;
  entry: PracticeEntry;
  dimmed: boolean;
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
  return <ChipList tabs={entry.tabs} dimmed={dimmed} onOpen={(tab) => onGoToTab(practiceTabRow(source, tab))} />;
}

function ChipList({ tabs, dimmed, onOpen }: { tabs: PracticeTabRef[]; dimmed: boolean; onOpen: (tab: PracticeTabRef) => void }) {
  return (
    <div className={`flex flex-wrap gap-1 px-2 pt-0.5 pb-1 ${dimmed ? "opacity-50" : ""}`}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onOpen(tab)}
          title={tab.speed === 100 ? "Open this tab" : `Open this tab — practising at ${tab.speed}%`}
          className={`text-[11px] px-2 py-0.5 rounded-full transition-colors ${
            tab.kind === "gp" ? "bg-purple-900/60 text-purple-200 hover:bg-purple-800/70" : "bg-gray-700/70 text-gray-200 hover:bg-gray-600"
          }`}
        >
          {tab.kind === "gp" && <span className="mr-1 text-[9px] font-semibold text-purple-300">GP</span>}
          {tab.name}
          {tab.speed !== 100 && <span className="ml-1 text-amber-400 tabular-nums">{tab.speed}</span>}
        </button>
      ))}
    </div>
  );
}

function Cover({ book }: { book: PracticeBookCard }) {
  const coverUrl = getBookCoverUrl(book);
  return coverUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- streamed from our own API, like every other cover
    <img src={coverUrl} alt="" className="w-7 h-7 rounded object-cover bg-gray-700 shrink-0" loading="lazy" />
  ) : (
    <div className="w-7 h-7 rounded bg-gray-700 flex items-center justify-center shrink-0">
      <svg className="w-3.5 h-3.5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={NOTE_PATH} />
      </svg>
    </div>
  );
}

/** The small round ✓ that completes Now. */
function DoneButton({ title, onDone }: { title: string; onDone: () => Promise<void> }) {
  return (
    <PendingButton
      onClick={onDone}
      ariaLabel={`Mark ${title} done`}
      title="Done — mark it complete and move on"
      className="w-6 h-6 shrink-0 flex items-center justify-center rounded-full border border-green-700/80 text-green-400 text-xs hover:bg-green-700/25 disabled:opacity-50"
    >
      ✓
    </PendingButton>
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
  ariaLabel,
  title,
  className,
  children,
}: {
  onClick: () => Promise<void>;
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
        disabled={pending}
        className={className}
        onClick={async () => {
          if (pending) return;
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

/** A jam track or YouTube video: opens its own page, as before. Its tabs follow as chips. */
function OtherRow({ item, isDoneToday, onGoToOther, onGoToTab }: InProgressCardProps & { item: PracticeItem }) {
  const done = isDoneToday(item.lastPracticed);
  const tabs = item.tabs ?? [];
  return (
    <div className={done ? "opacity-50" : ""}>
      <button
        onClick={() => onGoToOther(item)}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-gray-700/40 transition-colors text-left"
      >
        <span className={`text-[10px] uppercase tracking-wide w-14 shrink-0 ${item.videoId ? "text-red-400" : "text-purple-400"}`}>
          {item.videoId ? "YouTube" : "Jam"}
        </span>
        <span className="text-sm text-gray-300 truncate flex-1 min-w-0">{item.title}</span>
      </button>
      {tabs.length > 0 && <ChipList tabs={tabs} dimmed={false} onOpen={(tab) => onGoToTab(practiceTabRow(item, tab))} />}
    </div>
  );
}
