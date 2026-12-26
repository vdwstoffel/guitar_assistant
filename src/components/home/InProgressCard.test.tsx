// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { HomeSection } from "@/lib/homeSections";
import type { PracticeBookCard, PracticeEntry } from "@/lib/practiceBooks";
import InProgressCard from "./InProgressCard";

afterEach(cleanup);

const babylon: PracticeEntry = {
  kind: "track", id: "babylon", title: "Babylon", pdfPage: 64, lastPracticed: null,
  tabs: [
    { id: "intro", name: "Intro riff", speed: 100, kind: "alphatex" },
    { id: "verse", name: "Verse", speed: 80, kind: "alphatex" },
    { id: "gp", name: "Full song", speed: 100, kind: "gp" },
  ],
};
const demons: PracticeEntry = {
  kind: "track", id: "demons", title: "Demon's Waltz", pdfPage: 61, lastPracticed: null,
  tabs: [{ id: "d1", name: "Main riff", speed: 100, kind: "alphatex" }],
};
const card = (over: Partial<PracticeBookCard> = {}): PracticeBookCard => ({
  id: "book1", name: "Metal Rhythm Guitar Vol. 2", authorId: "a1", authorName: "Rob Thorpe",
  coverTrackPath: null, customCoverPath: null, completedCount: 45, totalCount: 46,
  now: babylon, revise: demons, startTarget: null, complete: false, ...over,
});
const sections = (...books: PracticeBookCard[]): HomeSection[] => books.map((book) => ({ kind: "book", book }));

function renderCard(secs: HomeSection[], over: Record<string, unknown> = {}) {
  const props = {
    sections: secs,
    openBookId: null as string | null,
    isSelected: () => false,
    isDoneToday: () => false,
    onSelect: vi.fn(),
    onDone: vi.fn(() => Promise.resolve()),
    onStart: vi.fn(() => Promise.resolve()),
    onGoToTab: vi.fn(),
    onOpenBook: vi.fn(),
    onGoToOther: vi.fn(),
    ...over,
  };
  render(<InProgressCard {...props} />);
  return props;
}

