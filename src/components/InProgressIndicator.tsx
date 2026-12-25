"use client";

import { useState, useEffect, memo } from "react";
import { announceSpeedUnlinked } from "@/lib/speedLink";

const InProgressIndicator = memo(function InProgressIndicator({
  trackId,
  completed,
  playbackSpeed: initialSpeed,
  isJamTrack = false,
  videoBookId,
}: {
  /** The item's id: a lesson track, a jam track, or (with videoBookId) a lesson video. */
  trackId: string;
  completed: boolean;
  playbackSpeed?: number | null;
  isJamTrack?: boolean;
  /** Set for a lesson video: its book, which its routes are under. */
  videoBookId?: string;
}) {
  const [speed, setSpeed] = useState<number | null>(initialSpeed ?? null);

  // Sync with prop changes (e.g., when track data refreshes from DB)
  useEffect(() => {
    setSpeed(initialSpeed ?? null);
  }, [initialSpeed]);

  useEffect(() => {
    const handleSpeedChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ trackId: string; speed: number }>;
      if (customEvent.detail.trackId === trackId) {
        setSpeed(customEvent.detail.speed);
      }
    };

    window.addEventListener('playbackSpeedChange', handleSpeedChange);
    return () => {
      window.removeEventListener('playbackSpeedChange', handleSpeedChange);
    };
  }, [trackId]);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSpeed(null);
    // Clear playback speed in DB
    const url = videoBookId
      ? `/api/books/${videoBookId}/videos/${trackId}`
      : isJamTrack
        ? `/api/jamtracks/${trackId}`
        : `/api/tracks/${trackId}/tempo`;
    fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      // Clearing the pill is a deliberate, lasting choice, unlike the
      // player's speed control: on a lesson track or video it also switches
      // the link to its tabs off, or the slowest tab would bring the speed
      // back. Jam tracks have no link.
      body: JSON.stringify(
        isJamTrack ? { playbackSpeed: null } : { playbackSpeed: null, linkSpeedToTabs: false }
      ),
    }).catch(err => console.error("Failed to clear playback speed:", err));
    if (!isJamTrack) announceSpeedUnlinked(trackId);
    // Notify BottomPlayer if it's playing this track
    window.dispatchEvent(new CustomEvent('playbackSpeedChange', {
      detail: { trackId, speed: 100 }
    }));
  };

  if (completed || !speed || speed === 100) return null;

  return (
    <button
      onClick={handleClick}
      className="relative flex items-center justify-center min-w-10 h-5 px-1.5 rounded-full border border-amber-500/50 bg-amber-900/30 shrink-0 transition-colors hover:bg-amber-500/20"
      title={`Practicing at ${speed}% - Click to clear practice progress`}
    >
      <span className="text-[10px] font-medium text-amber-400 whitespace-nowrap">
        {speed}%
      </span>
    </button>
  );
});

export default InProgressIndicator;
