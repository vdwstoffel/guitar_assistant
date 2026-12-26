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
    expect(screen.queryByRole("button", { name: /Tab/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("opens the tabs and closes when given handlers", () => {
    const onTabs = vi.fn();
    const onClose = vi.fn();
    render(<BookVideoSwitch {...base} onTabs={onTabs} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: /Tab/ }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onTabs).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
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
