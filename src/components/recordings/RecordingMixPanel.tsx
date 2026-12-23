"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { Recording } from "@/types";
import RecordingWaveform, { type RecordingWaveformHandle } from "../RecordingWaveform";
import MixPartToggle from "./MixPartToggle";
import { useTakeMix, type MixPart, type TakeMix } from "./useTakeMix";
import { recordingAudioUrl } from "@/lib/recordings/format";
import { SYNC_OFFSET_STEP_MS } from "@/lib/recordings/syncOffset";

interface Props {
  recording: Recording;
  onPlay?: () => void;
  onPause?: () => void;
}

function PartControl({ mix, part, label }: { mix: TakeMix; part: MixPart; label: string }) {
  const state = mix.parts[part];
  return (
    <div className="flex items-center gap-2 min-w-0">
      <MixPartToggle label={label} muted={state.muted} onToggle={() => mix.setMuted(part, !state.muted)} />
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(state.volume * 100)}
        onChange={(e) => mix.setVolume(part, Number(e.target.value) / 100)}
        className="w-24 sm:w-28 accent-blue-500"
        aria-label={`${label} volume`}
        title={`${label} volume ${Math.round(state.volume * 100)}%`}
      />
    </div>
  );
}

/**
 * A take recorded with its original, on the Recordings page: the take's
 * waveform (click to seek), a mute and volume for each part, and the sync
 * nudge. Exposes the same play/pause handle as RecordingWaveform so the
 * list's play button drives it the same way.
 */
const RecordingMixPanel = forwardRef<RecordingWaveformHandle, Props>(({ recording, onPlay, onPause }, ref) => {
  const mix = useTakeMix(recording);
  const { play, pause, playing } = mix;
  const playingRef = useRef(false);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useImperativeHandle(
    ref,
    () => ({
      play: () => void play(),
      pause,
      isPlaying: () => playingRef.current,
    }),
    [play, pause],
  );

  const callbacksRef = useRef({ onPlay, onPause });
  useEffect(() => {
    callbacksRef.current = { onPlay, onPause };
  });
  const wasPlayingRef = useRef(false);
  useEffect(() => {
    if (mix.playing === wasPlayingRef.current) return;
    wasPlayingRef.current = mix.playing;
    if (mix.playing) callbacksRef.current.onPlay?.();
    else callbacksRef.current.onPause?.();
  }, [mix.playing]);

  const lag = mix.syncOffsetMs / 1000;

  return (
    <div className="flex flex-col gap-2">
      <RecordingWaveform
        audioUrl={recordingAudioUrl(recording.filePath)}
        position={Math.max(0, mix.position + lag)}
        onSeek={(t) => mix.seek(t - lag)}
      />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <PartControl mix={mix} part="original" label="Original" />
        <PartControl mix={mix} part="you" label="You" />
        <div
          className="flex items-center gap-1.5 text-gray-300"
          title="Shift your playing against the original. Raise it when you sound late, lower it when you sound early. New takes on this computer start from the value you set."
        >
          <span className="text-xs text-gray-400">Sync</span>
          <button
            type="button"
            onClick={() => mix.setSyncOffsetMs(mix.syncOffsetMs - SYNC_OFFSET_STEP_MS)}
            className="w-6 h-6 rounded bg-gray-700 hover:bg-gray-600 text-gray-200"
            aria-label="Sync: move your take later"
          >
            −
          </button>
          <span className="tabular-nums text-xs min-w-[4.5rem] text-center">
            {mix.syncOffsetMs > 0 ? "+" : ""}
            {mix.syncOffsetMs} ms
          </span>
          <button
            type="button"
            onClick={() => mix.setSyncOffsetMs(mix.syncOffsetMs + SYNC_OFFSET_STEP_MS)}
            className="w-6 h-6 rounded bg-gray-700 hover:bg-gray-600 text-gray-200"
            aria-label="Sync: move your take earlier"
          >
            +
          </button>
        </div>
        {(mix.loading || mix.error) && (
          <span className={`text-xs ${mix.error ? "text-red-400" : "text-gray-400"}`}>
            {mix.error ?? "Loading…"}
          </span>
        )}
      </div>
    </div>
  );
});

RecordingMixPanel.displayName = "RecordingMixPanel";
export default RecordingMixPanel;
