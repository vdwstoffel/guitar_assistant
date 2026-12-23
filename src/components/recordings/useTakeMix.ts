"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Recording } from "@/types";
import { routeContextToSink, subscribeToAudioSinkChanges } from "@/lib/audioSink";
import { recordingAudioUrl } from "@/lib/recordings/format";
import { mixDuration, scheduleParts } from "@/lib/recordings/takeMix";
import { parseSyncOffset, setDeviceSyncOffset } from "@/lib/recordings/syncOffset";
import { claimMix } from "@/lib/recordings/activeMix";
import { createPlayGate } from "@/lib/recordings/playGate";

export type MixPart = "original" | "you";

export interface MixPartState {
  muted: boolean;
  /** 0..1 */
  volume: number;
}

export interface TakeMix {
  playing: boolean;
  /** Seconds on the original's timeline. */
  position: number;
  duration: number;
  loading: boolean;
  error: string | null;
  parts: Record<MixPart, MixPartState>;
  syncOffsetMs: number;
  play: () => Promise<void>;
  pause: () => void;
  toggle: () => void;
  seek: (t: number) => void;
  setMuted: (part: MixPart, muted: boolean) => void;
  setVolume: (part: MixPart, volume: number) => void;
  setSyncOffsetMs: (ms: number) => void;
}

const LEAD_IN = 0.05;
const SAVE_DELAY_MS = 400;

/**
 * Plays a take together with the original it was recorded against. Both
 * files are decoded and started on the same scheduled time of one
 * AudioContext, so they cannot drift; the take is shifted by its sync offset.
 * Nothing is fetched until the first play, and only one take stays loaded at
 * a time: playing another releases this one's audio (it reloads on its next
 * play).
 */
