import {
  orderBookItems,
  planAfterComplete,
  planMarkBook,
  planSwitchToTabs,
  representativeRef,
  type CursorBook,
  type CursorRef,
} from "@/lib/bookCursor";

/**
 * Applies the book cursor rules (lib/bookCursor) through a store, so the
 * orchestration is tested on the host with a fake while the routes plug in
 * Prisma (lib/bookCursorPrisma). Every write is "mark in progress" or
 * "mark completed": nothing here clears another item's in-progress flag.
 */
export interface BookCursorStore {
  /** The book an item belongs to; null when the item is gone. */
  loadBookOf(ref: CursorRef): Promise<{ bookId: string; inProgress: boolean; book: CursorBook } | null>;
  loadBook(bookId: string): Promise<{ inProgress: boolean; book: CursorBook } | null>;
  /** inProgress on, completed off; a track's source video follows it (a tab has no partner). */
  markInProgress(ref: CursorRef): Promise<void>;
  /** completed on (dated now), inProgress off; the linked track or video follows it. */
  markCompleted(ref: CursorRef): Promise<void>;
}

/** A `{ kind, id }` request body, or null when it is not one. */
export function parseCursorRef(body: unknown): CursorRef | null {
  if (!body || typeof body !== "object") return null;
  const { kind, id } = body as { kind?: unknown; id?: unknown };
  if (kind !== "track" && kind !== "video" && kind !== "tab") return null;
  if (typeof id !== "string" || id.length === 0) return null;
  return { kind, id };
}

async function markAll(store: BookCursorStore, refs: CursorRef[]): Promise<CursorRef[]> {
  for (const ref of refs) await store.markInProgress(ref);
  return refs;
}

/**
 * After `ref` was completed: in a book being worked through, mark the next
 * item when nothing else is in progress. Returns what it marked.
 */
export async function advanceAfterCompletion(store: BookCursorStore, ref: CursorRef): Promise<CursorRef[]> {
  const loaded = await store.loadBookOf(ref);
  if (!loaded || !loaded.inProgress) return [];
  const items = orderBookItems(loaded.book);
  const done = representativeRef(loaded.book, ref);
  // A recording in a tab book is not one of its items: only tabs move the cursor there.
  if (!items.some((i) => i.kind === done.kind && i.id === done.id)) return [];
  return markAll(store, planAfterComplete(items, done));
}

/** A book just started (or re-started) with nothing picked gets its first unfinished item. */
export async function ensureBookHasProgress(store: BookCursorStore, bookId: string): Promise<CursorRef[]> {
  const loaded = await store.loadBook(bookId);
  if (!loaded || !loaded.inProgress) return [];
  return markAll(store, planMarkBook(orderBookItems(loaded.book)));
}

/**
 * A book just switched to practising from tabs (practiseFromTabs already
 * true): each in-progress recording hands its place to its first unfinished
 * tab, and a started book left with nothing in progress gets its first one.
 * Returns everything it marked.
 */
export async function switchBookToTabs(store: BookCursorStore, bookId: string): Promise<CursorRef[]> {
  const loaded = await store.loadBook(bookId);
  if (!loaded) return [];
  const carried = await markAll(store, planSwitchToTabs(loaded.book));
  return [...carried, ...(await ensureBookHasProgress(store, bookId))];
}

/** Home's Mark complete. Null when the item does not exist. */
export async function completeAndAdvance(store: BookCursorStore, ref: CursorRef): Promise<CursorRef[] | null> {
  if (!(await store.loadBookOf(ref))) return null;
  await store.markCompleted(ref);
  return advanceAfterCompletion(store, ref);
}

/** Home's Start button. False when the item does not exist. */
export async function startItem(store: BookCursorStore, ref: CursorRef): Promise<boolean> {
  const loaded = await store.loadBookOf(ref);
  if (!loaded) return false;
  await store.markInProgress(representativeRef(loaded.book, ref));
  return true;
}
