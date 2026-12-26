// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Track } from "@/types";

const editorProps = vi.hoisted(() => ({ last: null as Record<string, unknown> | null }));
vi.mock("./tabs/TabEditor", () => ({
  default: (p: Record<string, unknown>) => {
    editorProps.last = p;
    return <div>the tab editor</div>;
  },
}));
vi.mock("./gp/GpSongPlayer", () => ({ default: () => <div>the gp player</div> }));

import TrackTabsModal from "./TrackTabsModal";

afterEach(cleanup);

const owner = {
  id: "tr", title: "Babylon", tempo: 120, linkSpeedToTabs: false,
  tabs: [{ id: "t1", name: "Verse", alphatex: "\\\\tempo 120\n.\n", tempo: 120, playbackSpeed: 80, sortOrder: 0, trackId: "tr", bookVideoId: null }],
} as unknown as Track;

const props = (over: Record<string, unknown> = {}) => ({
  owner, gpSongs: [], onClose: vi.fn(), onTabCreate: vi.fn(), onTabUpdate: vi.fn(async () => {}), onTabDelete: vi.fn(async () => {}),
  onGpImport: vi.fn(async () => null), onGpDelete: vi.fn(), onGpPatch: vi.fn(), onSpeedLinkChange: vi.fn(), onLinkedSpeed: vi.fn(),
  ...over,
});

describe("TrackTabsModal inside the panel (Home)", () => {
  it("opens the picked tab in place: no docking, no window over the page", () => {
    const { container } = render(<TrackTabsModal {...props({ inline: true, initialPracticeId: "t1" })} />);
    expect(screen.getByText("the tab editor")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Dock left/ })).toBeNull();
    expect(container.querySelector(".fixed")).toBeNull();
  });

  it("hands back to the panel when closed", () => {
    const p = props({ inline: true, initialPracticeId: "t1" });
    render(<TrackTabsModal {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(p.onClose).toHaveBeenCalledOnce();
  });

  it("shows the Guitar Tabs list in place when no tab is picked", () => {
    const { container } = render(<TrackTabsModal {...props({ inline: true })} />);
    expect(screen.getByText("Guitar Tabs")).toBeTruthy();
    expect(screen.getByText("Verse")).toBeTruthy();
    expect(container.querySelector(".fixed")).toBeNull();
  });
});

describe("TrackTabsModal docked (Lessons)", () => {
  it("still docks, with its dock buttons", () => {
    const { container } = render(<TrackTabsModal {...props({ initialPracticeId: "t1" })} />);
    expect(screen.getByRole("button", { name: /Dock left/ })).toBeTruthy();
    expect(container.querySelector(".fixed")).not.toBeNull();
  });
});

describe("TrackTabsModal tab books", () => {
  it("in a tab book the tab editor gets the exercise mix scope", () => {
    render(<TrackTabsModal {...props({ inline: true, initialPracticeId: "t1", tabBook: true })} />);
    expect(editorProps.last?.mixScope).toBe("exercise");
    expect(typeof editorProps.last?.onPlayingChange).toBe("function");
  });

  it("outside a tab book it gets the song scope", () => {
    render(<TrackTabsModal {...props({ inline: true, initialPracticeId: "t1" })} />);
    expect(editorProps.last?.mixScope).toBe("song");
    expect(editorProps.last?.onPlayingChange).toBeUndefined();
  });
});
