// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { PRACTICE_PLAYED_EVENT } from "@/lib/metrics/playedEvent";
import HomeView from "./HomeView";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const props = {
  refreshToken: 0, isSelected: () => false, onSelect: vi.fn(), onDone: vi.fn(), onStart: vi.fn(), onGoToTab: vi.fn(), onOpenBook: vi.fn(), onGoToOther: vi.fn(),
};
const json = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response;

describe("HomeView", () => {
  it("says it could not load the books, rather than that there are none", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("practice-books") ? json({ error: "x" }, false) : json([]))));
    render(<HomeView {...props} />);
    expect(await screen.findByText("Couldn't load your books — try reloading the page.")).toBeTruthy();
    expect(screen.queryByText(/Mark a book In Progress/)).toBeNull();
  });

  it("refetches when a play is recorded, so a row just played greys out", async () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => json([]));
    vi.stubGlobal("fetch", fetchMock);
    render(<HomeView {...props} />);
    await screen.findByText("Mark a book In Progress in Lessons and it shows up here.");
    const before = fetchMock.mock.calls.filter(([url]) => String(url).includes("practice-books")).length;
    await act(async () => window.dispatchEvent(new Event(PRACTICE_PLAYED_EVENT)));
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("practice-books")).length).toBe(before + 1),
    );
  });

  it("reports today's rows once the books have loaded, and null before", async () => {
    const book = {
      id: "b1", name: "Metal Lead Guitar Primer", authorId: "a1", authorName: "A", coverTrackPath: null, customCoverPath: null,
      completedCount: 0, totalCount: 2, revise: null, startTarget: null, complete: false,
      now: { kind: "track", id: "riffs", title: "Metal Riffs", pdfPage: 23, speed: 100, tabs: [], lastPracticed: null, trackId: null },
    };
    let answer: (r: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn((url: string) =>
      url.includes("practice-books") ? new Promise<Response>((resolve) => (answer = resolve)) : Promise.resolve(json([])),
    ));
    const onTodayRows = vi.fn();
    render(<HomeView {...props} onTodayRows={onTodayRows} />);
    expect(onTodayRows.mock.calls.every(([rows]) => rows === null)).toBe(true);
    await act(async () => answer(json([book])));
    await waitFor(() => expect(onTodayRows.mock.calls.at(-1)?.[0]).toHaveLength(1));
  });

  it("Next moves on to the next book after one is finished, not back to a row skipped earlier", async () => {
    const now = new Date().toISOString();
    const row = (id: string, lastPracticed: string | null) => ({ kind: "track", id, title: id, pdfPage: null, speed: 100, tabs: [], lastPracticed, trackId: null });
    const book = (id: string, revise: string | null, current: string | null) => ({
      id, name: id, authorId: "a1", authorName: "A", coverTrackPath: null, customCoverPath: null,
      completedCount: 1, totalCount: 9, startTarget: null, complete: false,
      revise: row(`${id}-rev`, revise), now: row(`${id}-now`, current),
    });
    // A's Now was skipped; B has just been finished (B-now on screen); C is untouched.
    const books = [book("A", now, null), book("B", now, now), book("C", null, null)];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => json(url.includes("practice-books") ? books : [])));
    render(<HomeView {...props} isSelected={(ref) => ref.id === "B-now"} />);
    expect(await screen.findByRole("button", { name: "Next: C-rev" })).toBeTruthy();
  });

  it("never reports rows when the books could not be loaded", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("practice-books") ? json({ error: "x" }, false) : json([]))));
    const onTodayRows = vi.fn();
    render(<HomeView {...props} onTodayRows={onTodayRows} />);
    await screen.findByText("Couldn't load your books — try reloading the page.");
    expect(onTodayRows.mock.calls.every(([rows]) => rows === null)).toBe(true);
  });

  it("points to Lessons when no book is in progress", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json([])));
    render(<HomeView {...props} />);
    expect(await screen.findByText("Mark a book In Progress in Lessons and it shows up here.")).toBeTruthy();
  });

  it("counts a row whose recording is played but a tab isn't as still left today", async () => {
    const now = new Date().toISOString();
    const book = {
      id: "b1", name: "Metal Rhythm Guitar Vol. 2", authorId: "a1", authorName: "A", coverTrackPath: null, customCoverPath: null,
      completedCount: 0, totalCount: 2, revise: null, startTarget: null, complete: false,
      now: {
        kind: "track", id: "babylon", title: "Babylon", pdfPage: 64, speed: 100, lastPracticed: now, trackId: null,
        tabs: [{ id: "v", name: "B - Verse", speed: 100, kind: "alphatex", lastPlayed: null }],
      },
    };
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("practice-books") ? json([book]) : json([]))));
    render(<HomeView {...props} />);
    expect(await screen.findByText("1 left today")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next: Babylon · B Verse" })).toBeTruthy();
  });
});
