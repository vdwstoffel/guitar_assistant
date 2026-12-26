"use client";

import { useRef, useCallback, useEffect } from "react";
import { markPlayed, type TrackerState } from "./usePracticeSessionTracker";

const fresh = (tabId: string | null): TrackerState => ({
  playStartedAt: null,
  accumulatedSeconds: 0,
  marked: false,
  ref: tabId
    ? { trackId: null, jamTrackId: null, bookVideoId: null, videoId: null, trackTabId: tabId }
    : null,
});

/**
 * Counts a tab as played: after 4 s of playback in one opening of it, the
 * same rule as a recording. Hand the returned function to the tab player's
 * `onPlayingChange`.
 */
export function useTabPlayTracker(tabId: string | null): (playing: boolean) => void {
  const stateRef = useRef<TrackerState>(fresh(tabId));

  // On tab change: flush the previous tab, then start over.
  useEffect(() => {
    markPlayed(stateRef.current);
    stateRef.current = fresh(tabId);
  }, [tabId]);

  const onPlayingChange = useCallback((playing: boolean) => {
    const state = stateRef.current;
    if (playing) {
      if (!state.playStartedAt) state.playStartedAt = Date.now();
      return;
    }
    if (state.playStartedAt) {
      state.accumulatedSeconds += (Date.now() - state.playStartedAt) / 1000;
      state.playStartedAt = null;
    }
    markPlayed(state);
  }, []);

  // Flush on section change (dispatched as 'practiceSessionFlush' by the page shell).
  useEffect(() => {
    const handleFlush = () => markPlayed(stateRef.current);
    window.addEventListener("practiceSessionFlush", handleFlush);
    return () => window.removeEventListener("practiceSessionFlush", handleFlush);
  }, []);

  // Flush on unmount.
  useEffect(() => {
    return () => {
      markPlayed(stateRef.current);
    };
  }, []);

  return onPlayingChange;
}
