// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { Track } from "@/types";
import { PRACTICE_PLAYED_EVENT } from "@/lib/metrics/playedEvent";
import { usePracticeSessionTracker } from "./usePracticeSessionTracker";

const track = { id: "babylon", title: "Babylon" } as Track;

describe("usePracticeSessionTracker", () => {
  const heard = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    window.addEventListener(PRACTICE_PLAYED_EVENT, heard);
  });
  afterEach(() => {
    window.removeEventListener(PRACTICE_PLAYED_EVENT, heard);
    heard.mockReset();
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("announces a play once it is recorded, so Home can show it", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => usePracticeSessionTracker(track));
    act(() => result.current.onPlay());
    vi.advanceTimersByTime(5000);
    await act(async () => result.current.onPause());
    expect(fetchMock).toHaveBeenCalledWith("/api/metrics/played", expect.objectContaining({ method: "POST" }));
    expect(heard).toHaveBeenCalledOnce();
  });

  it("announces nothing when the play could not be recorded", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 500 }) as Response));
    const { result } = renderHook(() => usePracticeSessionTracker(track));
    act(() => result.current.onPlay());
    vi.advanceTimersByTime(5000);
    await act(async () => result.current.onPause());
    expect(heard).not.toHaveBeenCalled();
  });

  it("announces nothing for a play too short to count", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true }) as Response);
    vi.stubGlobal("fetch", fetchMock);
    const { result } = renderHook(() => usePracticeSessionTracker(track));
    act(() => result.current.onPlay());
    vi.advanceTimersByTime(1000);
    await act(async () => result.current.onPause());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(heard).not.toHaveBeenCalled();
  });
});
