// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { Chapter, Marker, Track, TrackTab } from "@/types";
import type { TabBookGroup, TabBookRow } from "@/lib/tabBook";
import TabBookList from "./TabBookList";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const TAB_DRAG_TYPE = "application/x-tab-book-tab";

const track = { id: "left-hand", title: "The Left Hand", pdfPage: 10, tabs: [], markers: [] } as unknown as Track;

const tab = (id: string, over: Partial<TrackTab> = {}): TrackTab => ({
  id, name: id, alphatex: null, tempo: 120, playbackSpeed: null, sortOrder: 0, trackId: track.id, bookVideoId: null,
  pdfPage: null, completed: false, inProgress: false, completedAt: null, lastPlayedAt: null, ...over,
});

const marker = (name: string, timestamp: number): Marker => ({ id: `m-${name}`, name, timestamp, trackId: track.id });

const row = (id: string, over: Partial<TabBookRow> = {}, tabOver: Partial<TrackTab> = {}): TabBookRow => ({
  tab: tab(id, tabOver), track, page: null, marker: null, ...over,
});

const chapter = (id: string, name: string, sortOrder: number): Chapter => ({
  id, name, bookId: "book", sortOrder, tracks: [], videos: [], createdAt: "", updatedAt: "",
});

/** A book without chapters: one uncategorized group. */
const flat = (rows: TabBookRow[]): TabBookGroup[] => [{ chapter: null, rows }];

function renderList(groups: TabBookGroup[], over: Record<string, unknown> = {}) {
  const props = {
    bookId: "book",
    groups,
    activeTabId: null,
    currentPdfPage: 14,
    isPlayedToday: () => false,
    onOpen: vi.fn(),
    onListen: vi.fn(),
    onInProgress: vi.fn(),
    onComplete: vi.fn(),
    onAssignPage: vi.fn(),
    onEdit: vi.fn(),
    onMoveToChapter: vi.fn(),
    onChapterEdit: vi.fn(),
    onChapterDelete: vi.fn(async () => {}),
    ...over,
  };
  const view = render(<TabBookList {...props} />);
  return { props, view };
}

