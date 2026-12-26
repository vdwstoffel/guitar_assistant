"use client";

import { BookVideo, BookVideoMarker } from "@/types";
import { useEffect, useRef, useState } from "react";
import { formatDurationLong } from "@/lib/formatting";
import { usePracticeSessionTracker } from "@/hooks/usePracticeSessionTracker";
import { routeMediaElementToSink, subscribeToAudioSinkChanges } from "@/lib/audioSink";
import { DEFAULT_VOLUME, storedToElementVolume, elementToStoredVolume } from "@/lib/video/volume";
import { clampPlaybackSpeed, speedToRate } from "@/lib/playbackSpeed";
import { globalShortcutsClaimed } from "@/lib/globalShortcuts";
import type { TrackTabRow } from "@/lib/gp/trackTabRows";
import PlaybackSpeedControl from "./PlaybackSpeedControl";
import TabsHoverMenu from "./TabsHoverMenu";
import VideoMarkersBar from "./VideoMarkersBar";

interface VideoPlayerProps {
  video: BookVideo | null;
  markers?: BookVideoMarker[];
  onAddMarker?: (name: string, timestamp: number) => void;
  onRenameMarker?: (markerId: string, name: string) => void;
  onDeleteMarker?: (markerId: string) => void;
  onClearMarkers?: () => void;
  onVolumeChange?: (volume: number) => void;
  onPlaybackSpeedChange?: (speed: number) => void;
  /** This video's tabs, scored and imported, for the ♫ menu. */
  tabRows?: TrackTabRow[];
  /** Open the video's Guitar Tabs list. No ♫ button without it. */
  onTabs?: () => void;
  /** Open one tab straight in the practice dock. */
  onTabOpen?: (rowId: string) => void;
  /**
   * False while the video is kept mounted but hidden (a tab fills Home's
   * panel): it pauses, and keeps its place for when it is shown again.
   */
  active?: boolean;
}

const NO_TAB_ROWS: TrackTabRow[] = [];

