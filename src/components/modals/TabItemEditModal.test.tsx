// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Chapter, Track, TrackTab } from "@/types";
import type { TabBookRow } from "@/lib/tabBook";
import TabItemEditModal from "./TabItemEditModal";

afterEach(cleanup);

const track = { id: "left-hand", title: "The Left Hand", pdfPage: 10, tabs: [], markers: [] } as unknown as Track;

const chapter = (id: string, name: string, sortOrder: number): Chapter => ({
  id, name, bookId: "book", sortOrder, tracks: [], videos: [], createdAt: "", updatedAt: "",
});
const chapters = [chapter("A", "Warm-ups", 0), chapter("B", "Bursts", 1)];

const rowWith = (over: Partial<TrackTab>): TabBookRow => ({
  tab: {
    id: "t1", name: "Ex 1", alphatex: null, tempo: 120, playbackSpeed: null, sortOrder: 0, trackId: track.id, bookVideoId: null,
    pdfPage: 12, chapterId: null, completed: false, inProgress: false, completedAt: null, lastPlayedAt: null, ...over,
  },
  track, page: 12, marker: null,
});

const chapterPicker = () => screen.getByLabelText("Chapter") as HTMLSelectElement;

describe("TabItemEditModal", () => {
  it("a rename-only save keeps the tab's page and its own chapter", async () => {
    const onSave = vi.fn(async () => {});
    const onClose = vi.fn();
    render(<TabItemEditModal row={rowWith({ chapterId: "B" })} chapters={chapters} onClose={onClose} onSave={onSave} />);
    expect(chapterPicker().value).toBe("B");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ex 1a" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith("Ex 1a", 12, "B");
  });

  it("the picker lists the chapters and No chapter; a chapter not of this book starts as No chapter", async () => {
    const onSave = vi.fn(async () => {});
    render(<TabItemEditModal row={rowWith({ chapterId: "another-books-chapter" })} chapters={chapters} onClose={vi.fn()} onSave={onSave} />);
    const picker = chapterPicker();
    expect(Array.from(picker.options).map((o) => o.text)).toEqual(["No chapter", "Warm-ups", "Bursts"]);
    expect(picker.selectedOptions[0].text).toBe("No chapter");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith("Ex 1", 12, null));
  });
});
