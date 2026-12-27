// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { useEffect } from "react";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("@/components/PdfViewer", () => ({
  default: ({ pdfPath, currentPage }: { pdfPath: string; currentPage: number }) => <div>{`pdf:${pdfPath}:${currentPage}`}</div>,
}));

import PracticePanel from "./PracticePanel";

afterEach(cleanup);

const pdf = { path: "books/metal.pdf", page: 64, onPageChange: () => {}, version: 0, onFitToPageChange: () => {} };

describe("PracticePanel", () => {
  it("shows the video when there is one, not the book", () => {
    render(<PracticePanel switchBar={null} videoPlayer={<div>the video</div>} pdf={pdf} sidebar={null} emptyText="Nothing" />);
    expect(screen.getByText("the video")).toBeTruthy();
    expect(screen.queryByText("pdf:books/metal.pdf:64")).toBeNull();
  });

  it("shows the book at its page, with the sidebar beside it", () => {
    render(<PracticePanel switchBar={null} videoPlayer={null} pdf={pdf} sidebar={<div>markers column</div>} emptyText="Nothing" />);
    expect(screen.getByText("pdf:books/metal.pdf:64")).toBeTruthy();
    expect(screen.getByText("markers column")).toBeTruthy();
  });

  it("shows a tab in the panel ahead of the video or the book", () => {
    render(<PracticePanel switchBar={null} tabView={<div>the tab</div>} videoPlayer={<div>the video</div>} pdf={pdf} sidebar={null} emptyText="Nothing" />);
    expect(screen.getByText("the tab")).toBeTruthy();
    expect(screen.getByText("the video").closest(".hidden")).not.toBeNull();
    expect(screen.queryByText("pdf:books/metal.pdf:64")).toBeNull();
  });

  it("keeps a lesson video mounted (hidden) under a tab, so it resumes where it was", () => {
    render(<PracticePanel switchBar={null} tabView={<div>the tab</div>} videoPlayer={<video data-testid="vid" />} pdf={pdf} sidebar={null} emptyText="Nothing" />);
    const vid = screen.getByTestId("vid");
    expect(vid.closest(".hidden")).not.toBeNull();
    expect(screen.getByText("the tab")).toBeTruthy();
  });

  it("does not rebuild the video when a tab opens over it and closes again", () => {
    let mounts = 0;
    function Video() {
      useEffect(() => {
        mounts++;
      }, []);
      return <video data-testid="vid" />;
    }
    const video = <Video />;
    const { rerender } = render(<PracticePanel switchBar={null} videoPlayer={video} pdf={pdf} sidebar={null} emptyText="Nothing" />);
    rerender(<PracticePanel switchBar={null} tabView={<div>the tab</div>} videoPlayer={video} pdf={pdf} sidebar={null} emptyText="Nothing" />);
    rerender(<PracticePanel switchBar={null} videoPlayer={video} pdf={pdf} sidebar={null} emptyText="Nothing" />);
    expect(mounts).toBe(1);
  });

  it("shows the empty text with neither", () => {
    render(<PracticePanel switchBar={null} videoPlayer={null} pdf={null} sidebar={null} emptyText="Pick a track to practise" />);
    expect(screen.getByText("Pick a track to practise")).toBeTruthy();
  });

  it("shows what it is given for the empty state instead of the hint", () => {
    render(<PracticePanel switchBar={null} videoPlayer={null} pdf={null} sidebar={null} emptyText="Pick a track to practise" empty={<div>left today</div>} />);
    expect(screen.getByText("left today")).toBeTruthy();
    expect(screen.queryByText("Pick a track to practise")).toBeNull();
  });

  it("shows the book, not the empty state, when there is a page", () => {
    render(<PracticePanel switchBar={null} videoPlayer={null} pdf={pdf} sidebar={null} emptyText="Nothing" empty={<div>left today</div>} />);
    expect(screen.getByText("pdf:books/metal.pdf:64")).toBeTruthy();
    expect(screen.queryByText("left today")).toBeNull();
  });

  it("renders the switch bar over whichever is shown", () => {
    render(<PracticePanel switchBar={<div>Book | Video</div>} videoPlayer={null} pdf={null} sidebar={null} emptyText="Nothing" />);
    expect(screen.getByText("Book | Video")).toBeTruthy();
  });
});
