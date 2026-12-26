"use client";

import { useEffect, useState } from "react";
import type { Chapter } from "@/types";
import type { TabBookGroup, TabBookRow } from "@/lib/tabBook";

/** A dragged exercise: its tab id. Song rows drag `application/x-guitar-item`, so neither list takes the other's. */
const TAB_DRAG_TYPE = "application/x-tab-book-tab";
/** The uncategorized group's key among the open groups (chapter ids are UUIDs). */
const UNCATEGORIZED = "uncategorized";
/** "Move to…" → "No chapter". */
const NO_CHAPTER = "none";

const groupKey = (group: TabBookGroup) => group.chapter?.id ?? UNCATEGORIZED;
const storageKey = (bookId: string) => `tab-book-expanded-${bookId}`;

function readSaved(bookId: string): string[] | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = localStorage.getItem(storageKey(bookId));
    return saved ? (JSON.parse(saved) as string[]) : null;
  } catch {
    return null;
  }
}

/**
 * The groups open when the list mounts, as the song list opens its chapters:
 * the chapters open last time, or else the one being worked on (an
 * in-progress tab), or else the first; Uncategorized as left last time (open
 * at first, and always while it holds the tab in progress); and the open
 * tab's group.
 */
function initialOpen(saved: string[] | null, groups: TabBookGroup[], activeTabId: string | null): Set<string> {
  const chapterGroups = groups.filter((g) => g.chapter);
  const chapterKeys = new Set(chapterGroups.map(groupKey));
  const open = new Set((saved ?? []).filter((key) => chapterKeys.has(key)));
  if (open.size === 0) {
    const current = chapterGroups.find((g) => g.rows.some((r) => r.tab.inProgress)) ?? chapterGroups[0];
    if (current) open.add(groupKey(current));
  }
  const loose = groups.find((g) => !g.chapter);
  if (loose?.rows.some((r) => r.tab.inProgress) || (saved ? saved.includes(UNCATEGORIZED) : true)) open.add(UNCATEGORIZED);
  const active = groups.find((g) => g.rows.some((r) => r.tab.id === activeTabId));
  if (active) open.add(groupKey(active));
  return open;
}

/**
 * Which groups are open, remembered per book in localStorage like the song
 * list's chapters. Opening a chapter closes the other chapters; Uncategorized
 * opens and closes on its own. The open tab's group opens when it changes.
 */
function useOpenGroups(bookId: string, groups: TabBookGroup[], activeTabId: string | null) {
  const [open, setOpen] = useState(() => initialOpen(readSaved(bookId), groups, activeTabId));

  const activeGroup = groups.find((g) => g.rows.some((r) => r.tab.id === activeTabId));
  const activeKey = activeGroup ? groupKey(activeGroup) : null;
  const [seenActiveKey, setSeenActiveKey] = useState(activeKey);
  if (activeKey !== seenActiveKey) {
    setSeenActiveKey(activeKey);
    if (activeKey && !open.has(activeKey)) setOpen(new Set(open).add(activeKey));
  }

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(bookId), JSON.stringify([...open]));
    } catch {
      // Not remembered; the list still works.
    }
  }, [bookId, open]);

  const toggle = (key: string) =>
    setOpen((prev) => {
      if (key === UNCATEGORIZED) {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      }
      const next = new Set<string>(prev.has(UNCATEGORIZED) ? [UNCATEGORIZED] : []);
      if (!prev.has(key)) next.add(key);
      return next;
    });

  return { isOpen: (key: string) => open.has(key), toggle };
}

