// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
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

describe("TrackTabsModal tells the page which tab it shows (Home's Next)", () => {
  it("none in the list, then the one picked there with Practice, then none again when closed", () => {
    const onShownTabChange = vi.fn();
    render(<TrackTabsModal {...props({ inline: true, onShownTabChange })} />);
    expect(onShownTabChange).toHaveBeenLastCalledWith(null);
    fireEvent.click(screen.getByRole("button", { name: "Practice" }));
    expect(onShownTabChange).toHaveBeenLastCalledWith("t1");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onShownTabChange).toHaveBeenLastCalledWith(null);
  });

  it("a tab picked from outside (a chip, Next) is reported at once", () => {
    const onShownTabChange = vi.fn();
    render(<TrackTabsModal {...props({ inline: true, initialPracticeId: "t1", onShownTabChange })} />);
    expect(onShownTabChange).toHaveBeenLastCalledWith("t1");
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
  });
});

describe("TrackTabsModal records a scored tab's own play", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn(async () => ({ ok: true }) as Response);
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** Plays the open tab for 5 s, then pauses, and returns what was posted. */
  async function playFiveSeconds() {
    const onPlayingChange = editorProps.last?.onPlayingChange as (playing: boolean) => void;
    act(() => onPlayingChange(true));
    vi.advanceTimersByTime(5000);
    await act(async () => onPlayingChange(false));
    return fetchMock.mock.calls.map(([url, init]) => ({ url, body: JSON.parse((init as RequestInit).body as string) }));
  }
  const tabOnly = { trackId: null, jamTrackId: null, bookVideoId: null, videoId: null, trackTabId: "t1" };

  it("outside a tab book too, on the tab only, so Home can strike its chip", async () => {
    render(<TrackTabsModal {...props({ inline: true, initialPracticeId: "t1" })} />);
    expect(await playFiveSeconds()).toEqual([{ url: "/api/metrics/played", body: tabOnly }]);
  });

  it("docked in Lessons too: a tab played there counts on Home", async () => {
    render(<TrackTabsModal {...props({ initialPracticeId: "t1" })} />);
    expect(await playFiveSeconds()).toEqual([{ url: "/api/metrics/played", body: tabOnly }]);
  });
});
