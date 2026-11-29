'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import WaveSurfer from 'wavesurfer.js';
import { routeMediaElementToSink, subscribeToAudioSinkChanges } from '@/lib/audioSink';
import { storedToElementVolume } from '@/lib/video/volume';

export interface MixerWaveformHandle {
  toggle: () => void;
  pause: () => void;
}

interface MixerWaveformProps {
  url: string;
  /** Whole percentage 0-100. */
  volume: number;
  onPlayingChange: (playing: boolean) => void;
  onTime: (current: number, duration: number) => void;
  onError: () => void;
}

/**
 * The fretboard mixer's waveform: shows where you are in the song, and a click
 * or drag jumps there. One instance per song — the mixer keys it by song id,
 * so switching songs destroys the old player before the new one loads, and two
 * songs can never play at once.
 */
const MixerWaveform = forwardRef<MixerWaveformHandle, MixerWaveformProps>(
  ({ url, volume, onPlayingChange, onTime, onError }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const wsRef = useRef<WaveSurfer | null>(null);

    // Callbacks and settings change identity on every parent render. Keep the
    // latest in a ref so the WaveSurfer effect doesn't tear down/recreate on
    // each render — which would destroy the instance mid-playback.
    const latestRef = useRef({ volume, onPlayingChange, onTime, onError });
    useEffect(() => {
      latestRef.current = { volume, onPlayingChange, onTime, onError };
    });

    useEffect(() => {
      if (!containerRef.current) return;

      const ws = WaveSurfer.create({
        container: containerRef.current,
        url,
        height: 48,
        normalize: true,
        dragToSeek: true,
        barWidth: 2,
        barGap: 1,
        barRadius: 2,
        waveColor: '#78350f',
        progressColor: '#f59e0b',
        cursorColor: '#fbbf24',
      });
      wsRef.current = ws;

      // A destroyed player can still fire: its cancelled download rejects as
      // an 'error', and a decode already under way ends in 'ready'. Switching
      // songs quickly would then flag the new song as unloadable, or put the
      // old song's length in the time display. Nothing from it may reach the mixer.
      let disposed = false;
      const live = <A extends unknown[]>(handler: (...args: A) => void) =>
        (...args: A) => { if (!disposed) handler(...args); };

      ws.on('ready', live((duration: number) => {
        void routeMediaElementToSink(ws.getMediaElement());
        ws.setVolume(storedToElementVolume(latestRef.current.volume));
        latestRef.current.onTime(0, duration);
      }));
      ws.on('timeupdate', live((time: number) => latestRef.current.onTime(time, ws.getDuration())));
      ws.on('play', live(() => latestRef.current.onPlayingChange(true)));
      ws.on('pause', live(() => latestRef.current.onPlayingChange(false)));
      // Stay loaded at the end, back at the start, ready to go again.
      ws.on('finish', live(() => {
        ws.setTime(0);
        latestRef.current.onPlayingChange(false);
      }));
      ws.on('error', live(() => latestRef.current.onError()));

      const unsubscribeSink = subscribeToAudioSinkChanges(() => {
        void routeMediaElementToSink(ws.getMediaElement());
      });

      return () => {
        disposed = true;
        unsubscribeSink();
        try {
          ws.destroy();
        } catch {
          /* ignore */
        }
        wsRef.current = null;
      };
    }, [url]);

    useEffect(() => {
      wsRef.current?.setVolume(storedToElementVolume(volume));
    }, [volume]);

    useImperativeHandle(ref, () => ({
      toggle: () => {
        const ws = wsRef.current;
        if (!ws) return;
        if (ws.isPlaying()) ws.pause();
        else ws.play().catch(() => { /* ignore */ });
      },
      pause: () => wsRef.current?.pause(),
    }));

    return <div ref={containerRef} className="w-full h-12" />;
  }
);

MixerWaveform.displayName = 'MixerWaveform';
export default MixerWaveform;
