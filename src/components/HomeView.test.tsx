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

  it("points to Lessons when no book is in progress", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json([])));
    render(<HomeView {...props} />);
    expect(await screen.findByText("Mark a book In Progress in Lessons and it shows up here.")).toBeTruthy();
  });
});
