"use client";

import { useRef, useState, useEffect, useCallback, memo, useMemo } from "react";
import { createPortal } from "react-dom";
import { Track, Marker, JamTrack, JamTrackMarker } from "@/types";
import WaveSurfer from "wavesurfer.js";
import RegionsPlugin from "wavesurfer.js/dist/plugins/regions.js";
import { playCountIn } from "@/lib/clickGenerator";
import { globalShortcutsClaimed } from "@/lib/globalShortcuts";
import { focusedPlayer, isPlayerRegistered, keyboardOwner } from "@/lib/playerFocus";
import { useFocusedPlayer, useTabPlayerPresent } from "@/lib/usePlayerFocus";

import KeyboardShortcutsHelp from "./KeyboardShortcutsHelp";
import MarkerNameDialog from "./MarkerNameDialog";
import { usePracticeSessionTracker } from "@/hooks/usePracticeSessionTracker";
import PlaybackSpeedControl from "./PlaybackSpeedControl";
import TabsHoverMenu from "./TabsHoverMenu";
import type { TrackTabRow } from "@/lib/gp/trackTabRows";
import { clampPlaybackSpeed } from "@/lib/playbackSpeed";
import { clampTrackVolume, resolveTrackVolume } from "@/lib/trackVolume";
import { registerOriginalTap } from "@/lib/recordings/originalTap";
import {
  DEFAULT_DEVICE_ID,
  applyAudioContextSink,
  getAudioSinkPreference,
  subscribeToAudioSinkChanges,
} from "@/lib/audioSink";

export interface MarkerBarState {
  showMarkers: boolean;
  setShowMarkers: (value: boolean) => void;
  leadIn: number;
  setLeadIn: (value: number) => void;
  editingMarkerId: string | null;
  setEditingMarkerId: (value: string | null) => void;
  editingMarkerName: string;
  setEditingMarkerName: (value: string) => void;
  currentTime: number;
  jumpToMarker: (timestamp: number) => void;
  addMarker: (name: string, timestamp: number) => void;
  formatTime: (seconds: number) => string;
  // Count-in state
  isCountingIn: boolean;
  currentCountInBeat: number;
  totalCountInBeats: number;
  trackTempo: number | null;
  trackTimeSignature: string;
  volume: number;
}

// One shared empty list, so the default prop keeps a stable identity.
const NO_TAB_ROWS: TrackTabRow[] = [];

interface BottomPlayerProps {
  track: Track | JamTrack | null;
  /**
   * False while the player is kept mounted but folded away (a tab fills
   * Home's panel): it pauses, ignores the keyboard, and keeps its place for
   * when it is shown again.
   */
  active?: boolean;
  onMarkerAdd: (trackId: string, name: string, timestamp: number) => void;
  onMarkerUpdate: (markerId: string, timestamp: number) => void;
  onMarkerRename: (markerId: string, name: string) => void;
  onMarkerDelete: (markerId: string) => void;
  onMarkersClear: (trackId: string) => void;
  externalMarkersBar?: boolean;
  onMarkerBarStateChange?: (state: MarkerBarState) => void;
  onTimeUpdate?: (time: number, isPlaying: boolean) => void;
  /** The loaded recording's seek function: `andPlay` also starts it there (a tab-book row's 🔊). */
  onSeekReady?: (seekFn: (time: number, andPlay?: boolean) => void) => void;
  compact?: boolean;
  onTrackTabs?: () => void;
  /** The track's tabs, for the ♫ button's badge and hover menu. */
  trackTabRows?: TrackTabRow[];
  /** A tab was picked from the ♫ hover menu: open it directly. */
  onTrackTabOpen?: (rowId: string) => void;
  onLoopSave: (trackId: string, name: string, startTime: number, endTime: number) => void;
  onLoopDelete: (loopId: string) => void;
  onVolumeChange?: (trackId: string, volume: number) => void;
  onPlaybackSpeedChange?: (trackId: string, speed: number) => void;
  // Page-flip props
  currentPdfPage?: number;
  onPageFlipAdd?: (timestamp: number, page: number) => void;
  pageFlips?: { id: string; timestamp: number; pdfPage: number }[];
  onPageFlipEdit?: (id: string) => void;
  onPageFlipDelete?: (id: string) => void;
}