describe("InProgressCard — a collapsed book", () => {
  it("shows a collapsed book as one line: name, Now and ✓", () => {
    renderCard(sections(card()));
    expect(screen.getByText("Metal Rhythm Guitar Vol. 2")).toBeTruthy();
    expect(screen.getByText("Babylon")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mark Babylon done" })).toBeTruthy();
    expect(screen.queryByText(/Demon's Waltz/)).toBeNull();
    expect(screen.queryByText("Verse")).toBeNull();
  });

  it("loads the Now track when a collapsed line is clicked", () => {
    const props = renderCard(sections(card()));
    fireEvent.click(screen.getByText("Babylon"));
    expect(props.onSelect).toHaveBeenCalledWith("book1", { kind: "track", id: "babylon" });
  });

  it("completes a collapsed book's Now without loading it, holding the button while it saves", async () => {
    let finish!: () => void;
    const onDone = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const props = renderCard(sections(card()), { onDone });
    const done = screen.getByRole("button", { name: "Mark Babylon done" });
    fireEvent.click(done);
    expect(onDone).toHaveBeenCalledWith("book1", { kind: "track", id: "babylon" });
    expect(props.onSelect).not.toHaveBeenCalled();
    expect((done as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(done);
    expect(onDone).toHaveBeenCalledOnce();
    await act(async () => finish());
    expect((done as HTMLButtonElement).disabled).toBe(false);
  });

  it("says so when Done did not save, and lets you try again", async () => {
    const onDone = vi.fn(() => Promise.reject(new Error("HTTP 500")));
    renderCard(sections(card()), { onDone });
    const done = screen.getByRole("button", { name: "Mark Babylon done" });
    await act(async () => fireEvent.click(done));
    expect(screen.getByRole("alert").textContent).toBe("Didn't save — try again");
    expect((done as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("InProgressCard — the open book", () => {
  it("opens the loaded book: Revise above Now, tabs as chips", () => {
    renderCard(sections(card()), { openBookId: "book1" });
    const revise = screen.getByText("↺ Demon's Waltz");
    const now = screen.getByText("Babylon");
    expect(revise.compareDocumentPosition(now) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("button", { name: /Intro riff/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Verse/ })).toBeTruthy();
  });

  it("shows a chip's speed only when slowed down, and marks Guitar Pro files", () => {
    renderCard(sections(card()), { openBookId: "book1" });
    expect(screen.getByRole("button", { name: /Verse/ }).textContent).toContain("80");
    expect(screen.getByRole("button", { name: /Intro riff/ }).textContent).not.toMatch(/\d/);
    expect(screen.getByRole("button", { name: /Full song/ }).textContent).toContain("GP");
  });

  it("opens a tab from its chip", () => {
    const props = renderCard(sections(card()), { openBookId: "book1" });
    fireEvent.click(screen.getByRole("button", { name: /Verse/ }));
    expect(props.onGoToTab).toHaveBeenCalledWith(
      expect.objectContaining({ id: "verse", songTitle: "Babylon", trackId: "babylon", bookVideoId: null, bookId: "book1", authorId: "a1" }),
    );
  });

  it("loads Revise from the open book", () => {
    const props = renderCard(sections(card()), { openBookId: "book1" });
    fireEvent.click(screen.getByText("↺ Demon's Waltz"));
    expect(props.onSelect).toHaveBeenCalledWith("book1", { kind: "track", id: "demons" });
  });

  it("marks the selected row", () => {
    renderCard(sections(card()), { openBookId: "book1", isSelected: (ref: { id: string }) => ref.id === "babylon" });
    expect(screen.getByText("Babylon").closest("[aria-current]")?.getAttribute("aria-current")).toBe("true");
    expect(screen.getByText("↺ Demon's Waltz").closest("[aria-current]")).toBeNull();
  });

  it("opens only the loaded book", () => {
    const a = card({ id: "A", name: "Book A", revise: { ...demons, id: "ra", title: "Revise A" }, now: { ...babylon, id: "na", title: "Now A" } });
    const b = card({ id: "B", name: "Book B", revise: { ...demons, id: "rb", title: "Revise B" }, now: { ...babylon, id: "nb", title: "Now B" } });
    renderCard(sections(a, b), { openBookId: "B" });
    expect(screen.queryByText("↺ Revise A")).toBeNull();
    expect(screen.getByText("↺ Revise B")).toBeTruthy();
  });

  it("opens the book in Lessons from ↗", () => {
    const props = renderCard(sections(card()), { openBookId: "book1" });
    fireEvent.click(screen.getByRole("button", { name: "Open Metal Rhythm Guitar Vol. 2 in Lessons" }));
    expect(props.onOpenBook).toHaveBeenCalledWith(expect.objectContaining({ id: "book1" }));
    expect(props.onSelect).not.toHaveBeenCalled();
  });
});

describe("InProgressCard — books with no Now", () => {
  const start = { now: null, startTarget: { kind: "track" as const, id: "2i", title: "Example 2i" } };

  it("offers Start on the line, and the line loads Revise", () => {
    const props = renderCard(sections(card(start)));
    expect(screen.getByText("No track in progress")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start: Example 2i" }));
    expect(props.onStart).toHaveBeenCalledWith("book1", { kind: "track", id: "2i" });
    expect(props.onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("No track in progress"));
    expect(props.onSelect).toHaveBeenCalledWith("book1", { kind: "track", id: "demons" });
  });

  it("a Start-state book with nothing finished has no line target", () => {
    const props = renderCard(sections(card({ ...start, revise: null })));
    fireEvent.click(screen.getByText("No track in progress"));
    expect(props.onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Start: Example 2i" }));
    expect(props.onStart).toHaveBeenCalledOnce();
  });

  it("a finished book says so, and its line loads Revise", () => {
    const props = renderCard(sections(card({ now: null, complete: true })));
    fireEvent.click(screen.getByText("Book complete 🎉"));
    expect(props.onSelect).toHaveBeenCalledWith("book1", { kind: "track", id: "demons" });
  });

  it("says so when a book has no tracks", () => {
    renderCard(sections(card({ now: null, revise: null, totalCount: 0, completedCount: 0 })));
    expect(screen.getByText("No tracks in this book yet")).toBeTruthy();
  });
});

describe("InProgressCard — Other", () => {
  it("lists jam tracks under Other, which navigate away as before", () => {
    const jam = {
      trackId: null, jamTrackId: "j1", bookVideoId: null, videoId: null, title: "Black Sabbath jam",
      bookName: null, authorId: null, bookId: null, lastPracticed: null, isRevisit: false, tabs: [],
    };
    const props = renderCard([...sections(card()), { kind: "other", items: [jam] }]);
    expect(screen.getByText("Other")).toBeTruthy();
    fireEvent.click(screen.getByText("Black Sabbath jam"));
    expect(props.onGoToOther).toHaveBeenCalledWith(jam);
  });
});
