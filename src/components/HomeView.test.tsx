// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import HomeView from "./HomeView";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const props = {
  refreshToken: 0, openBookId: null, isSelected: () => false, onSelect: vi.fn(), onDone: vi.fn(), onStart: vi.fn(), onGoToTab: vi.fn(), onOpenBook: vi.fn(), onGoToOther: vi.fn(),
};
const json = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response;

describe("HomeView", () => {
  it("says it could not load the books, rather than that there are none", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("practice-books") ? json({ error: "x" }, false) : json([]))));
    render(<HomeView {...props} />);
    expect(await screen.findByText("Couldn't load your books — try reloading the page.")).toBeTruthy();
    expect(screen.queryByText(/Mark a book In Progress/)).toBeNull();
  });

  it("points to Lessons when no book is in progress", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json([])));
    render(<HomeView {...props} />);
    expect(await screen.findByText("Mark a book In Progress in Lessons and it shows up here.")).toBeTruthy();
  });
});