function BottomPlayer({
  track,
  active = true,
  onMarkerAdd,
  onMarkerUpdate,
  onMarkerRename,
  onMarkerDelete,
  onMarkersClear,
  externalMarkersBar = false,
  onMarkerBarStateChange,
  onTimeUpdate,
  onSeekReady,
  compact = false,
  onTrackTabs,
  trackTabRows = NO_TAB_ROWS,
  onTrackTabOpen,
  onLoopSave,
  onLoopDelete,
  onVolumeChange,
  onPlaybackSpeedChange,
  currentPdfPage,
  onPageFlipAdd,
  pageFlips = [],
  onPageFlipEdit,
  onPageFlipDelete,
}: BottomPlayerProps) {
  const waveformRef = useRef<HTMLDivElement>(null);
  const waveformContainerRef = useRef<HTMLDivElement>(null);
  const wsScrollContainerRef = useRef<HTMLElement | null>(null);
  const wavesurferRef = useRef<WaveSurfer | null>(null);
  const regionsRef = useRef<RegionsPlugin | null>(null);
  const prevMarkerIdsRef = useRef<Set<string>>(new Set());
  const prevPageFlipIdsRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef(true);
  const zoomRef = useRef(1);
  const currentTimeRef = useRef(0);
  const isMountedRef = useRef(true);
  const isLoadingRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [playbackSpeed, setPlaybackSpeed] = useState(100);
  const sessionTracker = usePracticeSessionTracker(track);
  const sessionTrackerRef = useRef(sessionTracker);
  sessionTrackerRef.current = sessionTracker;
  const [volume, setVolume] = useState(50);
  const volumeRef = useRef(50);
  volumeRef.current = volume;
  const [showShortcutsHelp, setShowShortcutsHelp] = useState(false);
  const [showMarkers, setShowMarkers] = useState(() => (track?.markers?.length ?? 0) > 0);
  const [leadIn, setLeadIn] = useState(2);
  const [editingMarkerId, setEditingMarkerId] = useState<string | null>(null);
  const [editingMarkerName, setEditingMarkerName] = useState("");
  const [showMarkerDialog, setShowMarkerDialog] = useState(false);
  const [pendingMarkerTimestamp, setPendingMarkerTimestamp] = useState(0);
  const [showLoopDialog, setShowLoopDialog] = useState(false);
  const [showLoopsPanel, setShowLoopsPanel] = useState(false);
  const [loopsButtonRect, setLoopsButtonRect] = useState<DOMRect | null>(null);
  const loopsButtonRef = useRef<HTMLButtonElement>(null);
  const loopsPanelRef = useRef<HTMLDivElement>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [containerWidth, setContainerWidth] = useState(0);
  const [isCountingIn, setIsCountingIn] = useState(false);
  const [currentCountInBeat, setCurrentCountInBeat] = useState(0);
  const [totalCountInBeats, setTotalCountInBeats] = useState(0);
  const [stopMarker, setStopMarker] = useState<number | null>(null); // Timestamp where playback should stop
  const lastSeekPositionRef = useRef<number | null>(null); // Track where we seeked to avoid false stop triggers
  const [isRepeatEnabled, setIsRepeatEnabled] = useState(false);
  const isRepeatEnabledRef = useRef(false);
  const restartPlaybackRef = useRef<() => void>(() => {});

  // Page-flip refs (kept in sync so keyboard handler is never stale)
  const currentPdfPageRef = useRef<number | undefined>(undefined);
  currentPdfPageRef.current = currentPdfPage;
  const pageFlipsRef = useRef<{ id: string; timestamp: number; pdfPage: number }[]>([]);
  pageFlipsRef.current = pageFlips;
  const onPageFlipAddRef = useRef<((timestamp: number, page: number) => void) | undefined>(undefined);
  onPageFlipAddRef.current = onPageFlipAdd;
  const onPageFlipEditRef = useRef<((id: string) => void) | undefined>(undefined);
  onPageFlipEditRef.current = onPageFlipEdit;

  // A/B loop state
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const loopARef = useRef<number | null>(null);
  const loopBRef = useRef<number | null>(null);
  const abRegionRef = useRef<ReturnType<RegionsPlugin['addRegion']> | null>(null);

  // Web Audio API refs for LUFS normalization and volume control
  const audioContextRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const volumeGainNodeRef = useRef<GainNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  // What this player sends to the speakers, for the recorder to keep as "the
  // original" beside a take. One per context, so a track switch mid-take
  // keeps feeding the same stream.
  const originalTapRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const unregisterOriginalTapRef = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    unregisterOriginalTapRef.current?.();
    unregisterOriginalTapRef.current = null;
    try { originalTapRef.current?.disconnect(); } catch { /* ignore */ }
    originalTapRef.current = null;
  }, []);

  // Volume normalization state (LUFS-based)
  const [normalizeVolume, setNormalizeVolume] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('normalizeVolume');
      return saved === 'true';
    }
    return false;
  });

  // Audio output device (persisted).
  //   "default"    = follow system setting
  //   "<deviceId>" = specific device
  const [audioOutputDeviceId, setAudioOutputDeviceIdState] = useState<string>(
    () => (typeof window !== 'undefined' ? getAudioSinkPreference() : DEFAULT_DEVICE_ID),
  );
  const audioOutputDeviceIdRef = useRef(audioOutputDeviceId);
  audioOutputDeviceIdRef.current = audioOutputDeviceId;
  // Reflect global output-device changes (picker now lives in the top nav).
  useEffect(() => {
    return subscribeToAudioSinkChanges((next) => setAudioOutputDeviceIdState(next));
  }, []);

  // Keep A/B loop refs in sync with state
  useEffect(() => { loopARef.current = loopA; }, [loopA]);
  useEffect(() => { loopBRef.current = loopB; }, [loopB]);

  const handleZoom = (newZoom: number) => {
    const clampedZoom = Math.max(1, Math.min(200, newZoom));
    zoomRef.current = clampedZoom;
    setZoom(clampedZoom);
    if (wavesurferRef.current) {
      wavesurferRef.current.zoom(clampedZoom);
    }
  };

  // Mouse wheel zoom handler with cursor-focused zooming
  const handleWheelZoom = useCallback((e: WheelEvent) => {
    e.preventDefault();

    const scrollContainer = wsScrollContainerRef.current;
    if (!scrollContainer || !wavesurferRef.current) return;

    // Get cursor position relative to scroll container
    const rect = scrollContainer.getBoundingClientRect();
    const cursorX = e.clientX - rect.left;

    // Current scroll position (from WaveSurfer's internal scroll container)
    const scrollLeft = scrollContainer.scrollLeft;

    // Position in content that cursor is pointing at
    const cursorContentPosition = scrollLeft + cursorX;

    // Calculate new zoom level using ref to avoid stale closure
    const currentZoom = zoomRef.current;
    const zoomDelta = e.deltaY > 0 ? -5 : 5;
    const newZoom = Math.max(1, Math.min(200, currentZoom + zoomDelta));

    if (newZoom === currentZoom) return; // No change

    // Calculate zoom ratio and new positions mathematically
    const zoomRatio = newZoom / currentZoom;

    // The position under cursor scales with zoom
    const newCursorContentPosition = cursorContentPosition * zoomRatio;

    // Calculate new scroll position to keep cursor position stable
    const newScrollLeft = newCursorContentPosition - cursorX;

    // Apply the new zoom
    zoomRef.current = newZoom;
    setZoom(newZoom);
    wavesurferRef.current.zoom(newZoom);

    // Apply scroll position after WaveSurfer updates - use double rAF to ensure DOM is ready
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (scrollContainer) {
          scrollContainer.scrollLeft = Math.max(0, newScrollLeft);
          setScrollLeft(Math.max(0, newScrollLeft));
        }
      });
    });
  }, []);

  const saveSpeedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveVolumeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handlePlaybackSpeed = (speed: number) => {
    const clampedSpeed = clampPlaybackSpeed(speed);
    setPlaybackSpeed(clampedSpeed);
    if (track) {
      // On a track linked to its tabs a hand-set speed lasts until reload:
      // the server keeps the slowest tab's speed and the link stays on.
      // Dispatch custom event to notify InProgressIndicator components
      window.dispatchEvent(new CustomEvent('playbackSpeedChange', {
        detail: { trackId: track.id, speed: clampedSpeed }
      }));

      // Debounced save to DB
      if (saveSpeedTimeoutRef.current) clearTimeout(saveSpeedTimeoutRef.current);
      const trackId = track.id;
      const isJamTrack = !('bookId' in track);
      // Mirror it into the parent's copy of the track straight away, for the
      // same reason as the volume above.
      onPlaybackSpeedChange?.(trackId, clampedSpeed);
      saveSpeedTimeoutRef.current = setTimeout(() => {
        const url = isJamTrack
          ? `/api/jamtracks/${trackId}`
          : `/api/tracks/${trackId}/tempo`;
        fetch(url, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ playbackSpeed: clampedSpeed }),
        }).catch(err => console.error("Failed to save playback speed:", err));
      }, 500);
    }
    if (wavesurferRef.current) {
      wavesurferRef.current.setPlaybackRate(clampedSpeed / 100, true);
    }
  };

  // LUFS normalization via Web Audio API GainNode (allows boost above 1.0)
  const TARGET_LUFS = -14;

  const applyNormGain = useCallback(() => {
    if (!gainNodeRef.current) return;
    if (!normalizeVolume || !track || track.lufs == null) {
      gainNodeRef.current.gain.value = 1.0;
      return;
    }
    const gainDB = TARGET_LUFS - track.lufs;
    // Cap boost at +6dB (2x), allow reduction down to -20dB (0.1x)
    gainNodeRef.current.gain.value = Math.min(2.0, Math.max(0.1, Math.pow(10, gainDB / 20)));
  }, [normalizeVolume, track]);

  const handleVolume = (newVolume: number) => {
    const clampedVolume = clampTrackVolume(newVolume);
    setVolume(clampedVolume);
    if (wavesurferRef.current) {
      wavesurferRef.current.setVolume(clampedVolume / 100);
    }
    // Also update the Web Audio volume gain node (handles browsers where
    // createMediaElementSource bypasses HTMLMediaElement.volume)
    if (volumeGainNodeRef.current) {
      volumeGainNodeRef.current.gain.value = clampedVolume / 100;
    }
    // Debounced save to DB
    if (track) {
      if (saveVolumeTimeoutRef.current) clearTimeout(saveVolumeTimeoutRef.current);
      const trackId = track.id;
      const isJamTrack = !('bookId' in track);
      // Mirror the new volume into the parent's copy of the track straight
      // away. The DB write below is the source of truth on the next page load,
      // but re-selecting this track before then reads client state — without
      // this it would restore the volume from the last library fetch.
      onVolumeChange?.(trackId, clampedVolume);
      saveVolumeTimeoutRef.current = setTimeout(() => {
        const url = isJamTrack
          ? `/api/jamtracks/${trackId}`
          : `/api/tracks/${trackId}/tempo`;
        fetch(url, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ volume: clampedVolume }),
        }).catch(err => console.error("Failed to save volume:", err));
      }, 500);
    }
  };

  const initWaveSurfer = useCallback(() => {
    if (!waveformRef.current || !track) return;

    if (wavesurferRef.current) {
      wavesurferRef.current.destroy();
      wavesurferRef.current = null;
    }
    // Clear any stale DOM elements left over from previous WaveSurfer instances
    waveformRef.current.innerHTML = '';

    setIsLoading(true);
    isLoadingRef.current = true;

    const regions = RegionsPlugin.create();

    const ws = WaveSurfer.create({
      container: waveformRef.current,
      waveColor: "#4b5563",
      progressColor: "#22c55e",
      cursorColor: "#ffffff",
      cursorWidth: 2,
      height: compact ? 120 : 140,
      normalize: true,
      minPxPerSec: 1,
      autoScroll: true,
      autoCenter: true,
      plugins: [regions],
    });

    regionsRef.current = regions;

    ws.on("ready", () => {
      // A destroyed instance can still finish decoding (wavesurfer 7): the
      // recording it loaded is no longer this player's.
      if (!isMountedRef.current || wavesurferRef.current !== ws) return;
      setDuration(ws.getDuration());
      setIsLoading(false);
      isLoadingRef.current = false;

      // Apply saved playback speed for this track
      const speed = track.playbackSpeed ?? 100;
      setPlaybackSpeed(speed);
      ws.setPlaybackRate(speed / 100, true);

      // Announce the loaded speed so listeners (e.g. the recorder) know it
      // without waiting for a manual speed change.
      window.dispatchEvent(new CustomEvent('playbackSpeedChange', {
        detail: { trackId: track.id, speed }
      }));

      // Apply per-track volume (default 50%)
      const vol = resolveTrackVolume(track.volume);
      setVolume(vol);
      ws.setVolume(vol / 100);

      // Set up Web Audio API GainNode for LUFS normalization
      try {
        const mediaEl = ws.getMediaElement();
        if (mediaEl && !sourceNodeRef.current) {
          if (!audioContextRef.current) {
            audioContextRef.current = new AudioContext();
          }
          const ctx = audioContextRef.current;
          if (!originalTapRef.current) {
            originalTapRef.current = ctx.createMediaStreamDestination();
            const tapStream = originalTapRef.current.stream;
            unregisterOriginalTapRef.current = registerOriginalTap({
              stream: tapStream,
              latencySeconds: () => (ctx.outputLatency || 0) + (ctx.baseLatency || 0),
            });
          }
          if (ctx.state === 'suspended') ctx.resume();
          gainNodeRef.current = ctx.createGain();
          volumeGainNodeRef.current = ctx.createGain();
          volumeGainNodeRef.current.gain.value = vol / 100;
          sourceNodeRef.current = ctx.createMediaElementSource(mediaEl);
          // Chain: source → normalization gain → volume gain → destination
          sourceNodeRef.current.connect(gainNodeRef.current);
          gainNodeRef.current.connect(volumeGainNodeRef.current);
          volumeGainNodeRef.current.connect(ctx.destination);
          volumeGainNodeRef.current.connect(originalTapRef.current);
        }
        applyNormGain();
        void applyAudioContextSink(
          audioContextRef.current,
          volumeGainNodeRef.current,
          audioOutputDeviceIdRef.current,
        );
      } catch (e) {
        console.error("Failed to set up audio normalization:", e);
      }

      track.markers.forEach((marker) => {
        const region = regions.addRegion({
          id: marker.id,
          start: marker.timestamp,
          end: marker.timestamp,
          color: "rgba(250, 204, 21, 1)",
          resize: false,
          drag: true,
        });
        if (region.element) {
          region.element.classList.add("marker-region");
        }
      });

      // Page-flip regions (purple, non-draggable)
      const currentPageFlips = pageFlipsRef.current;
      currentPageFlips.forEach((flip) => {
        const region = regions.addRegion({
          id: `__pf__${flip.id}`,
          start: flip.timestamp,
          end: flip.timestamp,
          color: "rgba(168, 85, 247, 0.4)",
          resize: false,
          drag: false,
        });
        if (region.element) {
          region.element.classList.add("page-flip-region");
        }
      });

      prevMarkerIdsRef.current = new Set(track.markers.map((m) => m.id));
      prevPageFlipIdsRef.current = new Set(currentPageFlips.map((f) => f.id));
      isInitialLoadRef.current = false;

      regions.on("region-updated", (region) => {
        // Only fire marker update for actual marker regions (not page-flips or A/B loop)
        if (!region.id.startsWith("__")) {
          onMarkerUpdate(region.id, region.start);
        }
      });

      regions.on("region-clicked", (region, e) => {
        if (region.id.startsWith("__pf__")) {
          e.stopPropagation();
          const flipId = region.id.slice("__pf__".length);
          if (onPageFlipEditRef.current) {
            onPageFlipEditRef.current(flipId);
          }
        }
        // Marker click: let WaveSurfer seek normally (no special handling needed)
      });
    });

    ws.on("timeupdate", (time) => {
      currentTimeRef.current = time;
      // Only update state if time changed by more than 50ms to reduce re-renders
      if (isMountedRef.current) {
        setCurrentTime(prevTime => Math.abs(prevTime - time) > 0.05 ? time : prevTime);
      }
    });

    ws.on("play", () => {
      console.log("[BP] ws:play event  time=", ws.getCurrentTime(), " stopMarker=", stopMarker, " loopA/B=", loopARef.current, loopBRef.current, " lastSeekPos=", lastSeekPositionRef.current);
      if (isMountedRef.current) setIsPlaying(true);
      sessionTrackerRef.current.onPlay();
    });
    ws.on("pause", () => {
      console.log("[BP] ws:pause event  time=", ws.getCurrentTime(), " stopMarker=", stopMarker, " loopA/B=", loopARef.current, loopBRef.current, " lastSeekPos=", lastSeekPositionRef.current);
      if (isMountedRef.current) setIsPlaying(false);
      sessionTrackerRef.current.onPause();
    });
    ws.on("seeking", (time) => {
      console.log("[BP] ws:seeking event  time=", time);
    });
    ws.on("finish", () => {
      sessionTrackerRef.current.onFinish();
      if (loopARef.current !== null && loopBRef.current !== null) {
        // A/B loop active: seek to A and continue playing
        ws.seekTo(loopARef.current / ws.getDuration());
        lastSeekPositionRef.current = loopARef.current;
        ws.play();
      } else if (isRepeatEnabledRef.current) {
        restartPlaybackRef.current();
      } else {
        if (isMountedRef.current) setIsPlaying(false);
      }
    });

    // Add error handler to suppress AbortErrors during cleanup
    ws.on("error", (error) => {
      // Suppress AbortError which is expected when component unmounts during load
      if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') {
        return;
      }
      console.error('WaveSurfer error:', error);
    });

    ws.load(`/api/audio/${encodeURIComponent(track.filePath)}`);

    wavesurferRef.current = ws;
    // Store WaveSurfer's internal scroll container for scroll/zoom management
    try {
      wsScrollContainerRef.current = ws.getWrapper().parentElement as HTMLElement;
    } catch {
      wsScrollContainerRef.current = null;
    }
  }, [track, compact]);

  // Listen for external playback speed changes (e.g., InProgressIndicator clear)
  useEffect(() => {
    const handleExternalSpeedChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ trackId: string; speed: number }>;
      if (track && customEvent.detail.trackId === track.id) {
        const newSpeed = customEvent.detail.speed;
        setPlaybackSpeed(newSpeed);
        if (wavesurferRef.current) {
          wavesurferRef.current.setPlaybackRate(newSpeed / 100, true);
        }
      }
    };

    window.addEventListener('playbackSpeedChange', handleExternalSpeedChange);
    return () => {
      window.removeEventListener('playbackSpeedChange', handleExternalSpeedChange);
    };
  }, [track]);

  // Add global error handler to suppress AbortErrors from audio loading
  useEffect(() => {
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (event.reason && event.reason.name === 'AbortError') {
        event.preventDefault();
      }
    };

    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  useEffect(() => {
    isMountedRef.current = true;

    if (track) {
      prevMarkerIdsRef.current = new Set();
      isInitialLoadRef.current = true;
      setStopMarker(null); // Clear stop marker when track changes
      setIsRepeatEnabled(false); // Reset repeat when track changes
      isRepeatEnabledRef.current = false;
      setLoopA(null); // Clear A/B loop when track changes
      setLoopB(null);
      abRegionRef.current = null;
      initWaveSurfer();
    }

    return () => {
      isMountedRef.current = false;

      // Disconnect audio nodes (new ones created per track)
      if (sourceNodeRef.current) {
        try { sourceNodeRef.current.disconnect(); } catch { /* ignore */ }
        sourceNodeRef.current = null;
      }
      if (gainNodeRef.current) {
        try { gainNodeRef.current.disconnect(); } catch { /* ignore */ }
        gainNodeRef.current = null;
      }
      if (volumeGainNodeRef.current) {
        try { volumeGainNodeRef.current.disconnect(); } catch { /* ignore */ }
        volumeGainNodeRef.current = null;
      }

      if (wavesurferRef.current) {
        try {
          // If still loading, don't call destroy() to prevent AbortError
          // Just remove event listeners and let the load complete in background
          if (isLoadingRef.current) {
            wavesurferRef.current.unAll();
            wavesurferRef.current = null;
            isLoadingRef.current = false;

            if (regionsRef.current) {
              regionsRef.current.destroy();
              regionsRef.current = null;
            }
            return;
          }

          // Stop playback to release audio resources
          wavesurferRef.current.stop();

          // Explicitly destroy regions plugin first
          if (regionsRef.current) {
            regionsRef.current.destroy();
            regionsRef.current = null;
          }

          // Destroy WaveSurfer instance
          wavesurferRef.current.destroy();
        } catch (error) {
          // Ignore expected errors during cleanup:
          // - AbortError from cancelling audio fetch
          // - DOM errors if elements already removed
          // Only log unexpected errors
          if (error instanceof Error && error.name !== 'AbortError') {
            console.debug('Non-critical error during WaveSurfer cleanup:', error.message);
          }
        }
        wavesurferRef.current = null;
      }
    };
  }, [track?.id]);

  // Auto-show markers bar when track has markers
  useEffect(() => {
    setShowMarkers((track?.markers?.length ?? 0) > 0);
  }, [track?.id]);

  // Wheel zoom event listener - re-run when track changes or loading completes
  useEffect(() => {
    const container = waveformContainerRef.current;
    if (!container || !track) return;

    container.addEventListener("wheel", handleWheelZoom, { passive: false });
    return () => {
      container.removeEventListener("wheel", handleWheelZoom);
    };
  }, [handleWheelZoom, track, isLoading]);

  // Sync volume with wavesurfer when volume changes
  useEffect(() => {
    if (wavesurferRef.current && !isLoading) {
      wavesurferRef.current.setVolume(volume / 100);
    }
    if (volumeGainNodeRef.current) {
      volumeGainNodeRef.current.gain.value = volume / 100;
    }
  }, [volume, isLoading]);

  // Route audio to the selected output device via AudioContext.setSinkId.
  // Re-applies on devicechange so unplug/replug of the preferred device is honored.
  useEffect(() => {
    const reapply = () => {
      void applyAudioContextSink(
        audioContextRef.current,
        volumeGainNodeRef.current,
        audioOutputDeviceId,
      );
    };
    reapply();
    const md = navigator.mediaDevices;
    md?.addEventListener?.("devicechange", reapply);
    return () => md?.removeEventListener?.("devicechange", reapply);
  }, [audioOutputDeviceId]);

  // Apply normalization gain when toggle or track changes
  useEffect(() => {
    applyNormGain();
  }, [applyNormGain]);

  // Call onTimeUpdate when time or playing state changes
  useEffect(() => {
    if (onTimeUpdate) {
      onTimeUpdate(currentTime, isPlaying);
    }
  }, [currentTime, isPlaying, onTimeUpdate]);

  // Expose seek function for external control (e.g., alphaTab click-to-seek).
  // Once per finished load — not only when the duration changes — so the
  // page knows which recording the function it holds belongs to.
  useEffect(() => {
    if (onSeekReady && wavesurferRef.current && duration > 0 && !isLoading) {
      const seekFn = (time: number, andPlay = false) => {
        const ws = wavesurferRef.current;
        if (!ws || duration <= 0) return;
        // As a marker jump does: stop first, so a start never leaves a
        // second audio instance playing.
        if (andPlay) ws.stop();
        const normalizedPosition = Math.max(0, Math.min(1, time / duration));
        ws.seekTo(normalizedPosition);
        if (andPlay) {
          lastSeekPositionRef.current = time; // Guard against false stop triggers
          ws.play();
        }
      };
      onSeekReady(seekFn);
    }
  }, [onSeekReady, duration, isLoading]);

  // Track scroll position and container width for marker labels
  // Uses WaveSurfer's internal scroll container for scroll position (since it handles zoomed waveform scrolling)
  // and the outer container for width measurement
  useEffect(() => {
    const outerContainer = waveformContainerRef.current;
    const scrollContainer = wsScrollContainerRef.current;
    if (!outerContainer) return;

    let scrollRafId: number | null = null;
    let resizeRafId: number | null = null;

    const handleScroll = () => {
      // Throttle scroll updates with requestAnimationFrame to prevent
      // excessive state updates on every scroll event
      if (scrollRafId !== null) return;
      scrollRafId = requestAnimationFrame(() => {
        const sc = wsScrollContainerRef.current;
        setScrollLeft(sc ? sc.scrollLeft : 0);
        scrollRafId = null;
      });
    };

    const handleResize = () => {
      // Throttle resize updates with requestAnimationFrame
      if (resizeRafId !== null) return;
      resizeRafId = requestAnimationFrame(() => {
        setContainerWidth(outerContainer.clientWidth);
        resizeRafId = null;
      });
    };

    // Initial measurement
    setContainerWidth(outerContainer.clientWidth);

    // Listen to WaveSurfer's internal scroll container for scroll events
    if (scrollContainer) {
      scrollContainer.addEventListener("scroll", handleScroll);
    }
    // The container, not the window: on the Jam Tracks view the pane this
    // sits in is resizable on its own, and watching the window would leave
    // the marker labels at their old offsets — visibly adrift from the lines
    // they name — until the window itself happened to change size.
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(outerContainer);

    return () => {
      if (scrollContainer) {
        scrollContainer.removeEventListener("scroll", handleScroll);
      }
      resizeObserver.disconnect();
      // Clean up any pending animation frames to prevent memory leaks
      if (scrollRafId !== null) {
        cancelAnimationFrame(scrollRafId);
      }
      if (resizeRafId !== null) {
        cancelAnimationFrame(resizeRafId);
      }
    };
  }, [track, isLoading]);

  // Stop playback when reaching stop marker
  useEffect(() => {
    // A/B loop takes priority over stop marker
    if (loopA !== null && loopB !== null) return;
    if (stopMarker === null || !isPlaying || !wavesurferRef.current || !duration) return;

    // If we just seeked, wait until currentTime reflects the seek position
    const seekPos = lastSeekPositionRef.current;
    if (seekPos !== null) {
      // Only clear the guard if currentTime is actually near where we seeked
      // This prevents stale currentTime values from triggering false stops
      if (Math.abs(currentTime - seekPos) < 1) {
        lastSeekPositionRef.current = null;
      } else {
        return; // currentTime hasn't settled to the seek position yet
      }
    }

    // Only stop if we're approaching the stop marker from before (not already past it)
    if (currentTime >= stopMarker - 0.05 && currentTime < stopMarker + 1) {
      console.log("[BP] stopMarker effect TRIGGERED  currentTime=", currentTime, " stopMarker=", stopMarker, " repeat=", isRepeatEnabledRef.current);
      if (isRepeatEnabledRef.current) {
        restartPlaybackRef.current();
      } else {
        wavesurferRef.current.stop();
        wavesurferRef.current.seekTo(stopMarker / duration);
      }
    }
  }, [isPlaying, currentTime, duration, stopMarker, loopA, loopB]);

  // A/B loop: seek back to A when playback reaches B
  useEffect(() => {
    if (loopA === null || loopB === null || !isPlaying || !wavesurferRef.current || !duration) return;

    const seekPos = lastSeekPositionRef.current;
    if (seekPos !== null) {
      if (Math.abs(currentTime - seekPos) < 1) {
        lastSeekPositionRef.current = null;
      } else {
        return;
      }
    }

    if (currentTime >= loopB - 0.05 && currentTime < loopB + 1) {
      wavesurferRef.current.seekTo(loopA / duration);
      lastSeekPositionRef.current = loopA;
    }
  }, [isPlaying, currentTime, duration, loopA, loopB]);

  // Helper to render the A/B loop region on the waveform
  const renderABRegion = useCallback(() => {
    if (!regionsRef.current) return;
    if (abRegionRef.current) {
      try { abRegionRef.current.remove(); } catch { /* already removed by clearRegions */ }
      abRegionRef.current = null;
    }
    if (loopA !== null && loopB !== null) {
      const region = regionsRef.current.addRegion({
        id: '__ab-loop__',
        start: loopA,
        end: loopB,
        color: 'rgba(59, 130, 246, 0.2)',
        drag: false,
        resize: false,
      });
      if (region.element) {
        region.element.style.borderLeft = '2px solid rgba(59, 130, 246, 0.8)';
        region.element.style.borderRight = '2px solid rgba(59, 130, 246, 0.8)';
        region.element.style.pointerEvents = 'none';
      }
      abRegionRef.current = region;
    } else if (loopA !== null) {
      const region = regionsRef.current.addRegion({
        id: '__ab-loop-a__',
        start: loopA,
        end: loopA,
        color: 'rgba(59, 130, 246, 0.8)',
        drag: false,
        resize: false,
      });
      if (region.element) {
        region.element.style.pointerEvents = 'none';
      }
      abRegionRef.current = region;
    }
  }, [loopA, loopB]);

  // Update A/B region visual when loop points change
  useEffect(() => {
    renderABRegion();
  }, [renderABRegion]);

  // Update markers on waveform when they change
  useEffect(() => {
    if (!regionsRef.current || !track || isLoading || isInitialLoadRef.current) return;

    const currentMarkerIds = new Set(track.markers.map((m) => m.id));
    const prevMarkerIds = prevMarkerIdsRef.current;

    const markersChanged =
      currentMarkerIds.size !== prevMarkerIds.size ||
      [...currentMarkerIds].some((id) => !prevMarkerIds.has(id)) ||
      [...prevMarkerIds].some((id) => !currentMarkerIds.has(id));

    if (!markersChanged) {
      return;
    }

    prevMarkerIdsRef.current = currentMarkerIds;

    regionsRef.current.clearRegions();
    track.markers.forEach((marker) => {
      const region = regionsRef.current?.addRegion({
        id: marker.id,
        start: marker.timestamp,
        end: marker.timestamp,
        color: "rgba(250, 204, 21, 1)",
        resize: false,
        drag: true,
      });
      if (region?.element) {
        region.element.classList.add("marker-region");
      }
    });
    // Re-add page-flip regions (clearRegions removed them)
    pageFlipsRef.current.forEach((flip) => {
      const region = regionsRef.current?.addRegion({
        id: `__pf__${flip.id}`,
        start: flip.timestamp,
        end: flip.timestamp,
        color: "rgba(168, 85, 247, 0.4)",
        resize: false,
        drag: false,
      });
      if (region?.element) {
        region.element.classList.add("page-flip-region");
      }
    });
    // Re-add A/B loop region (clearRegions removed it)
    renderABRegion();
  }, [track?.markers, isLoading, renderABRegion]);

  // Update page-flip regions on waveform when pageFlips prop changes
  useEffect(() => {
    if (!regionsRef.current || !track || isLoading || isInitialLoadRef.current) return;

    const currentIds = new Set(pageFlips.map((f) => f.id));
    const prevIds = prevPageFlipIdsRef.current;

    const changed =
      currentIds.size !== prevIds.size ||
      [...currentIds].some((id) => !prevIds.has(id)) ||
      [...prevIds].some((id) => !currentIds.has(id));

    if (!changed) return;

    prevPageFlipIdsRef.current = currentIds;

    // Remove existing page-flip regions
    regionsRef.current.getRegions().forEach((region) => {
      if (region.id.startsWith("__pf__")) {
        region.remove();
      }
    });
    // Add updated page-flip regions
    pageFlips.forEach((flip) => {
      const region = regionsRef.current?.addRegion({
        id: `__pf__${flip.id}`,
        start: flip.timestamp,
        end: flip.timestamp,
        color: "rgba(168, 85, 247, 0.4)",
        resize: false,
        drag: false,
      });
      if (region?.element) {
        region.element.classList.add("page-flip-region");
      }
    });
  }, [pageFlips, track, isLoading]);

  // Clicking into the score beside this player means attention has moved, so
  // stop making noise here. Paused rather than stopped: the playhead stays
  // put, and coming back resumes from the same bar. Only when a tab is
  // actually on screen — a focus left over from a song that had one must not
  // silence a song that does not.
  const focusedSidePlayer = useFocusedPlayer();
  const tabPlayerPresent = useTabPlayerPresent();
  useEffect(() => {
    if (focusedSidePlayer !== "tab" || !tabPlayerPresent) return;
    if (wavesurferRef.current?.isPlaying()) wavesurferRef.current.pause();
  }, [focusedSidePlayer, tabPlayerPresent]);

  // Folded away (a tab fills Home's panel): paused, like a video under a tab.
  // The keyboard handler reads activeRef, so Space can't start it unseen.
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
    if (!active && wavesurferRef.current?.isPlaying()) wavesurferRef.current.pause();
  }, [active]);

  const togglePlay = async () => {
    if (!wavesurferRef.current || !duration) return;

    // Check WaveSurfer's current playing state directly to avoid race conditions
    const wsPlaying = wavesurferRef.current.isPlaying();
    console.log("[BP] togglePlay  wsPlaying=", wsPlaying, " time=", wavesurferRef.current.getCurrentTime(), " isCountingIn=", isCountingIn);
    if (wsPlaying) {
      wavesurferRef.current.pause();
      return;
    }

    // Normal play - will stop at stopMarker if set
    wavesurferRef.current.play();
  };

  const restartFromBeginning = () => {
    if (!wavesurferRef.current) return;
    // Stop first to prevent multiple playback instances
    if (wavesurferRef.current.isPlaying()) {
      wavesurferRef.current.stop();
    }
    wavesurferRef.current.seekTo(0);
    wavesurferRef.current.play();
  };

  const restartPlayback = useCallback(async () => {
    if (!wavesurferRef.current || !duration || isCountingIn) return;

    // Stop first to prevent multiple playback instances
    if (wavesurferRef.current.isPlaying()) {
      wavesurferRef.current.stop();
    }

    wavesurferRef.current.seekTo(0);
    lastSeekPositionRef.current = 0;

    if (track?.tempo && track.tempo > 0) {
      const timeSignature = track.timeSignature || "4/4";
      const beats = parseInt(timeSignature.split("/")[0]) || 4;

      setIsCountingIn(true);
      setCurrentCountInBeat(0);
      setTotalCountInBeats(beats);

      await playCountIn({
        bpm: track.tempo,
        timeSignature,
        volume,
        onBeat: (beat, total) => {
          setCurrentCountInBeat(beat);
          setTotalCountInBeats(total);
        },
      });

      setIsCountingIn(false);
      setCurrentCountInBeat(0);
    }

    // Folded away during the count-in: stay paused.
    if (activeRef.current) wavesurferRef.current?.play();
  }, [duration, isCountingIn, track?.tempo, track?.timeSignature, volume]);

  // Keep refs in sync for use in WaveSurfer event callbacks
  restartPlaybackRef.current = restartPlayback;

  const toggleRepeat = useCallback(() => {
    setIsRepeatEnabled(prev => {
      const next = !prev;
      isRepeatEnabledRef.current = next;
      return next;
    });
  }, []);

  // A/B loop handlers
  const setLoopPointA = useCallback(() => {
    const time = currentTimeRef.current;
    setLoopA(time);
    if (loopBRef.current !== null && time >= loopBRef.current) {
      setLoopB(null);
    }
    lastSeekPositionRef.current = null;
  }, []);

  const setLoopPointB = useCallback(() => {
    const time = currentTimeRef.current;
    if (loopARef.current === null) return;
    if (time <= loopARef.current) return;
    setLoopB(time);
    lastSeekPositionRef.current = null;
  }, []);

  const clearLoop = useCallback(() => {
    setLoopA(null);
    setLoopB(null);
    if (abRegionRef.current) {
      try { abRegionRef.current.remove(); } catch { /* may already be removed */ }
      abRegionRef.current = null;
    }
  }, []);

  // Apply a saved loop: set A/B points; region redraws via the loopA/loopB effect.
  const applyLoop = useCallback((startTime: number, endTime: number) => {
    setLoopA(startTime);
    setLoopB(endTime);
    lastSeekPositionRef.current = null;
    setShowLoopsPanel(false);
  }, []);

  // Persist the current A/B loop under a name.
  const handleSaveLoop = useCallback((name: string) => {
    if (!track || loopARef.current === null || loopBRef.current === null) return;
    onLoopSave(track.id, name, loopARef.current, loopBRef.current);
    setShowLoopDialog(false);
  }, [track, onLoopSave]);

  // The loops panel is portaled to document.body (position: fixed) so it escapes
  // the player's overflow-hidden wrapper; track the button rect to anchor it.
  useEffect(() => {
    if (!showLoopsPanel) return;
    const update = () => {
      if (loopsButtonRef.current) setLoopsButtonRect(loopsButtonRef.current.getBoundingClientRect());
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [showLoopsPanel]);

  // Close the loops panel on outside click.
  useEffect(() => {
    if (!showLoopsPanel) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (loopsButtonRef.current?.contains(target)) return;
      if (loopsPanelRef.current?.contains(target)) return;
      setShowLoopsPanel(false);
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [showLoopsPanel]);

  const jumpToMarker = useCallback(async (timestamp: number) => {
    if (!wavesurferRef.current || !duration) return;
    console.log("[BP] jumpToMarker  timestamp=", timestamp, " duration=", duration, " tempo=", track?.tempo);

    // Clear stop marker if jumping to the marker that is currently the stop point
    setStopMarker((prev) => (prev === timestamp ? null : prev));

    // IMPORTANT: Always stop() before seeking to a marker to fully reset the audio element.
    // This prevents duplicate audio instances regardless of current play/pause state.
    wavesurferRef.current.stop();

    // If track has tempo, use beat-based count-in
    if (track?.tempo && track.tempo > 0) {
      const timeSignature = track.timeSignature || "4/4";
      const beats = parseInt(timeSignature.split("/")[0]) || 4;

      setIsCountingIn(true);
      setCurrentCountInBeat(0);
      setTotalCountInBeats(beats);

      // Seek to marker position (stopped)
      wavesurferRef.current.seekTo(timestamp / duration);
      lastSeekPositionRef.current = timestamp; // Guard against false stop triggers

      // Play count-in clicks
      await playCountIn({
        bpm: track.tempo,
        timeSignature,
        volume,
        onBeat: (beat, total) => {
          setCurrentCountInBeat(beat);
          setTotalCountInBeats(total);
        },
      });

      setIsCountingIn(false);
      setCurrentCountInBeat(0);

      // Start playback after count-in, unless folded away meanwhile.
      if (activeRef.current) wavesurferRef.current?.play();
    } else {
      // Fallback to seconds-based lead-in
      const startTime = Math.max(0, timestamp - leadIn);
      wavesurferRef.current.seekTo(startTime / duration);
      lastSeekPositionRef.current = startTime; // Guard against false stop triggers

      wavesurferRef.current.play();
    }
  }, [duration, leadIn, track?.tempo, track?.timeSignature, volume]);

  const wasPlayingBeforeMarkerDialogRef = useRef(false);

  const handleOpenMarkerDialog = useCallback(() => {
    setPendingMarkerTimestamp(currentTimeRef.current);
    const ws = wavesurferRef.current;
    wasPlayingBeforeMarkerDialogRef.current = !!ws?.isPlaying();
    if (ws?.isPlaying()) ws.pause();
    setShowMarkerDialog(true);
  }, []);

  const resumeAfterMarkerDialog = useCallback(() => {
    if (wasPlayingBeforeMarkerDialogRef.current) {
      wavesurferRef.current?.play();
      wasPlayingBeforeMarkerDialogRef.current = false;
    }
  }, []);

  const addMarker = useCallback((name: string, timestamp: number) => {
    if (!track || !name.trim()) return;
    onMarkerAdd(track.id, name.trim(), timestamp);
    setShowMarkerDialog(false);
    // Reveal the markers bar when a marker is created (e.g. the first one on a
    // track that had none and so had the bar hidden).
    setShowMarkers(true);
    resumeAfterMarkerDialog();
  }, [track, onMarkerAdd, resumeAfterMarkerDialog]);

  const handleCancelMarkerDialog = useCallback(() => {
    setShowMarkerDialog(false);
    resumeAfterMarkerDialog();
  }, [resumeAfterMarkerDialog]);

  const formatTime = useCallback((seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  }, []);

  // Keep togglePlay accessible via ref to avoid re-registering keyboard handler
  const togglePlayRef = useRef(togglePlay);
  togglePlayRef.current = togglePlay;
  const setLoopPointARef = useRef(setLoopPointA);
  setLoopPointARef.current = setLoopPointA;
  const setLoopPointBRef = useRef(setLoopPointB);
  setLoopPointBRef.current = setLoopPointB;
  const clearLoopRef = useRef(clearLoop);
  clearLoopRef.current = clearLoop;

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (!activeRef.current) return;
      // Space and the rest are not unconditionally this player's. Something
      // opened OVER the page — the tab editor — takes them outright, and a
      // Guitar Pro tab shown BESIDE this player takes them while it is the
      // one being worked in. Read live rather than subscribed: it is a
      // handful of reads per keystroke, and re-registering the handler on
      // every change buys nothing.
      if (
        keyboardOwner({
          exclusiveClaim: globalShortcutsClaimed(),
          focused: focusedPlayer(),
          tabRegistered: isPlayerRegistered("tab"),
        }) !== "audio"
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        togglePlayRef.current();
      }

      if (e.code === "KeyM" && track) {
        e.preventDefault();
        handleOpenMarkerDialog();
      }

      if (e.code === "KeyP" && track && onPageFlipAddRef.current) {
        e.preventDefault();
        onPageFlipAddRef.current(wavesurferRef.current?.getCurrentTime() ?? 0, currentPdfPageRef.current ?? 1);
      }

      if (e.code === "ArrowLeft") {
        e.preventDefault();
        if (wavesurferRef.current) {
          // Pause first to prevent multiple playback instances
          if (wavesurferRef.current.isPlaying()) {
            wavesurferRef.current.pause();
          }
          wavesurferRef.current.seekTo(0);
          wavesurferRef.current.play();
        }
      }

      // A/B loop: 'A' cycles through set A -> set B -> clear + set new A
      if (e.code === "KeyA" && track) {
        e.preventDefault();
        if (loopARef.current !== null && loopBRef.current !== null) {
          clearLoopRef.current();
          setLoopPointARef.current();
        } else if (loopARef.current !== null) {
          setLoopPointBRef.current();
        } else {
          setLoopPointARef.current();
        }
      }

      // Escape clears A/B loop
      if (e.code === "Escape" && loopARef.current !== null) {
        e.preventDefault();
        clearLoopRef.current();
      }

      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        handleVolume(Math.min(100, volumeRef.current + 5));
      }

      if (e.key === "-") {
        e.preventDefault();
        handleVolume(Math.max(0, volumeRef.current - 5));
      }

      if (e.key === "?") {
        e.preventDefault();
        setShowShortcutsHelp(prev => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [track, handleOpenMarkerDialog, handleVolume]);

  // Handle marker label click to set/clear stop marker
  const handleMarkerLabelClick = useCallback((timestamp: number) => {
    setStopMarker((prev) => (prev === timestamp ? null : timestamp));
  }, []);


  // Store callback in ref to avoid dependency issues
  const onMarkerBarStateChangeRef = useRef(onMarkerBarStateChange);
  onMarkerBarStateChangeRef.current = onMarkerBarStateChange;
  // Expose marker bar state to parent for external rendering
  useEffect(() => {
    if (onMarkerBarStateChangeRef.current) {
      onMarkerBarStateChangeRef.current({
        showMarkers,
        setShowMarkers,
        leadIn,
        setLeadIn,
        editingMarkerId,
        setEditingMarkerId,
        editingMarkerName,
        setEditingMarkerName,
        currentTime,
        jumpToMarker,
        addMarker,
        formatTime,
        isCountingIn,
        currentCountInBeat,
        totalCountInBeats,
        trackTempo: track?.tempo ?? null,
        trackTimeSignature: track?.timeSignature || "4/4",
        volume,
      });
    }
  }, [showMarkers, leadIn, editingMarkerId, editingMarkerName, jumpToMarker, addMarker, formatTime, isCountingIn, currentCountInBeat, totalCountInBeats, track?.tempo, track?.timeSignature, volume, currentTime]);

  if (!track) {
    return (
      <div className="h-full flex items-center justify-center bg-gray-800 border-t border-gray-700 text-gray-500">
        <p>Select a track to play</p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-gray-800 border-t border-gray-700 text-white">
      <KeyboardShortcutsHelp isOpen={showShortcutsHelp} onClose={() => setShowShortcutsHelp(false)} />
      {/* Main Player Section */}
      <div className="flex-1 flex flex-col px-2 sm:px-4 py-2">
          {/* Controls - Multi-row responsive layout */}
          <div className="flex flex-col gap-2 mb-2">
            {/* Row 1: Primary playback controls */}
            <div className="flex items-center justify-center gap-3 sm:gap-6 text-xs">
            {/* Restart Button */}
            <button
              onClick={restartFromBeginning}
              disabled={isLoading}
              className="w-11 h-11 sm:w-10 sm:h-10 md:w-8 md:h-8 flex items-center justify-center bg-gray-700 hover:bg-gray-600 disabled:bg-gray-600 rounded-full transition-colors flex-shrink-0"
              title="Restart from beginning"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <rect x="4" y="5" width="3" height="14" />
                <path d="M9 12l10-7v14z" />
              </svg>
            </button>

            {/* Repeat Button */}
            <button
              onClick={toggleRepeat}
              disabled={isLoading}
              className={`w-11 h-11 sm:w-10 sm:h-10 md:w-8 md:h-8 flex items-center justify-center rounded-full transition-colors shrink-0 ${
                isRepeatEnabled
                  ? "bg-green-600 hover:bg-green-700 text-white"
                  : "bg-gray-700 hover:bg-gray-600 text-gray-400"
              }`}
              title={isRepeatEnabled ? "Repeat on" : "Repeat off"}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 1l4 4-4 4" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 11V9a4 4 0 014-4h14" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 23l-4-4 4-4" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 13v2a4 4 0 01-4 4H3" />
              </svg>
            </button>

            {/* A/B Loop Button */}
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                onClick={() => {
                  if (loopA !== null && loopB !== null) {
                    clearLoop();
                  } else if (loopA !== null) {
                    setLoopPointB();
                  } else {
                    setLoopPointA();
                  }
                }}
                disabled={isLoading}
                className={`h-11 sm:h-10 md:h-8 flex items-center gap-1 px-2 sm:px-3 rounded-full text-xs font-medium transition-colors ${
                  loopA !== null && loopB !== null
                    ? "bg-blue-600 hover:bg-blue-700 text-white"
                    : loopA !== null
                    ? "bg-blue-600/50 hover:bg-blue-600/70 text-blue-200"
                    : "bg-gray-700 hover:bg-gray-600 text-gray-400"
                }`}
                title={
                  loopA !== null && loopB !== null
                    ? `Loop: ${formatTime(loopA)} - ${formatTime(loopB)} (click to clear)`
                    : loopA !== null
                    ? `A: ${formatTime(loopA)} - click to set B`
                    : "Set loop point A (keyboard: A)"
                }
              >
                <span className="font-bold">A/B</span>
                {loopA !== null && loopB !== null ? (
                  <span className="hidden sm:inline tabular-nums">{formatTime(loopA)}-{formatTime(loopB)}</span>
                ) : loopA !== null ? (
                  <span className="hidden sm:inline tabular-nums">A:{formatTime(loopA)}</span>
                ) : null}
              </button>
              {loopA !== null && (
                <button
                  onClick={clearLoop}
                  className="w-5 h-5 flex items-center justify-center text-gray-400 hover:text-red-400 transition-colors"
                  title="Clear A/B loop (Esc)"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
              {loopA !== null && loopB !== null && (
                <button
                  onClick={() => setShowLoopDialog(true)}
                  className="w-5 h-5 flex items-center justify-center text-gray-400 hover:text-blue-400 transition-colors"
                  title="Save this A/B loop"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                  </svg>
                </button>
              )}
            </div>

            {(track?.loops?.length ?? 0) > 0 && (
              <div className="flex items-center shrink-0">
                <button
                  ref={loopsButtonRef}
                  onClick={() => setShowLoopsPanel(v => !v)}
                  className="h-11 sm:h-10 md:h-8 flex items-center gap-1 px-2 sm:px-3 rounded-full text-xs font-medium bg-gray-700 hover:bg-gray-600 text-gray-300 transition-colors"
                  title="Saved loops"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                  </svg>
                  <span className="hidden sm:inline">Loops ({track?.loops?.length ?? 0})</span>
                </button>
                {showLoopsPanel && loopsButtonRect && typeof document !== "undefined" &&
                  createPortal(
                    <div
                      ref={loopsPanelRef}
                      style={{
                        position: "fixed",
                        bottom: window.innerHeight - loopsButtonRect.top + 8,
                        left: Math.max(8, Math.min(loopsButtonRect.left, window.innerWidth - 224 - 8)),
                        width: 224,
                        zIndex: 100,
                      }}
                      className="max-h-64 overflow-y-auto rounded-lg bg-gray-800 border border-gray-700 shadow-xl p-1"
                    >
                      {(track?.loops ?? []).map((loop) => (
                        <div
                          key={loop.id}
                          className="group flex items-center justify-between gap-2 px-2 py-1.5 rounded hover:bg-gray-700"
                        >
                          <button
                            onClick={() => applyLoop(loop.startTime, loop.endTime)}
                            className="flex-1 min-w-0 text-left"
                            title={`Apply loop ${loop.name}`}
                          >
                            <div className="truncate text-sm text-gray-200">{loop.name}</div>
                            <div className="text-[10px] text-gray-400 tabular-nums">
                              {formatTime(loop.startTime)}–{formatTime(loop.endTime)}
                            </div>
                          </button>
                          <button
                            onClick={() => onLoopDelete(loop.id)}
                            className="w-5 h-5 flex items-center justify-center text-gray-500 hover:text-red-400 transition-colors"
                            title="Delete loop"
                          >
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>,
                    document.body,
                  )}
              </div>
            )}

            {/* Play Button */}
            <button
              onClick={togglePlay}
              disabled={isLoading}
              className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center bg-green-600 hover:bg-green-700 disabled:bg-gray-600 rounded-full transition-colors flex-shrink-0"
            >
              {isLoading ? (
                <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : isPlaying ? (
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <rect x="6" y="4" width="4" height="16" />
                  <rect x="14" y="4" width="4" height="16" />
                </svg>
              ) : (
                <svg className="w-5 h-5 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </button>

            {/* Time Display */}
            <span className="text-xs text-gray-400 tabular-nums w-20 text-center">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          {/* Row 2: Secondary controls - Wrap on mobile */}
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-4 text-xs">
            {/* Speed */}
            <div className="flex items-center gap-1.5">
              <PlaybackSpeedControl speed={playbackSpeed} onChange={handlePlaybackSpeed} />
              {track && 'linkSpeedToTabs' in track && track.linkSpeedToTabs && (
                <span
                  title="Speed follows your slowest tab — a change lasts until you reload"
                  aria-label="Speed linked to tabs"
                  className="text-sm cursor-default select-none"
                >
                  🔗
                </span>
              )}
            </div>

            {/* Zoom - Hide on mobile */}
            <div className="hidden md:flex items-center gap-2">
              <span className="text-gray-500">Zoom:</span>
              <input
                type="range"
                min={1}
                max={100}
                value={zoom}
                onChange={(e) => handleZoom(parseFloat(e.target.value))}
                className="w-20 h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-green-500"
              />
              <span className="text-gray-500 w-8">{Math.round(zoom)}x</span>
            </div>

            {/* Volume */}
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                onClick={() => handleVolume(volume === 0 ? 100 : 0)}
                className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-white"
              >
                {volume === 0 ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                  </svg>
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                onChange={(e) => handleVolume(parseInt(e.target.value))}
                className="w-16 sm:w-20 h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-green-500"
              />
            </div>

            {/* Secondary toggles: normalize, markers, tabs — icon-only with badges */}
            <div className="flex items-center gap-1 pl-2 sm:pl-3 ml-1 sm:ml-2 border-l border-gray-700">

                {track?.lufs != null && (
                  <button
                    onClick={() => {
                      const newValue = !normalizeVolume;
                      setNormalizeVolume(newValue);
                      localStorage.setItem('normalizeVolume', newValue.toString());
                    }}
                    className={`w-7 h-7 flex items-center justify-center rounded transition-colors ${
                      normalizeVolume ? "bg-purple-600 text-white" : "text-gray-400 hover:text-white hover:bg-gray-700"
                    }`}
                    title={normalizeVolume ? "Normalize: ON" : "Normalize: OFF (click to enable)"}
                    aria-pressed={normalizeVolume}
                    aria-label="Toggle volume normalization"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 12h3l3-8 4 16 3-8h3" />
                    </svg>
                  </button>
                )}

                {/* Markers toggle */}
                <button
                  onClick={() => setShowMarkers(!showMarkers)}
                  className={`relative w-7 h-7 flex items-center justify-center rounded transition-colors ${
                    showMarkers ? "bg-yellow-600 text-white" : "text-gray-400 hover:text-white hover:bg-gray-700"
                  }`}
                  title={`Markers (${track.markers.length})`}
                  aria-pressed={showMarkers}
                  aria-label={`Toggle markers, ${track.markers.length} total`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                  </svg>
                  {track.markers.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 flex items-center justify-center rounded-full bg-yellow-500 text-[9px] font-bold text-black">
                      {track.markers.length}
                    </span>
                  )}
                </button>

                {/* Guitar Tabs: hover lists them, click opens the dialog */}
                {onTrackTabs && (
                  <TabsHoverMenu
                    rows={trackTabRows}
                    trackId={track.id}
                    onOpenList={onTrackTabs}
                    onOpenTab={onTrackTabOpen ?? (() => onTrackTabs())}
                  />
                )}
              </div>
          </div>
        </div>

          {/* Waveform - Responsive height */}
          <div className={`relative pt-6 overflow-hidden ${
          compact ? 'h-[150px]' : 'h-[170px]'
        }`}>
            {/* Marker labels - positioned above waveform */}
            {track.markers.length > 0 && duration > 0 && !isLoading && containerWidth > 0 && (
              <div className="absolute top-0 left-0 right-0 h-6 overflow-visible pointer-events-none z-10">
                {track.markers.map((marker) => {
                  // WaveSurfer scales waveform to at least fill container
                  const waveformWidth = Math.max(containerWidth, duration * zoom);
                  const pixelsPerSecond = waveformWidth / duration;
                  const markerX = marker.timestamp * pixelsPerSecond - scrollLeft;
                  // Only render if within visible bounds (with some padding)
                  if (markerX < -50 || markerX > containerWidth + 50) return null;

                  // Check if this marker is the stop marker
                  const isStopMarker = stopMarker === marker.timestamp;

                  return (
                    <div
                      key={marker.id}
                      className="absolute bottom-0 pointer-events-auto"
                      style={{ left: markerX, transform: "translateX(-50%)" }}
                    >
                      <button
                        onClick={() => handleMarkerLabelClick(marker.timestamp)}
                        className={`inline-block text-[9px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap shadow-sm cursor-pointer transition-colors ${
                          isStopMarker
                            ? "bg-red-500 hover:bg-red-400 text-white"
                            : "bg-yellow-400 hover:bg-yellow-300 text-black"
                        }`}
                      >
                        {marker.name}
                      </button>
                      <div className={`w-0 h-0 mx-auto border-l-4 border-r-4 border-t-4 border-transparent ${
                        isStopMarker ? "border-t-red-500" : "border-t-yellow-400"
                      }`} />
                    </div>
                  );
                })}
              </div>
            )}
            {/* Page-flip labels - positioned at the BOTTOM of the waveform (purple,
                subtle so they don't compete with the markers at the top) */}
            {pageFlips.length > 0 && duration > 0 && !isLoading && containerWidth > 0 && (
              <div className="absolute bottom-0 left-0 right-0 h-5 overflow-visible pointer-events-none z-10">
                {pageFlips.map((flip) => {
                  const waveformWidth = Math.max(containerWidth, duration * zoom);
                  const pixelsPerSecond = waveformWidth / duration;
                  const flipX = flip.timestamp * pixelsPerSecond - scrollLeft;
                  if (flipX < -50 || flipX > containerWidth + 50) return null;

                  return (
                    <div
                      key={flip.id}
                      className="absolute bottom-0 flex flex-col items-center pointer-events-auto"
                      style={{ left: flipX, transform: "translateX(-50%)" }}
                    >
                      {/* tick points up into the waveform */}
                      <div className="w-0 h-0 mx-auto border-l-4 border-r-4 border-b-4 border-transparent border-b-purple-500/80" />
                      <button
                        onClick={() => onPageFlipEdit?.(flip.id)}
                        className="inline-block text-[9px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap shadow-sm cursor-pointer transition-colors bg-purple-500/80 hover:bg-purple-400 text-white"
                        title={`Page flip → p${flip.pdfPage} at ${formatTime(flip.timestamp)} — click to edit / delete`}
                      >
                        →p{flip.pdfPage}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            <div
              ref={waveformContainerRef}
              className="overflow-hidden rounded bg-gray-900"
            >
              <div ref={waveformRef} className="cursor-pointer h-full" />
            </div>
            {isLoading && (
              <div className="absolute inset-0 top-5 flex items-center justify-center bg-gray-900 rounded">
                <span className="text-gray-500 text-sm">Loading...</span>
              </div>
            )}
          </div>

          {/* Markers Panel (below waveform) */}
          {showMarkers && !externalMarkersBar && (
            <div className="border-t border-gray-700 pt-2 mt-2">
              {/* Controls Row - Centered */}
              <div className="flex items-center justify-center gap-4">
                <div className="flex items-center gap-2">
                  <label className="text-xs text-gray-400">Lead-in:</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={leadIn}
                    onChange={(e) => setLeadIn(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-12 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-xs text-center focus:outline-none focus:border-green-500"
                  />
                  <span className="text-xs text-gray-500">sec</span>
                </div>

                <button
                  onClick={handleOpenMarkerDialog}
                  className="px-3 py-1 bg-green-600 hover:bg-green-700 rounded text-xs"
                >
                  Add Marker
                </button>

                {track.markers.length > 0 && (
                  <button
                    onClick={() => onMarkersClear(track.id)}
                    className="text-xs text-red-400 hover:text-red-300"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {/* Markers List - Spread across full width and centered */}
              {track.markers.length > 0 && (
                <div className="flex flex-wrap justify-evenly items-center gap-2 mt-2 w-full">
                  {[...track.markers]
                    .sort((a, b) => a.timestamp - b.timestamp)
                    .map((marker) => (
                      <div
                        key={marker.id}
                        onClick={() => {
                          if (editingMarkerId !== marker.id) jumpToMarker(marker.timestamp);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (editingMarkerId === marker.id) return;
                          // Enter activates (jump); Space is reserved for play/pause.
                          if (e.key === "Enter") {
                            e.preventDefault();
                            jumpToMarker(marker.timestamp);
                          }
                        }}
                        className="flex items-center gap-1 px-2 py-1 bg-gray-700 rounded text-xs group cursor-pointer"
                      >
                        <span className="text-green-400 font-mono">
                          {formatTime(marker.timestamp)}
                        </span>
                        {editingMarkerId === marker.id ? (
                          <input
                            type="text"
                            value={editingMarkerName}
                            onChange={(e) => setEditingMarkerName(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && editingMarkerName.trim()) {
                                onMarkerRename(marker.id, editingMarkerName.trim());
                                setEditingMarkerId(null);
                              } else if (e.key === "Escape") {
                                setEditingMarkerId(null);
                              }
                            }}
                            onBlur={() => setEditingMarkerId(null)}
                            autoFocus
                            className="w-20 px-1 bg-gray-600 rounded text-xs"
                          />
                        ) : (
                          <>
                            <span>
                              {marker.name}
                            </span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingMarkerId(marker.id);
                                setEditingMarkerName(marker.name);
                              }}
                              className="p-0.5 text-gray-500 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Edit marker name"
                            >
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                              </svg>
                            </button>
                          </>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onMarkerDelete(marker.id);
                          }}
                          className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        <MarkerNameDialog
          isOpen={showMarkerDialog}
          timestamp={pendingMarkerTimestamp}
          formatTime={formatTime}
          onSave={(name) => addMarker(name, pendingMarkerTimestamp)}
          onCancel={handleCancelMarkerDialog}
        />
        <MarkerNameDialog
          isOpen={showLoopDialog}
          timestamp={loopA ?? 0}
          formatTime={formatTime}
          onSave={(name) => handleSaveLoop(name)}
          onCancel={() => setShowLoopDialog(false)}
          title="Save loop"
          placeholder="Enter loop name..."
        />
    </div>
  );
}

export default memo(BottomPlayer);
