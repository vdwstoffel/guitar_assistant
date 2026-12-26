// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Book, Track, TrackTab } from "@/types";
import BookEditModal from "./BookEditModal";

afterEach(cleanup);

const book = {
  id: "speed-mechanics", name: "Speed Mechanics for Lead Guitar", authorId: "a1", pdfPath: "x.pdf", inProgress: false,
  practiseFromTabs: false, trackCount: 14, coverTrackPath: null, customCoverPath: null, tracks: [], videos: [], chapters: [],
} as Book;

function renderModal(over: Record<string, unknown> = {}) {
  const props = {
    book,
    authorName: "Troy Stetina",
    onClose: vi.fn(),
    onSave: vi.fn(async () => {}),
    onPractiseFromTabsChange: vi.fn(async () => {}),
    ...over,
  };
  render(<BookEditModal {...props} />);
  return props;
}

describe("BookEditModal — Practise from tabs", () => {
  it("toggling Practise from tabs calls onPractiseFromTabsChange(true)", () => {
    const props = renderModal();
    const box = screen.getByLabelText("Practise from tabs") as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(screen.getByText("List this book's tabs as its exercises; the recordings stay under Recordings for reference.")).toBeTruthy();
    fireEvent.click(box);
    expect(props.onPractiseFromTabsChange).toHaveBeenCalledWith(true);
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it("shows the book's switch as it is: on", () => {
    renderModal({ book: { ...book, practiseFromTabs: true } });
    expect((screen.getByLabelText("Practise from tabs") as HTMLInputElement).checked).toBe(true);
  });
});

describe("BookEditModal — Reset Progress copy", () => {
  const tabs = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, name: String(i + 1) }) as TrackTab);
  const withTabs = {
    ...book,
    tracks: [{ id: "left", tabs: tabs(2) } as Track],
    chapters: [{ id: "c", tracks: [{ id: "right", tabs: tabs(1) } as Track], videos: [] }],
  } as unknown as Book;
  const resetProps = { onResetProgress: vi.fn(async () => {}) };

  it("a book with the switch off: its tracks and videos, as before", () => {
    renderModal({ ...resetProps, book: withTabs });
    expect(screen.getByText(/^Clears complete \/ in-progress on all 14 tracks and 0 videos in this book\./)).toBeTruthy();
  });

  it("a tab book: its exercises (tabs) are cleared too, in the confirmation as well", () => {
    renderModal({ ...resetProps, book: { ...withTabs, practiseFromTabs: true } });
    expect(
      screen.getByText(/^Clears complete \/ in-progress on all 3 exercises \(tabs\), 14 tracks and 0 videos in this book\./),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reset Progress" }));
    expect(screen.getByText(/All 3 exercises \(tabs\), 14 tracks and 0 videos go back to the default state\./)).toBeTruthy();
  });
});
