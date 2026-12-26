// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useTabPlayTracker } from "./useTabPlayTracker";

const posted = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.map(([url, init]) => ({ url, body: JSON.parse((init as RequestInit).body as string) }));

describe("useTabPlayTracker (a tab-book tab counts as played)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn(async () => ({ ok: true }) as Response);
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("4 s of playback, over two plays, posts the tab once", async () => {
    const { result } = renderHook(() => useTabPlayTracker("tab-27"));
    act(() => result.current(true));
    vi.advanceTimersByTime(2500);
    await act(async () => result.current(false));
    expect(fetchMock).not.toHaveBeenCalled();
    act(() => result.current(true));
    vi.advanceTimersByTime(1500);
    await act(async () => result.current(false));
    expect(posted(fetchMock)).toEqual([
      {
        url: "/api/metrics/played",
        body: { trackId: null, jamTrackId: null, bookVideoId: null, videoId: null, trackTabId: "tab-27" },
      },
    ]);
  });

  it("under 4 s posts nothing", async () => {
    const { result } = renderHook(() => useTabPlayTracker("tab-27"));
    act(() => result.current(true));
    vi.advanceTimersByTime(3900);
    await act(async () => result.current(false));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a second pause doesn't post it again", async () => {
    const { result } = renderHook(() => useTabPlayTracker("tab-27"));
    act(() => result.current(true));
    vi.advanceTimersByTime(5000);
    await act(async () => result.current(false));
    act(() => result.current(true));
    vi.advanceTimersByTime(5000);
    await act(async () => result.current(false));
    await act(async () => result.current(false));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("switching to another tab flushes the one playing, then counts the new one afresh", async () => {
    const { result, rerender } = renderHook(({ tabId }) => useTabPlayTracker(tabId), {
      initialProps: { tabId: "tab-27" as string | null },
    });
    act(() => result.current(true));
    vi.advanceTimersByTime(5000);
    // Still playing when the next tab opens: it is counted on the way out.
    await act(async () => rerender({ tabId: "tab-28" }));
    expect(posted(fetchMock).map((c) => c.body.trackTabId)).toEqual(["tab-27"]);

    act(() => result.current(true));
    vi.advanceTimersByTime(1000);
    await act(async () => result.current(false));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("no tab (not a tab book's): nothing is ever posted", async () => {
    const { result } = renderHook(() => useTabPlayTracker(null));
    act(() => result.current(true));
    vi.advanceTimersByTime(10000);
    await act(async () => result.current(false));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