export interface TabBookListProps {
  /** The book these are the exercises of: which chapters are open is remembered per book. Key the list by it. */
  bookId: string;
  /** The exercises by chapter (lib/tabBook `tabBookGroups`): every chapter, then the uncategorized ones. */
  groups: TabBookGroup[];
  /** The tab opened last from this list: highlighted like the playing track's row. */
  activeTabId: string | null;
  /** The page the book is open at, offered to rows that have none. */
  currentPdfPage: number;
  isPlayedToday(lastPlayedAt: string | null): boolean;
  /** Open the tab (click on) with the book at its page; the recording stays unloaded. */
  onOpen(row: TabBookRow): void;
  /** Play the recording from the exercise's marker. Only offered when there is one. */
  onListen(row: TabBookRow): void;
  onInProgress(row: TabBookRow, value: boolean): void;
  onComplete(row: TabBookRow, value: boolean): void;
  /** Shown when the row has no page, its own or its recording's. */
  onAssignPage(row: TabBookRow, page: number): void;
  onEdit(row: TabBookRow): void;
  /** List the exercise under another chapter (null: uncategorized), by drag or "Move to…". */
  onMoveToChapter(row: TabBookRow, chapterId: string | null): void;
  /** Rename a chapter, as from the song list's chapter header. */
  onChapterEdit?(chapter: Chapter): void;
  /** Delete a chapter (asked first): its exercises, and any recordings in it, become uncategorized. */
  onChapterDelete?(chapter: Chapter): Promise<void>;
}

/**
 * A tab book's exercises: one row per scored tab, in book order, under the
 * book's chapters like the song list's, styled like the track rows they
 * stand in for. Each has its own page, progress and chapter; the recordings
 * are listed separately, for reference.
 */
