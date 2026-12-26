import type { CursorRef } from "@/lib/bookCursor";
import { createLatestRequest } from "@/lib/latestRequest";
import type { Book } from "@/types";
import { closedSelection, homeSelection, tabSelection, type PracticeSelection, type TabSelection } from "./practiceSelection";

export interface HomeSelectorDeps {
  fetchBook(bookId: string): Promise<Book>;
  /** Put a selection on screen; `book` is null when closing. */
  apply(selection: PracticeSelection, book: Book | null): void;
  /** Open a tab book's exercise (a tab), its book at the tab's page; no recording loads. */
  applyTab(selection: TabSelection, book: Book): void;
  /** The row's exercise is no longer in its book: refresh the list. */
  onMissing(): void;
  onError(error: unknown): void;
}

/**
 * Picking and putting away exercises on Home. Each pick fetches its book
 * fresh; only the newest action lands, so a slow answer to an earlier click
 * never replaces a later pick, and ✕ cancels a pick still loading. A tab
 * book's exercises are tabs, and go through here too, so they take part in
 * the same race.
 */
export function createHomeSelector(deps: HomeSelectorDeps) {
  const next = createLatestRequest();
  return {
    async select(bookId: string, ref: CursorRef): Promise<void> {
      const request = next();
      try {
        const book = await deps.fetchBook(bookId);
        if (!request.isLatest()) return;
        if (ref.kind === "tab") {
          const selection = tabSelection(book, ref.id);
          if (selection) deps.applyTab(selection, book);
          else deps.onMissing();
          return;
        }
        const selection = homeSelection(book, ref);
        if (selection) deps.apply(selection, book);
        else deps.onMissing();
      } catch (error) {
        if (request.isLatest()) deps.onError(error);
      }
    },
    close(): void {
      next();
      deps.apply(closedSelection(), null);
    },
  };
}