export function useTakeMix(recording: Recording): TakeMix {
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(recording.duration || 0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parts, setParts] = useState<Record<MixPart, MixPartState>>({
    original: { muted: false, volume: 1 },
    you: { muted: false, volume: 1 },
  });
  const [syncOffsetMs, setSyncState] = useState(recording.syncOffsetMs ?? 0);

  const ctxRef = useRef<AudioContext | null>(null);
  const gainsRef = useRef<Record<MixPart, GainNode> | null>(null);
  const buffersRef = useRef<Record<MixPart, AudioBuffer> | null>(null);
  const loadRef = useRef<Promise<boolean> | null>(null);
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  /** ctx.currentTime at which the mix would have been at 0. */
  const zeroAtRef = useRef(0);
  const playingRef = useRef(false);
  const positionRef = useRef(0);
  const durationRef = useRef(duration);
  const syncRef = useRef(syncOffsetMs);
  const partsRef = useRef(parts);
  const rafRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<number | null>(null);
  const disposedRef = useRef(false);
  /** Bumped by unload, so a load still in flight knows it was let go. */
  const loadGenRef = useRef(0);
  const letGoRef = useRef<(() => void) | null>(null);
  const gate = useMemo(createPlayGate, []);

  const originalPath = recording.originalPath;
  const takePath = recording.filePath;
  const recordingId = recording.id;

  const applyGains = useCallback(() => {
    const gains = gainsRef.current;
    if (!gains) return;
    for (const part of ["original", "you"] as const) {
      const p = partsRef.current[part];
      gains[part].gain.value = p.muted ? 0 : p.volume;
    }
  }, []);

  const stopSources = useCallback(() => {
    for (const src of sourcesRef.current) {
      src.onended = null;
      try {
        src.stop();
      } catch {
        /* never started */
      }
      try {
        src.disconnect();
      } catch {
        /* ignore */
      }
    }
    sourcesRef.current = [];
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const currentPosition = useCallback(() => {
    const ctx = ctxRef.current;
    if (!playingRef.current || !ctx) return positionRef.current;
    return Math.min(durationRef.current, Math.max(0, ctx.currentTime - zeroAtRef.current));
  }, []);

  const ensureLoaded = useCallback((): Promise<boolean> => {
    if (loadRef.current) return loadRef.current;
    const gen = loadGenRef.current;
    const stale = () => disposedRef.current || gen !== loadGenRef.current;
    const load = (async () => {
      setLoading(true);
      setError(null);
      let ctx: AudioContext | null = null;
      try {
        ctx = new AudioContext();
        ctxRef.current = ctx;
        const gains = { original: ctx.createGain(), you: ctx.createGain() };
        gains.original.connect(ctx.destination);
        gains.you.connect(ctx.destination);
        gainsRef.current = gains;
        applyGains();
        void routeContextToSink(ctx);
        const c = ctx;
        const decode = async (filePath: string) => {
          const res = await fetch(recordingAudioUrl(filePath));
          if (!res.ok) throw new Error(`Could not load ${filePath}`);
          return c.decodeAudioData(await res.arrayBuffer());
        };
        const [you, original] = await Promise.all([
          decode(takePath),
          originalPath ? decode(originalPath) : Promise.resolve(null),
        ]);
        if (stale()) return false;
        // A take without an original plays on its own, silence for the other part.
        const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
        buffersRef.current = { you, original: original ?? silent };
        const d = mixDuration(original?.duration ?? 0, you.duration, syncRef.current);
        durationRef.current = d;
        setDuration(d);
        return true;
      } catch (err) {
        if (stale()) return false;
        console.error("Could not load the take:", err);
        setError("Could not load this take");
        loadRef.current = null;
        if (ctxRef.current === ctx) {
          ctxRef.current = null;
          gainsRef.current = null;
        }
        if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
        return false;
      } finally {
        if (!stale()) setLoading(false);
      }
    })();
    loadRef.current = load;
    return load;
  }, [takePath, originalPath, applyGains]);

  const startAt = useCallback(
    (t: number) => {
      const ctx = ctxRef.current;
      const buffers = buffersRef.current;
      const gains = gainsRef.current;
      if (!ctx || !buffers || !gains) return;
      stopSources();
      const when = ctx.currentTime + LEAD_IN;
      const plan = scheduleParts(t, syncRef.current);
      const begin = (part: MixPart, start: { delay: number; offset: number }) => {
        const buffer = buffers[part];
        if (start.offset >= buffer.duration) return;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(gains[part]);
        src.start(when + start.delay, start.offset);
        sourcesRef.current.push(src);
      };
      begin("original", plan.original);
      begin("you", plan.take);
      zeroAtRef.current = when - t;
      playingRef.current = true;
      setPlaying(true);

      let lastShown = -1;
      const tick = () => {
        const pos = currentPosition();
        if (pos >= durationRef.current) {
          stopSources();
          playingRef.current = false;
          positionRef.current = 0;
          setPlaying(false);
          setPosition(0);
          return;
        }
        if (Math.abs(pos - lastShown) >= 0.05) {
          lastShown = pos;
          setPosition(pos);
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [stopSources, currentPosition],
  );

  /** Let go of the decoded audio and the context; the next play loads again. */
  const unload = useCallback(() => {
    gate.cancel();
    loadGenRef.current += 1;
    if (playingRef.current) positionRef.current = currentPosition();
    stopSources();
    playingRef.current = false;
    setPlaying(false);
    setLoading(false);
    setPosition(positionRef.current);
    const ctx = ctxRef.current;
    ctxRef.current = null;
    gainsRef.current = null;
    buffersRef.current = null;
    loadRef.current = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
  }, [gate, currentPosition, stopSources]);

  const play = useCallback(async () => {
    if (playingRef.current) return;
    const ticket = gate.begin();
    letGoRef.current = claimMix(unload);
    // A pause, a newer play, or another take loading while this one waited
    // cancels it.
    const stillWanted = () => !disposedRef.current && gate.isCurrent(ticket);
    if (!(await ensureLoaded()) || !stillWanted()) return;
    const ctx = ctxRef.current;
    if (ctx && ctx.state === "suspended") await ctx.resume().catch(() => {});
    if (!stillWanted()) return;
    const from = positionRef.current >= durationRef.current ? 0 : positionRef.current;
    startAt(from);
  }, [gate, unload, ensureLoaded, startAt]);

  const pause = useCallback(() => {
    gate.cancel();
    if (!playingRef.current) return;
    const pos = currentPosition();
    stopSources();
    playingRef.current = false;
    positionRef.current = pos;
    setPlaying(false);
    setPosition(pos);
  }, [gate, currentPosition, stopSources]);

  const toggle = useCallback(() => {
    if (playingRef.current) pause();
    else void play();
  }, [play, pause]);

  const seek = useCallback(
    (t: number) => {
      const clamped = Math.max(0, Math.min(durationRef.current || t, t));
      positionRef.current = clamped;
      setPosition(clamped);
      if (playingRef.current) startAt(clamped);
    },
    [startAt],
  );

  const updatePart = useCallback(
    (part: MixPart, patch: Partial<MixPartState>) => {
      const next = { ...partsRef.current, [part]: { ...partsRef.current[part], ...patch } };
      partsRef.current = next;
      setParts(next);
      applyGains();
    },
    [applyGains],
  );

  const setMuted = useCallback((part: MixPart, muted: boolean) => updatePart(part, { muted }), [updatePart]);
  const setVolume = useCallback(
    (part: MixPart, volume: number) => updatePart(part, { volume: Math.max(0, Math.min(1, volume)) }),
    [updatePart],
  );

  const flushSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const ms = pendingSaveRef.current;
    pendingSaveRef.current = null;
    if (ms === null) return;
    void fetch(`/api/recordings/${recordingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ syncOffsetMs: ms }),
      keepalive: true,
    }).catch((err) => console.error("Could not save the sync offset:", err));
  }, [recordingId]);

  const setSyncOffsetMs = useCallback(
    (raw: number) => {
      const ms = parseSyncOffset(raw);
      if (ms === null || ms === syncRef.current) return;
      const pos = currentPosition();
      syncRef.current = ms;
      setSyncState(ms);
      const buffers = buffersRef.current;
      if (buffers && originalPath) {
        const d = mixDuration(buffers.original.duration, buffers.you.duration, ms);
        durationRef.current = d;
        setDuration(d);
      }
      if (playingRef.current) startAt(pos);
      setDeviceSyncOffset(ms);
      pendingSaveRef.current = ms;
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(flushSave, SAVE_DELAY_MS);
    },
    [currentPosition, startAt, flushSave, originalPath],
  );

  useEffect(() => {
    return subscribeToAudioSinkChanges(() => {
      void routeContextToSink(ctxRef.current);
    });
  }, []);

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      letGoRef.current?.();
      letGoRef.current = null;
      stopSources();
      playingRef.current = false;
      flushSave();
      const ctx = ctxRef.current;
      ctxRef.current = null;
      gainsRef.current = null;
      buffersRef.current = null;
      loadRef.current = null;
      if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
    };
  }, [stopSources, flushSave]);

  return {
    playing,
    position,
    duration,
    loading,
    error,
    parts,
    syncOffsetMs,
    play,
    pause,
    toggle,
    seek,
    setMuted,
    setVolume,
    setSyncOffsetMs,
  };
}
