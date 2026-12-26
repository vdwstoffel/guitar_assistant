// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { BookVideo } from "@/types";
import BookVideoSwitch from "./BookVideoSwitch";

afterEach(cleanup);

const video = { id: "v1", title: "Triplet Rhythms 44", filename: "044.mp4" } as BookVideo;
const base = { showingVideo: false, videoToOpen: video, pageVideos: [video], activeVideoId: null, onBook: vi.fn(), onVideo: vi.fn() };

describe("BookVideoSwitch", () => {
  it("has no Tab or Close without their handlers", () => {
    render(<BookVideoSwitch {...base} />);
    expect(screen.queryByRole("tab", { name: /Tab/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("offers Tab as a third choice beside Book and Video, and closes", () => {
    const onTabs = vi.fn();
    const onClose = vi.fn();
    render(<BookVideoSwitch {...base} onTabs={onTabs} onClose={onClose} />);
    fireEvent.click(screen.getByRole("tab", { name: /Tab/ }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onTabs).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("marks Tab as the one showing, and not Book", () => {
    render(<BookVideoSwitch {...base} onTabs={vi.fn()} showingTab />);
    expect(screen.getByRole("tab", { name: /Tab/ }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: /Book/ }).getAttribute("aria-selected")).toBe("false");
  });

  it("picks between an exercise's tabs when it has several", () => {
    const onPickTab = vi.fn();
    render(
      <BookVideoSwitch
        {...base}
        onTabs={vi.fn()}
        showingTab
        tabOptions={[{ id: "a", name: "Verse" }, { id: "b", name: "Chorus" }]}
        activeTabId="a"
        onPickTab={onPickTab}
      />,
    );
    fireEvent.change(screen.getByRole("combobox", { name: "Tabs for this exercise" }), { target: { value: "b" } });
    expect(onPickTab).toHaveBeenCalledWith("b");
  });

  it("has no tab picker for a single tab", () => {
    render(<BookVideoSwitch {...base} onTabs={vi.fn()} showingTab tabOptions={[{ id: "a", name: "Verse" }]} activeTabId="a" onPickTab={vi.fn()} />);
    expect(screen.queryByRole("combobox", { name: "Tabs for this exercise" })).toBeNull();
  });

  it("still flips between the book and the video", () => {
    const onBook = vi.fn();
    const onVideo = vi.fn();
    render(<BookVideoSwitch {...base} onBook={onBook} onVideo={onVideo} />);
    fireEvent.click(screen.getByRole("tab", { name: /Video/ }));
    expect(onVideo).toHaveBeenCalledWith(video);
    fireEvent.click(screen.getByRole("tab", { name: /Book/ }));
    expect(onBook).toHaveBeenCalled();
  });
});