export default function VideoPlayer({
  video,
  markers = [],
  onAddMarker,
  onRenameMarker,
  onDeleteMarker,
  onClearMarkers,
  onVolumeChange,
  onPlaybackSpeedChange,
  tabRows = NO_TAB_ROWS,
  onTabs,
  onTabOpen,
  active = true,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!active) videoRef.current?.pause();
  }, [active]);
  const { onPlay, onPause, onFinish } = usePracticeSessionTracker(video);
  const [currentTime, setCurrentTime] = useState(0);
  const saveVolumeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveSpeedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState(() => clampPlaybackSpeed(video?.playbackSpeed));

  useEffect(() => {
    // Reload only when switching to a different video — NOT when the video
    // object's identity changes for other reasons (e.g. a marker was added,
    // which produces a new BookVideo object). Keying on the whole object would
    // reload the element and reset playback to the start on every marker edit.
    if (videoRef.current) {
      videoRef.current.load();
    }
    setPlaybackSpeed(clampPlaybackSpeed(video?.playbackSpeed));
    // Reading video.playbackSpeed here is deliberate: only the id should
    // trigger this, and the speed is whatever the newly selected video has.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video?.id]);

  // A linked video follows its slowest tab: the Guitar Tabs list pushes the
  // new speed here (by id, like BottomPlayer). The server already stored it,
  // so this only applies it — no save, and it does not unlink.
  const videoId = video?.id;
  useEffect(() => {
    if (!videoId) return;
    const onSpeed = (event: Event) => {
      const { trackId, speed } = (event as CustomEvent<{ trackId: string; speed: number }>).detail;
      if (trackId !== videoId) return;
      const clamped = clampPlaybackSpeed(speed);
      setPlaybackSpeed(clamped);
      if (videoRef.current) videoRef.current.playbackRate = speedToRate(clamped);
    };
    window.addEventListener("playbackSpeedChange", onSpeed);
    return () => window.removeEventListener("playbackSpeedChange", onSpeed);
  }, [videoId]);

  useEffect(() => {
    void routeMediaElementToSink(videoRef.current);
    return subscribeToAudioSinkChanges(() => {
      void routeMediaElementToSink(videoRef.current);
    });
  }, []);

  // Keyboard shortcut: + / = raise and - lower the video volume by 0.05.
  // Setting .volume fires onVolumeChange, which persists it against this video.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      // A tab open over the page (its practice dock) owns the keys; see
      // lib/globalShortcuts. Otherwise Space would play the tab AND the video.
      if (globalShortcutsClaimed()) return;
      if (!videoRef.current) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (videoRef.current.paused) void videoRef.current.play().catch(() => {});
        else videoRef.current.pause();
        return;
      }
      if (e.code === "ArrowLeft") {
        e.preventDefault();
        videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 5);
        return;
      }
      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        videoRef.current.volume = Math.min(1, videoRef.current.volume + 0.05);
      } else if (e.key === "-") {
        e.preventDefault();
        videoRef.current.volume = Math.max(0, videoRef.current.volume - 0.05);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Restore this video's own saved volume and speed once it loads
  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      videoRef.current.volume = storedToElementVolume(video?.volume);
      videoRef.current.playbackRate = speedToRate(video?.playbackSpeed);
    }
  };

  // Save speed against this video, debounced like the volume — holding the
  // -/+ steppers otherwise fires a request per percent.
  const handlePlaybackSpeed = (speed: number) => {
    const clamped = clampPlaybackSpeed(speed);
    setPlaybackSpeed(clamped);
    if (videoRef.current) videoRef.current.playbackRate = speedToRate(clamped);
    if (!video) return;

    // On a video linked to its tabs a hand-set speed lasts until reload:
    // the server keeps the slowest tab's speed and the link stays on.
    onPlaybackSpeedChange?.(clamped);
    // For the list's speed pill, as BottomPlayer does.
    window.dispatchEvent(new CustomEvent("playbackSpeedChange", {
      detail: { trackId: video.id, speed: clamped },
    }));

    const { bookId, id: videoId } = video;
    if (saveSpeedTimeoutRef.current) clearTimeout(saveSpeedTimeoutRef.current);
    saveSpeedTimeoutRef.current = setTimeout(() => {
      fetch(`/api/books/${bookId}/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playbackSpeed: clamped }),
      }).catch((err) => console.error("Failed to save playback speed:", err));
    }, 500);
  };

  const handleJumpToMarker = (timestamp: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = timestamp;
      void videoRef.current.play().catch(() => {});
    }
  };

  // Save volume against this video. Debounced because dragging the native
  // volume slider fires volumechange continuously. The equality check skips
  // the event that handleLoadedMetadata itself triggers when it applies the
  // stored value, so loading a video never writes it straight back.
  const handleVolumeChange = () => {
    const el = videoRef.current;
    if (!el || !video) return;
    const stored = elementToStoredVolume(el.volume);
    if (stored === (video.volume ?? DEFAULT_VOLUME)) return;

    onVolumeChange?.(stored);

    const { bookId, id: videoId } = video;
    if (saveVolumeTimeoutRef.current) clearTimeout(saveVolumeTimeoutRef.current);
    saveVolumeTimeoutRef.current = setTimeout(() => {
      fetch(`/api/books/${bookId}/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ volume: stored }),
      }).catch((err) => console.error("Failed to save video volume:", err));
    }, 500);
  };

  if (!video) {
    return (
      <div className="flex items-center justify-center h-full bg-neutral-900 rounded-lg">
        <div className="text-center text-neutral-500">
          <svg
            className="w-24 h-24 mx-auto mb-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
            />
          </svg>
          <p>Select a video to play</p>
        </div>
      </div>
    );
  }

  const videoUrl = `/api/video/${encodeURIComponent(video.filePath)}`;

  return (
    <div className="flex flex-col h-full bg-black rounded-lg overflow-hidden">
      <div className="flex-1 flex items-center justify-center">
        <video
          ref={videoRef}
          className="max-w-full max-h-full"
          controls
          // No browser speed menu: it would change the speed behind the app's
          // back — unsaved, and without breaking a link to the tabs.
          controlsList="nodownload noplaybackrate"
          onPlay={onPlay}
          onPause={onPause}
          onEnded={onFinish}
          onVolumeChange={handleVolumeChange}
          onLoadedMetadata={handleLoadedMetadata}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        >
          <source src={videoUrl} />
          Your browser does not support the video tag.
        </video>
      </div>
      <div className="bg-neutral-900 px-4 py-3 border-t border-neutral-800 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-medium text-white truncate">{video.filename}</h3>
          {video.duration && (
            <p className="text-sm text-neutral-400 mt-1">
              Duration: {formatDurationLong(video.duration)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-gray-400">Speed</span>
          <PlaybackSpeedControl speed={playbackSpeed} onChange={handlePlaybackSpeed} />
          {video.linkSpeedToTabs && (
            <span
              title="Speed follows your slowest tab — a change lasts until you reload"
              aria-label="Speed linked to tabs"
              className="text-sm cursor-default select-none"
            >
              🔗
            </span>
          )}
          {onTabs && (
            <TabsHoverMenu
              rows={tabRows}
              trackId={video.id}
              onOpenList={onTabs}
              onOpenTab={onTabOpen ?? (() => onTabs())}
            />
          )}
        </div>
      </div>
      {onAddMarker && onRenameMarker && onDeleteMarker && onClearMarkers && (
        <VideoMarkersBar
          markers={markers}
          currentTime={currentTime}
          onAddMarker={onAddMarker}
          onRenameMarker={onRenameMarker}
          onDeleteMarker={onDeleteMarker}
          onClearAll={onClearMarkers}
          onJumpToMarker={handleJumpToMarker}
        />
      )}
    </div>
  );
}

