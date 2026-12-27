// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { PracticeItem, TodayRow } from "@/lib/homeSections";
import type { PracticeEntry } from "@/lib/practiceBooks";
import LeftToday from "./LeftToday";

afterEach(cleanup);

const entry = (id: string, over: Partial<PracticeEntry> = {}): PracticeEntry => ({
  kind: "track", id, title: id, pdfPage: null, speed: 100, tabs: [], lastPracticed: null, trackId: null, ...over,
});
const jam: PracticeItem = {
  trackId: null, jamTrackId: "j1", bookVideoId: null, videoId: null, title: "Painkiller backing", bookName: null,
  authorId: null, bookId: null, lastPracticed: null, isRevisit: false,
};
const played: TodayRow = { kind: "book", role: "revise", bookId: "b1", bookName: "Metal Lead Guitar Primer", entry: entry("Vibrato"), played: true };
const riffs: TodayRow = { kind: "book", role: "now", bookId: "b1", bookName: "Metal Lead Guitar Primer", entry: entry("Metal Riffs"), played: false };
const four: TodayRow = {
  kind: "book", role: "now", bookId: "b2", bookName: "Speed Mechanics for Lead Guitar", played: false,
  entry: entry("t4", { kind: "tab", title: "4", chapter: "The Left Hand" }),
};
const other: TodayRow = { kind: "other", item: jam, played: false };

describe("LeftToday", () => {
  it("lists the rows left today, in order, each with its book; played rows are left out", () => {
    render(<LeftToday rows={[played, riffs, four, other]} onOpen={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Left today" })).toBeTruthy();
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual([
      "NowMetal RiffsMetal Lead Guitar Primer",
      "NowThe Left Hand · 4Speed Mechanics for Lead Guitar",
      "Painkiller backing",
    ]);
    expect(screen.queryByText("Vibrato")).toBeNull();
  });

  it("opens a row when it is clicked", () => {
    const onOpen = vi.fn();
    render(<LeftToday rows={[riffs, four]} onOpen={onOpen} />);
    fireEvent.click(within(screen.getAllByRole("button")[1]).getByText("The Left Hand · 4"));
    expect(onOpen).toHaveBeenCalledWith(four);
  });

  it("says so when everything is played", () => {
    render(<LeftToday rows={[played, { ...riffs, played: true }]} onOpen={vi.fn()} />);
    expect(screen.getByText("All played today")).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});