export default function TabBookList({
  bookId,
  groups,
  activeTabId,
  currentPdfPage,
  isPlayedToday,
  onOpen,
  onListen,
  onInProgress,
  onComplete,
  onAssignPage,
  onEdit,
  onMoveToChapter,
  onChapterEdit,
  onChapterDelete,
}: TabBookListProps) {
  const { isOpen, toggle } = useOpenGroups(bookId, groups, activeTabId);

  const chapters = groups.flatMap((g) => (g.chapter ? [g.chapter] : []));
  const noTabs = groups.every((g) => g.rows.length === 0);
  const noTabsNote = <p className="px-3 py-3 text-sm text-gray-500 italic">No tabs yet. Tabs scored on this book&apos;s recordings list here.</p>;
  // Without tabs a book's chapters still list here: the recordings fold leaves out tab-only ones.
  if (noTabs && chapters.length === 0) return noTabsNote;

  const renderRow = (row: TabBookRow, chapterId: string | null) => (
    <ExerciseRow
      key={row.tab.id}
      row={row}
      chapterId={chapterId}
      chapters={chapters}
      active={row.tab.id === activeTabId}
      playedToday={isPlayedToday(row.tab.lastPlayedAt ?? null)}
      currentPdfPage={currentPdfPage}
      onOpen={onOpen}
      onListen={onListen}
      onInProgress={onInProgress}
      onComplete={onComplete}
      onAssignPage={onAssignPage}
      onEdit={onEdit}
      onMoveToChapter={onMoveToChapter}
    />
  );

  // No chapters: just the exercises, as before chapters existed.
  if (chapters.length === 0) {
    return <div className="flex flex-col gap-1">{groups.flatMap((g) => g.rows).map((row) => renderRow(row, null))}</div>;
  }

  const byTabId = new Map(groups.flatMap((g) => g.rows.map((r) => [r.tab.id, { row: r, chapterId: g.chapter?.id ?? null }] as const)));
  const moveDropped = (tabId: string, chapterId: string | null) => {
    const found = byTabId.get(tabId);
    if (found && found.chapterId !== chapterId) onMoveToChapter(found.row, chapterId);
  };

  return (
    <div className="flex flex-col">
      {noTabs && noTabsNote}
      {groups.map((group) => {
        const key = groupKey(group);
        const expanded = isOpen(key);
        const name = group.chapter?.name ?? "Uncategorized";
        return (
          <div key={key} role="group" aria-label={name} className="mb-4">
            <GroupHeading
              chapter={group.chapter}
              name={name}
              completed={group.rows.filter((r) => r.tab.completed).length}
              total={group.rows.length}
              expanded={expanded}
              onToggle={() => toggle(key)}
              onDropTab={(tabId) => moveDropped(tabId, group.chapter?.id ?? null)}
              onEdit={onChapterEdit}
              onDelete={onChapterDelete}
            />
            {expanded && (
              <div className="border-l-2 border-gray-700 ml-3 pl-2 flex flex-col gap-1">
                {group.chapter && group.rows.length === 0 && (
                  <div className="px-3 py-3 text-xs text-gray-500 italic">Empty chapter — drag exercises here to add them.</div>
                )}
                {group.rows.map((row) => renderRow(row, group.chapter?.id ?? null))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** A chapter's (or Uncategorized's) header, as the song list's: collapses, counts, takes dropped exercises. */
function GroupHeading({
  chapter,
  name,
  completed,
  total,
  expanded,
  onToggle,
  onDropTab,
  onEdit,
  onDelete,
}: {
  chapter: Chapter | null;
  name: string;
  completed: number;
  total: number;
  expanded: boolean;
  onToggle(): void;
  onDropTab(tabId: string): void;
  onEdit?(chapter: Chapter): void;
  onDelete?(chapter: Chapter): Promise<void>;
}) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const allCompleted = total > 0 && completed === total;

  const handleDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes(TAB_DRAG_TYPE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (!isDragOver) setIsDragOver(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragOver(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    setIsDragOver(false);
    const tabId = e.dataTransfer.getData(TAB_DRAG_TYPE);
    if (!tabId) return;
    e.preventDefault();
    onDropTab(tabId);
  };

  // As the song list's chapter header: asked first, then failure is told.
  const handleDelete = async (target: Chapter) => {
    if (!onDelete) return;
    const confirmed = confirm(
      `Delete chapter "${target.name}"? Its exercises (and any recordings in it) become uncategorized; nothing else is deleted.`
    );
    if (!confirmed) return;
    setIsDeleting(true);
    try {
      await onDelete(target);
    } catch (error) {
      console.error("Failed to delete chapter:", error);
      alert("Failed to delete chapter");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex items-center gap-2 px-3 py-2 rounded-t group transition-colors ${
        isDragOver
          ? "bg-purple-700 ring-2 ring-purple-400"
          : allCompleted
            ? "bg-green-900/40 hover:bg-green-900/50"
            : chapter
              ? "bg-gray-800 hover:bg-gray-750"
              : "hover:bg-gray-800"
      }`}
    >
      <button onClick={onToggle} aria-expanded={expanded} className="flex items-center gap-2 flex-1 text-left">
        <svg
          className={`w-4 h-4 text-gray-400 transition-transform ${expanded ? "rotate-90" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
        <span className={chapter ? `font-semibold ${allCompleted ? "text-green-300" : "text-white"}` : "text-sm font-semibold text-gray-400"}>
          {name}
        </span>
        <span className="text-sm text-gray-500">({completed}/{total})</span>
        {allCompleted && (
          <svg className="w-4 h-4 text-green-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
          </svg>
        )}
      </button>

      {chapter && (onEdit || onDelete) && (
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {onEdit && (
            <button
              onClick={() => onEdit(chapter)}
              className="p-1 text-gray-400 hover:text-white hover:bg-gray-700 rounded transition-colors"
              title="Edit chapter name"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </button>
          )}
          {onDelete && (
            <button
              onClick={() => handleDelete(chapter)}
              disabled={isDeleting}
              className="p-1 text-gray-400 hover:text-red-400 hover:bg-gray-700 rounded transition-colors disabled:opacity-50"
              title="Delete chapter"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** One exercise: open, hear, progress, page, chapter, edit. */
function ExerciseRow({
  row,
  chapterId,
  chapters,
  active,
  playedToday,
  currentPdfPage,
  onOpen,
  onListen,
  onInProgress,
  onComplete,
  onAssignPage,
  onEdit,
  onMoveToChapter,
}: {
  row: TabBookRow;
  /** The chapter it is listed under (null: uncategorized). */
  chapterId: string | null;
  chapters: Chapter[];
  active: boolean;
  playedToday: boolean;
  currentPdfPage: number;
  onOpen(row: TabBookRow): void;
  onListen(row: TabBookRow): void;
  onInProgress(row: TabBookRow, value: boolean): void;
  onComplete(row: TabBookRow, value: boolean): void;
  onAssignPage(row: TabBookRow, page: number): void;
  onEdit(row: TabBookRow): void;
  onMoveToChapter(row: TabBookRow, chapterId: string | null): void;
}) {
  const { tab } = row;
  const completed = tab.completed ?? false;
  const inProgress = tab.inProgress ?? false;
  const movable = chapters.length > 0;
  return (
    <div
      draggable={movable}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData(TAB_DRAG_TYPE, tab.id);
      }}
      onClick={() => onOpen(row)}
      onKeyDown={(e) => e.key === "Enter" && onOpen(row)}
      role="button"
      tabIndex={0}
      aria-current={active ? "true" : undefined}
      className={`flex items-center gap-3 px-3 py-2 rounded transition-colors group cursor-pointer ${
        active ? "bg-green-900/50 text-green-400" : "hover:bg-gray-800 text-gray-300"
      }`}
    >
      {/* Note, or play on hover / when open */}
      <span className="w-6 text-center flex-shrink-0">
        {active ? (
          <svg className="w-4 h-4 mx-auto" fill="currentColor" viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z" />
          </svg>
        ) : (
          <>
            <svg className="w-4 h-4 mx-auto text-gray-500 group-hover:hidden" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
            </svg>
            <svg className="w-4 h-4 mx-auto hidden group-hover:block text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          </>
        )}
      </span>

      <span className={`flex-1 truncate ${playedToday ? "text-gray-500 line-through" : ""}`}>{tab.name}</span>

      {row.marker && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onListen(row);
          }}
          className="p-1 text-green-400 hover:text-green-300 transition-colors shrink-0"
          title="Hear this exercise on the recording"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072M18.364 5.636a9 9 0 010 12.728M11 5L6 9H2v6h4l5 4V5z" />
          </svg>
        </button>
      )}

      {/* Status cluster: in-progress, complete */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onInProgress(row, !inProgress);
          }}
          className={`w-5 h-5 rounded-full border-2 transition-colors ${
            inProgress ? "bg-amber-500 border-amber-500" : "border-gray-500 hover:border-amber-400"
          }`}
          title={inProgress ? "Mark as not in progress" : "Mark as in progress"}
        >
          <svg
            className={`w-full h-full transition-opacity ${inProgress ? "text-white opacity-100" : "text-amber-500 opacity-20"}`}
            fill="currentColor"
            viewBox="0 0 24 24"
          >
            <path d="M8 5v14l11-7z" />
          </svg>
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onComplete(row, !completed);
          }}
          className={`w-5 h-5 rounded-full border-2 transition-colors ${
            completed ? "bg-green-500 border-green-500" : "border-gray-500 hover:border-green-400"
          }`}
          title={completed ? "Mark as not completed" : "Mark as completed"}
        >
          <svg
            className={`w-full h-full transition-opacity ${completed ? "text-white opacity-100" : "text-green-500 opacity-20"}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
          </svg>
        </button>
      </div>

      {/* Page, or assign the one the book is open at */}
      {row.page !== null ? (
        <span className="text-xs text-gray-500 w-8 text-right flex-shrink-0">p.{row.page}</span>
      ) : (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onAssignPage(row, currentPdfPage);
          }}
          className="p-0.5 text-gray-500 hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity w-8 flex justify-end flex-shrink-0"
          title={`Assign current PDF page (${currentPdfPage})`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </button>
      )}

      {/* Chapter: as the song rows' "Move to chapter" */}
      {movable && (
        <select
          value=""
          onChange={(e) => {
            const value = e.target.value;
            if (value) onMoveToChapter(row, value === NO_CHAPTER ? null : value);
          }}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="px-2 py-1 bg-gray-700 border border-gray-600 rounded text-xs text-white focus:outline-none focus:border-purple-500 xl:opacity-0 xl:group-hover:opacity-100 transition-opacity flex-shrink-0"
          title="Move to chapter"
        >
          <option value="">Move to…</option>
          {chapters.map((chapter) => (
            <option key={chapter.id} value={chapter.id} disabled={chapter.id === chapterId}>
              {chapter.name}
            </option>
          ))}
          <option value={NO_CHAPTER} disabled={chapterId === null}>
            No chapter
          </option>
        </select>
      )}

      <button
        onClick={(e) => {
          e.stopPropagation();
          onEdit(row);
        }}
        className="p-1 text-gray-500 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
        title="Edit exercise"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
        </svg>
      </button>
    </div>
  );
}
