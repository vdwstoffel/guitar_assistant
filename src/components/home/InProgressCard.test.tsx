// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { HomeSection, TodayRow, TodayStep } from "@/lib/homeSections";
import type { PracticeBookCard, PracticeEntry } from "@/lib/practiceBooks";
import InProgressCard from "./InProgressCard";

afterEach(cleanup);

const babylon: PracticeEntry = {
  kind: "track", id: "babylon", title: "Babylon", pdfPage: 64, speed: 100, lastPracticed: null, trackId: null,
  tabs: [
    { id: "intro", name: "Intro riff", speed: 100, kind: "alphatex", lastPlayed: null },
    { id: "verse", name: "Verse", speed: 80, kind: "alphatex", lastPlayed: null },
    { id: "gp", name: "Full song", speed: 100, kind: "gp", lastPlayed: null },
  ],
};
const demons: PracticeEntry = {
  kind: "track", id: "demons", title: "Demon's Waltz", pdfPage: 61, speed: 100, lastPracticed: null, trackId: null,
  tabs: [{ id: "d1", name: "Main riff", speed: 100, kind: "alphatex", lastPlayed: null }],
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

describe("InProgressCard — every book open", () => {
  it("shows every book open: Revise above Now, tags readable", () => {
    const a = card({ id: "A", name: "Book A", revise: { ...demons, id: "ra", title: "Revise A" }, now: { ...babylon, id: "na", title: "Now A" } });
    const b = card({ id: "B", name: "Book B", revise: { ...demons, id: "rb", title: "Revise B" }, now: { ...babylon, id: "nb", title: "Now B" } });
    renderCard(sections(a, b));
    for (const title of ["Revise A", "Now A", "Revise B", "Now B"]) expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getAllByText("Revise")).toHaveLength(2);
    expect(screen.getAllByText("Now")).toHaveLength(2);
    const revise = screen.getByText("Revise A");
    expect(revise.compareDocumentPosition(screen.getByText("Now A")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("the complete button says what it does", () => {
    renderCard(sections(card()));
    expect(screen.getByRole("button", { name: "Mark Babylon complete" }).textContent).toBe("Mark complete");
  });

  it("greys out and strikes through rows played today", () => {
    const today = "2026-12-27T10:00:00.000Z";
    renderCard(sections(card({ now: { ...babylon, lastPracticed: today }, revise: { ...demons, lastPracticed: today } })), {
      isDoneToday: (d: string | null) => d === today,
    });
    expect(screen.getByText("Babylon").className).toContain("line-through");
    expect(screen.getByText("Demon's Waltz").className).toContain("line-through");
    expect(screen.queryByText("Played today")).toBeNull();
  });

  it("leaves rows not played today as they are", () => {
    renderCard(sections(card()));
    expect(screen.getByText("Babylon").className).not.toContain("line-through");
    expect(screen.getByText("Demon's Waltz").className).not.toContain("line-through");
  });

  it("strikes through only the row that was played today: Now but not Revise", () => {
    renderCard(sections(card({ now: { ...babylon, lastPracticed: "today" }, revise: { ...demons, lastPracticed: "earlier" } })), {
      isDoneToday: (d: string | null) => d === "today",
    });
    expect(screen.getByText("Babylon").className).toContain("line-through");
    expect(screen.getByText("Demon's Waltz").className).not.toContain("line-through");
  });

  it("strikes through only the row that was played today: Revise but not Now", () => {
    renderCard(sections(card({ now: { ...babylon, lastPracticed: "earlier" }, revise: { ...demons, lastPracticed: "today" } })), {
      isDoneToday: (d: string | null) => d === "today",
    });
    expect(screen.getByText("Demon's Waltz").className).toContain("line-through");
    expect(screen.getByText("Babylon").className).not.toContain("line-through");
  });

  it("keeps Mark complete and the tab chips usable on a row played today", () => {
    renderCard(sections(card({ now: { ...babylon, lastPracticed: "x" } })), { isDoneToday: () => true });
    const button = screen.getByRole("button", { name: "Mark Babylon complete" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(button.closest("[class*='opacity-']:not(button)")).toBeNull();
    expect(screen.getByRole("button", { name: /Verse/ }).closest("[class*='opacity-']")).toBeNull();
  });

  it("loads Now or Revise when its row is clicked", () => {
    const props = renderCard(sections(card()));
    fireEvent.click(screen.getByText("Babylon"));
    expect(props.onSelect).toHaveBeenCalledWith("book1", { kind: "track", id: "babylon" });
    fireEvent.click(screen.getByText("Demon's Waltz"));
    expect(props.onSelect).toHaveBeenCalledWith("book1", { kind: "track", id: "demons" });
  });

  it("completes Now without loading it, holding the button while it saves", async () => {
    let finish!: () => void;
    const onDone = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const props = renderCard(sections(card()), { onDone });
    const done = screen.getByRole("button", { name: "Mark Babylon complete" });
    fireEvent.click(done);
    expect(onDone).toHaveBeenCalledWith("book1", { kind: "track", id: "babylon" });
    expect(props.onSelect).not.toHaveBeenCalled();
    expect((done as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(done);
    expect(onDone).toHaveBeenCalledOnce();
    await act(async () => finish());
    expect((done as HTMLButtonElement).disabled).toBe(false);
  });

  it("says so when Mark complete did not save, and lets you try again", async () => {
    const onDone = vi.fn(() => Promise.reject(new Error("HTTP 500")));
    renderCard(sections(card()), { onDone });
    const done = screen.getByRole("button", { name: "Mark Babylon complete" });
    await act(async () => fireEvent.click(done));
    expect(screen.getByRole("alert").textContent).toBe("Didn't save — try again");
    expect((done as HTMLButtonElement).disabled).toBe(false);
  });

  it("holds Mark complete back while Now plays below 100%, saying why", () => {
    const props = renderCard(sections(card({ now: { ...babylon, speed: 88 } })));
    const done = screen.getByRole("button", { name: "Mark Babylon complete" }) as HTMLButtonElement;
    expect(done.disabled).toBe(true);
    fireEvent.click(done);
    expect(props.onDone).not.toHaveBeenCalled();
    expect(done.closest("[title]")?.getAttribute("title")).toBe("Get it to 100% first — it plays at 88%");
  });

  it("lets Mark complete through at 100% or faster", () => {
    renderCard(sections(card({ now: { ...babylon, speed: 110 } })));
    expect((screen.getByRole("button", { name: "Mark Babylon complete" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("follows the player's speed: back to 100% frees Mark complete, slowed down holds it", () => {
    renderCard(sections(card({ now: { ...babylon, speed: 88 } })), {
      liveSpeed: (ref: { id: string }) => (ref.id === "babylon" ? 100 : null),
    });
    expect((screen.getByRole("button", { name: "Mark Babylon complete" }) as HTMLButtonElement).disabled).toBe(false);
    cleanup();
    renderCard(sections(card()), { liveSpeed: (ref: { id: string }) => (ref.id === "babylon" ? 75 : null) });
    expect((screen.getByRole("button", { name: "Mark Babylon complete" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows the recording's speed beside the title when it isn't 100%", () => {
    renderCard(sections(card({ now: { ...babylon, speed: 70 }, revise: { ...demons, speed: 85 } })));
    expect(screen.getByText("Babylon").closest("[data-row]")?.textContent).toContain("70%");
    expect(screen.getByText("Demon's Waltz").closest("[data-row]")?.textContent).toContain("85%");
  });

  it("shows a tab-book row's chapter before its name", () => {
    const four: PracticeEntry = { kind: "tab", id: "t4", title: "4", chapter: "The Left Hand", pdfPage: 11, speed: 100, tabs: [], lastPracticed: null, trackId: "rec" };
    renderCard(sections(card({ now: four, revise: null })));
    const chapter = screen.getByText("The Left Hand ·", { exact: false });
    expect(chapter.closest("button")?.textContent).toContain("The Left Hand · 4");
  });

  it("shows no speed for a recording at 100%", () => {
    renderCard(sections(card()));
    expect(screen.getByText("Babylon").closest("[data-row]")?.textContent).not.toContain("%");
    expect(screen.getByText("Demon's Waltz").closest("[data-row]")?.textContent).not.toContain("%");
  });

  it("follows the player's speed for the exercise loaded now", () => {
    renderCard(sections(card({ now: { ...babylon, speed: 100 } })), {
      liveSpeed: (ref: { id: string }) => (ref.id === "babylon" ? 80 : null),
    });
    expect(screen.getByText("Babylon").closest("[data-row]")?.textContent).toContain("80%");
    expect(screen.getByText("Demon's Waltz").closest("[data-row]")?.textContent).not.toContain("%");
  });

  it("shows Now's tabs as chips: a speed only when slowed down, Guitar Pro files marked", () => {
    renderCard(sections(card()));
    expect(screen.getByRole("button", { name: /Verse/ }).textContent).toContain("80");
    expect(screen.getByRole("button", { name: /Intro riff/ }).textContent).not.toMatch(/\d/);
    expect(screen.getByRole("button", { name: /Full song/ }).textContent).toContain("GP");
  });

  it("shows Revise's tabs too, and opens one into the Revise exercise", () => {
    const props = renderCard(sections(card()));
    fireEvent.click(screen.getByRole("button", { name: "Main riff" }));
    expect(props.onGoToTab).toHaveBeenCalledWith(
      expect.objectContaining({ id: "d1", songTitle: "Demon's Waltz", trackId: "demons", bookId: "book1" }),
    );
  });

  it("puts the chips on the row's own line, beside the title", () => {
    renderCard(sections(card()));
    expect(screen.getByText("Babylon").closest("[data-row]")?.contains(screen.getByRole("button", { name: /Verse/ }))).toBe(true);
    expect(screen.getByText("Demon's Waltz").closest("[data-row]")?.contains(screen.getByRole("button", { name: "Main riff" }))).toBe(true);
  });

  it("shortens a chip's label, keeping the full name as its name", () => {
    const now = { ...babylon, tabs: [
      { id: "a", name: "A - Intro", speed: 100, kind: "alphatex" as const, lastPlayed: null },
      { id: "b", name: "Babylon - Solo", speed: 90, kind: "alphatex" as const, lastPlayed: null },
    ] };
    renderCard(sections(card({ now })));
    const intro = screen.getByRole("button", { name: "A - Intro" });
    expect(intro.textContent).toBe("A Intro");
    const solo = screen.getByRole("button", { name: "Babylon - Solo, 90%" });
    expect(solo.textContent).toBe("Solo90");
  });

  it("lines the chips up on the right, on Revise and Now alike", () => {
    renderCard(sections(card()));
    for (const name of [/Verse/, "Main riff"]) {
      expect(screen.getByRole("button", { name }).parentElement!.className).toContain("text-right");
    }
  });

  it("keeps a Mark complete-wide slot on Revise too, so both rows' chips end in one column", () => {
    renderCard(sections(card()));
    const slotOf = (title: string) => screen.getByText(title).closest("[data-row]")!.querySelector("[data-slot='action']");
    expect(slotOf("Demon's Waltz")).not.toBeNull();
    expect(slotOf("Babylon")?.textContent).toBe("Mark complete");
    expect(slotOf("Demon's Waltz")!.className).toBe(slotOf("Babylon")!.className);
  });

  it("loads the row from its empty space, but not from a chip", () => {
    const props = renderCard(sections(card()));
    fireEvent.click(screen.getByRole("button", { name: /Verse/ }));
    expect(props.onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Babylon").closest("[data-row]")!);
    expect(props.onSelect).toHaveBeenCalledWith("book1", { kind: "track", id: "babylon" });
  });

  it("opens a tab from its chip", () => {
    const props = renderCard(sections(card()));
    fireEvent.click(screen.getByRole("button", { name: /Verse/ }));
    expect(props.onGoToTab).toHaveBeenCalledWith(
      expect.objectContaining({ id: "verse", songTitle: "Babylon", trackId: "babylon", bookVideoId: null, bookId: "book1", authorId: "a1" }),
    );
  });

  it("a tab entry shows no chips and says the tab's speed", () => {
    const tabEntry: PracticeEntry = {
      kind: "tab", id: "verse", title: "Verse", pdfPage: 64, speed: 80, lastPracticed: null, trackId: "babylon", tabs: [],
    };
    const props = renderCard(sections(card({ now: tabEntry, revise: null })));
    expect(screen.getByTitle("The tab plays at 80%")).toBeTruthy();
    // Open in Lessons, the row itself and Mark complete: no chip buttons.
    expect(screen.getAllByRole("button")).toHaveLength(3);
    fireEvent.click(screen.getByText("Verse"));
    expect(props.onSelect).toHaveBeenCalledWith("book1", { kind: "tab", id: "verse" });
  });

  it("marks the selected row", () => {
    renderCard(sections(card()), { isSelected: (ref: { id: string }) => ref.id === "demons" });
    expect(screen.getByText("Demon's Waltz").closest("[aria-current]")?.getAttribute("aria-current")).toBe("true");
    expect(screen.getByText("Babylon").closest("[aria-current]")).toBeNull();
  });

  it("marks only the selected row, across books", () => {
    const a = card({ id: "A", name: "Book A", revise: { ...demons, id: "ra", title: "Revise A" }, now: { ...babylon, id: "na", title: "Now A" } });
    const b = card({ id: "B", name: "Book B", revise: { ...demons, id: "rb", title: "Revise B" }, now: { ...babylon, id: "nb", title: "Now B" } });
    renderCard(sections(a, b), { isSelected: (ref: { id: string }) => ref.id === "nb" });
    const marked = document.querySelectorAll('[aria-current="true"]');
    expect(marked).toHaveLength(1);
    expect(marked[0].textContent).toContain("Now B");
  });

  it("opens the book in Lessons from ↗", () => {
    const props = renderCard(sections(card()));
    fireEvent.click(screen.getByRole("button", { name: "Open Metal Rhythm Guitar Vol. 2 in Lessons" }));
    expect(props.onOpenBook).toHaveBeenCalledWith(expect.objectContaining({ id: "book1" }));
    expect(props.onSelect).not.toHaveBeenCalled();
  });
});

describe("InProgressCard — books with no Now", () => {
  const start = { now: null, startTarget: { kind: "track" as const, id: "2i", title: "Example 2i" } };

  it("offers Start in the Now row, with Revise still above it", () => {
    const props = renderCard(sections(card(start)));
    expect(screen.getByText("No track in progress")).toBeTruthy();
    expect(screen.getByText("Demon's Waltz")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start: Example 2i" }));
    expect(props.onStart).toHaveBeenCalledWith("book1", { kind: "track", id: "2i" });
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it("a finished book says so", () => {
    renderCard(sections(card({ now: null, complete: true })));
    expect(screen.getByText("Book complete 🎉")).toBeTruthy();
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

  it("puts a jam track's chips on its own line, shortened", () => {
    const jam = {
      trackId: null, jamTrackId: "j1", bookVideoId: null, videoId: null, title: "Paranoid",
      bookName: null, authorId: null, bookId: null, lastPracticed: null, isRevisit: false,
      tabs: [{ id: "g", name: "Paranoid (Gtr 1)", speed: 100, kind: "gp" as const, lastPlayed: null }],
    };
    const props = renderCard([{ kind: "other", items: [jam] }]);
    const chip = screen.getByRole("button", { name: "Paranoid (Gtr 1) (Guitar Pro)" });
    expect(chip.textContent).toBe("GP(Gtr 1)");
    expect(screen.getByText("Paranoid").closest("[data-row]")?.contains(chip)).toBe(true);
    fireEvent.click(chip);
    expect(props.onGoToOther).not.toHaveBeenCalled();
    expect(props.onGoToTab).toHaveBeenCalledWith(expect.objectContaining({ id: "g", jamTrackId: "j1" }));
  });

  it("lines a jam track's chips up in the same right-hand column", () => {
    const jam = {
      trackId: null, jamTrackId: "j1", bookVideoId: null, videoId: null, title: "Paranoid",
      bookName: null, authorId: null, bookId: null, lastPracticed: null, isRevisit: false,
      tabs: [{ id: "g", name: "Paranoid (Gtr 1)", speed: 100, kind: "gp" as const, lastPlayed: null }],
    };
    renderCard([{ kind: "other", items: [jam] }]);
    expect(screen.getByRole("button", { name: /Gtr 1/ }).parentElement!.className).toContain("text-right");
    expect(screen.getByText("Paranoid").closest("[data-row]")!.querySelector("[data-slot='action']")).not.toBeNull();
  });

  it("leaves a jam track not played today as it is", () => {
    const jam = {
      trackId: null, jamTrackId: "j1", bookVideoId: null, videoId: null, title: "Black Sabbath jam",
      bookName: null, authorId: null, bookId: null, lastPracticed: "earlier", isRevisit: false, tabs: [],
    };
    renderCard([{ kind: "other", items: [jam] }], { isDoneToday: (d: string | null) => d === "today" });
    expect(screen.getByText("Black Sabbath jam").className).not.toContain("line-through");
  });

  it("strikes through a jam track played today", () => {
    const jam = {
      trackId: null, jamTrackId: "j1", bookVideoId: null, videoId: null, title: "Black Sabbath jam",
      bookName: null, authorId: null, bookId: null, lastPracticed: "today", isRevisit: false, tabs: [],
    };
    renderCard([{ kind: "other", items: [jam] }], { isDoneToday: (d: string | null) => d === "today" });
    expect(screen.getByText("Black Sabbath jam").className).toContain("line-through");
  });
});

describe("InProgressCard — tab chips played today", () => {
  const today = (d: string | null) => d === "today";
  const nowPlayed: PracticeEntry = {
    ...babylon,
    tabs: [
      { id: "intro", name: "Intro riff", speed: 100, kind: "alphatex", lastPlayed: null },
      { id: "verse", name: "Verse", speed: 80, kind: "alphatex", lastPlayed: "today" },
      { id: "gp", name: "Full song", speed: 100, kind: "gp", lastPlayed: "yesterday" },
    ],
  };
  const revisePlayed: PracticeEntry = { ...demons, tabs: [{ id: "d1", name: "Main riff", speed: 100, kind: "alphatex", lastPlayed: "today" }] };

  it("strikes through a chip played today, on Now and on Revise", () => {
    renderCard(sections(card({ now: nowPlayed, revise: revisePlayed })), { isDoneToday: today });
    const verse = screen.getByRole("button", { name: "Verse, 80%, played today" });
    expect(within(verse).getByText("Verse").className).toContain("line-through");
    expect(within(verse).getByText("Verse").className).toContain("text-gray-500");
    const main = screen.getByRole("button", { name: "Main riff, played today" });
    expect(within(main).getByText("Main riff").className).toContain("line-through");
  });

  it("leaves chips not played today alone, yesterday's too", () => {
    renderCard(sections(card({ now: nowPlayed, revise: revisePlayed })), { isDoneToday: today });
    const intro = screen.getByRole("button", { name: "Intro riff" });
    expect(within(intro).getByText("Intro riff").className).not.toContain("line-through");
    const gp = screen.getByRole("button", { name: "Full song (Guitar Pro)" });
    expect(within(gp).getByText("Full song").className).not.toContain("line-through");
  });

  it("keeps a struck chip's slowed speed readable, not struck", () => {
    renderCard(sections(card({ now: nowPlayed, revise: revisePlayed })), { isDoneToday: today });
    const speed = within(screen.getByRole("button", { name: /^Verse, 80%/ })).getByText("80");
    expect(speed.className).not.toContain("line-through");
    expect(speed.className).toContain("text-amber-400");
  });

  it("a played chip does not strike its row", () => {
    renderCard(sections(card({ now: nowPlayed, revise: revisePlayed })), { isDoneToday: today });
    expect(screen.getByText("Babylon").className).not.toContain("line-through");
    expect(screen.getByText("Demon's Waltz").className).not.toContain("line-through");
  });

  it("strikes a jam track's Guitar Pro chip played today", () => {
    const jam = {
      trackId: null, jamTrackId: "j1", bookVideoId: null, videoId: null, title: "Paranoid",
      bookName: null, authorId: null, bookId: null, lastPracticed: null, isRevisit: false,
      tabs: [{ id: "g", name: "Paranoid (Gtr 1)", speed: 100, kind: "gp" as const, lastPlayed: "today" }],
    };
    renderCard([{ kind: "other", items: [jam] }], { isDoneToday: today });
    const chip = screen.getByRole("button", { name: "Paranoid (Gtr 1) (Guitar Pro), played today" });
    expect(within(chip).getByText("(Gtr 1)").className).toContain("line-through");
  });
});

describe("InProgressCard — what's left today", () => {
  const demonsRow: TodayRow = { kind: "book", role: "revise", bookId: "book1", bookName: "Metal Rhythm Guitar Vol. 2", authorId: "a1", entry: demons, played: false, done: false };
  const demonsStep: TodayStep = { row: demonsRow, tab: null };

  it("counts what's left and offers Next, which opens that row", () => {
    const onOpenToday = vi.fn();
    renderCard(sections(card()), { today: { left: 3, next: demonsStep }, onOpenToday });
    expect(screen.getByText("3 left today")).toBeTruthy();
    const next = screen.getByRole("button", { name: "Next: Demon's Waltz" });
    expect(next.textContent).toBe("Next: Demon's Waltz\u25B6\uFE0E");
    fireEvent.click(next);
    expect(onOpenToday).toHaveBeenCalledWith(demonsStep);
  });

  it("names a tab as Next by its row and short label, and opens that step", () => {
    const babylonRow: TodayRow = { ...demonsRow, role: "now", entry: babylon, played: true };
    const verse = babylon.tabs[1];
    const step: TodayStep = { row: babylonRow, tab: verse };
    const onOpenToday = vi.fn();
    renderCard(sections(card()), { today: { left: 1, next: step }, onOpenToday });
    fireEvent.click(screen.getByRole("button", { name: "Next: Babylon · Verse" }));
    expect(onOpenToday).toHaveBeenCalledWith(step);
  });

  it("has no Next when the only row left is the one on screen", () => {
    renderCard(sections(card()), { today: { left: 1, next: null }, onOpenToday: vi.fn() });
    expect(screen.getByText("1 left today")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Next:/ })).toBeNull();
  });

  it("says when everything is played", () => {
    renderCard(sections(card()), { today: { left: 0, next: null }, onOpenToday: vi.fn() });
    expect(screen.getByText("All played today")).toBeTruthy();
  });

  it("says nothing when there is nothing to practise today", () => {
    renderCard(sections(card()), { today: null });
    expect(screen.queryByText(/left today|All played today/)).toBeNull();
  });
});

describe("InProgressCard — books with rows left today", () => {
  const played = (e: PracticeEntry): PracticeEntry => ({ ...e, lastPracticed: "today", tabs: e.tabs.map((t) => ({ ...t, lastPlayed: "today" })) });
  const isDoneToday = (d: string | null) => d === "today";

  it("keeps a book marked while a tab on its played rows is left", () => {
    const tabLeft = card({ id: "T", name: "Tab left book", revise: played(demons), now: { ...played(babylon), tabs: babylon.tabs } });
    renderCard(sections(tabLeft), { isDoneToday });
    expect(screen.getByRole("region", { name: "Tab left book" }).dataset.today).toBe("left");
  });

  it("marks a book with a row still to play today, so it stands out from the played ones", () => {
    const left = card({ id: "L", name: "Left book", revise: played(demons) });
    const done = card({ id: "D", name: "Done book", revise: played(demons), now: played(babylon) });
    renderCard(sections(left, done), { isDoneToday });
    expect(screen.getByRole("region", { name: "Left book" }).dataset.today).toBe("left");
    expect(screen.getByRole("region", { name: "Done book" }).dataset.today).toBeUndefined();
  });

  it("doesn't mark a book with nothing in progress", () => {
    renderCard(sections(card({ name: "Start book", now: null, startTarget: { kind: "track", id: "s", title: "S" } })), { isDoneToday });
    expect(screen.getByRole("region", { name: "Start book" }).dataset.today).toBeUndefined();
  });
});