const group = (name: string) => screen.getByRole("group", { name });
const heading = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}\\b`) });

/** A drag's dataTransfer carrying only the given types. */
const dataTransfer = (data: Record<string, string>) => ({
  types: Object.keys(data),
  getData: (type: string) => data[type] ?? "",
  setData: vi.fn(),
  dropEffect: "none",
  effectAllowed: "all",
});

describe("TabBookList", () => {
  it("lists rows with page, falls back to an assign-page button when there is none", () => {
    const withPage = row("17", { page: 12 });
    const withoutPage = row("18");
    const { props } = renderList(flat([withPage, withoutPage]));
    expect(screen.getByText("17")).toBeTruthy();
    expect(screen.getByText("18")).toBeTruthy();
    expect(screen.getByText("p.12")).toBeTruthy();
    const assign = screen.getAllByTitle("Assign current PDF page (14)");
    expect(assign).toHaveLength(1);
    fireEvent.click(assign[0]);
    expect(props.onAssignPage).toHaveBeenCalledWith(withoutPage, 14);
    expect(props.onOpen).not.toHaveBeenCalled();
  });

  it("clicking a row opens it", () => {
    const first = row("1");
    const { props } = renderList(flat([first, row("2")]));
    fireEvent.click(screen.getByText("1"));
    expect(props.onOpen).toHaveBeenCalledWith(first);
    expect(props.onOpen).toHaveBeenCalledOnce();
  });

  it("the listen button shows only when the exercise has a marker, and calls onListen", () => {
    const heard = row("25", { marker: marker("Ex 25", 312.5) });
    const { props } = renderList(flat([heard, row("26")]));
    const listen = screen.getAllByTitle("Hear this exercise on the recording");
    expect(listen).toHaveLength(1);
    fireEvent.click(listen[0]);
    expect(props.onListen).toHaveBeenCalledWith(heard);
    expect(props.onOpen).not.toHaveBeenCalled();
  });

  it("the complete toggle calls onComplete with the new value", () => {
    const open = row("3");
    const done = row("4", {}, { completed: true });
    const { props } = renderList(flat([open, done]));
    fireEvent.click(screen.getByTitle("Mark as completed"));
    expect(props.onComplete).toHaveBeenCalledWith(open, true);
    fireEvent.click(screen.getByTitle("Mark as not completed"));
    expect(props.onComplete).toHaveBeenCalledWith(done, false);
    expect(props.onOpen).not.toHaveBeenCalled();
  });

  it("the in-progress toggle calls onInProgress with the new value", () => {
    const idle = row("5");
    const { props } = renderList(flat([idle]));
    fireEvent.click(screen.getByTitle("Mark as in progress"));
    expect(props.onInProgress).toHaveBeenCalledWith(idle, true);
    expect(props.onOpen).not.toHaveBeenCalled();
  });

  it("the edit button calls onEdit", () => {
    const only = row("6");
    const { props } = renderList(flat([only]));
    fireEvent.click(screen.getByTitle("Edit exercise"));
    expect(props.onEdit).toHaveBeenCalledWith(only);
    expect(props.onOpen).not.toHaveBeenCalled();
  });

  it("a row played today is struck through", () => {
    const today = "2026-12-26T09:00:00.000Z";
    renderList(flat([row("7", {}, { lastPlayedAt: today }), row("8", {}, { lastPlayedAt: "2026-12-20T09:00:00.000Z" })]), {
      isPlayedToday: (d: string | null) => d === today,
    });
    expect(screen.getByText("7").className).toContain("line-through");
    expect(screen.getByText("8").className).not.toContain("line-through");
  });

  it("highlights the active row", () => {
    renderList(flat([row("9"), row("10")]), { activeTabId: "10" });
    expect(screen.getByText("10").closest("[aria-current]")).toBeTruthy();
    expect(screen.getByText("9").closest("[aria-current]")).toBeNull();
  });

  it("a book without chapters lists its rows without headings or Move to…", () => {
    renderList(flat([row("11")]));
    expect(screen.getByText("11")).toBeTruthy();
    expect(screen.queryByText("Uncategorized")).toBeNull();
    expect(screen.queryByTitle("Move to chapter")).toBeNull();
  });

  describe("chapters", () => {
    const warmUps = chapter("A", "Warm-ups", 0);
    const bursts = chapter("B", "Bursts", 1);

    it("rows are grouped under chapter headings in order, uncategorized last", () => {
      renderList([
        { chapter: warmUps, rows: [row("a1", {}, { completed: true }), row("a2")] },
        { chapter: bursts, rows: [row("b1")] },
        { chapter: null, rows: [row("u1")] },
      ]);
      expect(screen.getAllByRole("group").map((g) => g.getAttribute("aria-label"))).toEqual(["Warm-ups", "Bursts", "Uncategorized"]);
      // The first chapter and Uncategorized start open; each heading counts its completed rows.
      expect(within(group("Warm-ups")).getAllByText(/^a\d$/).map((el) => el.textContent)).toEqual(["a1", "a2"]);
      expect(within(group("Warm-ups")).getByText("(1/2)")).toBeTruthy();
      expect(within(group("Uncategorized")).getByText("u1")).toBeTruthy();
      expect(within(group("Bursts")).getByText("(0/1)")).toBeTruthy();
      expect(within(group("Bursts")).queryByText("b1")).toBeNull();
      fireEvent.click(heading("Bursts"));
      expect(within(group("Bursts")).getByText("b1")).toBeTruthy();
    });

    it("an empty chapter still shows its heading", () => {
      renderList([
        { chapter: warmUps, rows: [] },
        { chapter: bursts, rows: [row("b1")] },
      ]);
      expect(within(group("Warm-ups")).getByText("Warm-ups")).toBeTruthy();
      expect(within(group("Warm-ups")).getByText("(0/0)")).toBeTruthy();
      expect(within(group("Warm-ups")).getByText(/Empty chapter/)).toBeTruthy();
    });

    it("Move to… calls onMoveToChapter with the chosen chapter, and null for No chapter", () => {
      const a1 = row("a1");
      const { props } = renderList([
        { chapter: warmUps, rows: [a1] },
        { chapter: bursts, rows: [] },
      ]);
      const select = within(group("Warm-ups")).getByTitle("Move to chapter") as HTMLSelectElement;
      expect(Array.from(select.options).map((o) => o.text)).toEqual(["Move to…", "Warm-ups", "Bursts", "No chapter"]);
      fireEvent.change(select, { target: { value: "B" } });
      expect(props.onMoveToChapter).toHaveBeenLastCalledWith(a1, "B");
      const noChapter = within(select).getByText("No chapter") as HTMLOptionElement;
      fireEvent.change(select, { target: { value: noChapter.value } });
      expect(props.onMoveToChapter).toHaveBeenLastCalledWith(a1, null);
      expect(props.onMoveToChapter).toHaveBeenCalledTimes(2);
      expect(props.onOpen).not.toHaveBeenCalled();
    });

    it("dropping a tab on a chapter heading calls onMoveToChapter", () => {
      const a1 = row("a1");
      const { props } = renderList([
        { chapter: warmUps, rows: [a1] },
        { chapter: bursts, rows: [] },
        { chapter: null, rows: [row("u1")] },
      ]);
      const rowEl = screen.getByText("a1").closest("[draggable]") as HTMLElement;
      expect(rowEl.getAttribute("draggable")).toBe("true");
      const started = dataTransfer({});
      fireEvent.dragStart(rowEl, { dataTransfer: started });
      expect(started.setData).toHaveBeenCalledWith(TAB_DRAG_TYPE, "a1");

      const carrying = dataTransfer({ [TAB_DRAG_TYPE]: "a1" });
      // dragover accepts it (default prevented), then the drop moves it.
      expect(fireEvent.dragOver(heading("Bursts"), { dataTransfer: carrying })).toBe(false);
      fireEvent.drop(heading("Bursts"), { dataTransfer: carrying });
      expect(props.onMoveToChapter).toHaveBeenLastCalledWith(a1, "B");
      fireEvent.drop(heading("Uncategorized"), { dataTransfer: carrying });
      expect(props.onMoveToChapter).toHaveBeenLastCalledWith(a1, null);
    });

    it("a drop without the tab drag type is ignored", () => {
      const { props } = renderList([
        { chapter: warmUps, rows: [row("a1")] },
        { chapter: bursts, rows: [] },
      ]);
      const song = dataTransfer({ "application/x-guitar-item": JSON.stringify({ type: "track", id: "left-hand" }) });
      expect(fireEvent.dragOver(heading("Bursts"), { dataTransfer: song })).toBe(true);
      fireEvent.drop(heading("Bursts"), { dataTransfer: song });
      expect(props.onMoveToChapter).not.toHaveBeenCalled();
    });

    it("collapsing a chapter hides its rows", () => {
      renderList([
        { chapter: warmUps, rows: [row("a1")] },
        { chapter: bursts, rows: [row("b1")] },
      ]);
      expect(screen.getByText("a1")).toBeTruthy();
      fireEvent.click(heading("Warm-ups"));
      expect(screen.queryByText("a1")).toBeNull();
      expect(heading("Warm-ups").getAttribute("aria-expanded")).toBe("false");
      fireEvent.click(heading("Warm-ups"));
      expect(screen.getByText("a1")).toBeTruthy();
    });

    it("remembers which chapters are open, per book", () => {
      const groups: TabBookGroup[] = [
        { chapter: warmUps, rows: [row("a1")] },
        { chapter: bursts, rows: [row("b1")] },
      ];
      const { view } = renderList(groups);
      fireEvent.click(heading("Bursts"));
      expect(screen.queryByText("a1")).toBeNull();
      view.unmount();

      renderList(groups);
      expect(screen.getByText("b1")).toBeTruthy();
      expect(screen.queryByText("a1")).toBeNull();
      cleanup();

      renderList(groups, { bookId: "another-book" });
      expect(screen.getByText("a1")).toBeTruthy();
    });

    it("a chapter's edit button opens its edit dialog", () => {
      const { props } = renderList([{ chapter: warmUps, rows: [row("a1")] }]);
      fireEvent.click(within(group("Warm-ups")).getByTitle("Edit chapter name"));
      expect(props.onChapterEdit).toHaveBeenCalledWith(warmUps);
    });

    it("a chapter's delete button asks first, saying its exercises become uncategorized, then deletes it", () => {
      const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
      try {
        const { props } = renderList([{ chapter: warmUps, rows: [row("a1")] }]);
        const del = within(group("Warm-ups")).getByTitle("Delete chapter");
        fireEvent.click(del);
        expect(confirm).toHaveBeenCalledOnce();
        expect(confirm.mock.calls[0][0]).toMatch(/Warm-ups/);
        expect(confirm.mock.calls[0][0]).toMatch(/exercises/);
        expect(confirm.mock.calls[0][0]).toMatch(/uncategorized/i);
        expect(props.onChapterDelete).not.toHaveBeenCalled();
        fireEvent.click(del);
        expect(props.onChapterDelete).toHaveBeenCalledWith(warmUps);
        expect(props.onChapterDelete).toHaveBeenCalledOnce();
      } finally {
        confirm.mockRestore();
      }
    });

    it("a book with chapters but no tabs still shows the chapter headings", () => {
      renderList([
        { chapter: warmUps, rows: [] },
        { chapter: bursts, rows: [] },
      ]);
      expect(screen.getAllByRole("group").map((g) => g.getAttribute("aria-label"))).toEqual(["Warm-ups", "Bursts"]);
      expect(within(group("Bursts")).getByTitle("Edit chapter name")).toBeTruthy();
      expect(within(group("Bursts")).getByTitle("Delete chapter")).toBeTruthy();
    });
  });
});
