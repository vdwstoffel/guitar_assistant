'use client';

import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { ScaleType } from '@/lib/musicTheory';
import type { BackingTrack } from '@/types';
import { applySavedVolume, clampTrackVolume } from '@/lib/trackVolume';
import { songAudioUrl, songVolume, volumeSaveUrl } from '@/lib/fretboardSongs';
import { DEFAULT_VOLUME, elementToStoredVolume } from '@/lib/video/volume';
import { globalShortcutsClaimed } from '@/lib/globalShortcuts';
import { SPACE_STAYS_LOCAL } from '@/lib/playerFocus';
import MixerWaveform, { type MixerWaveformHandle } from './MixerWaveform';
import SongPicker from './SongPicker';
import AddScaleSongModal from './AddScaleSongModal';
import EditSongTagsModal from './EditSongTagsModal';

// The level a YouTube song with no saved level plays at. Kept from the old
// Songs panel, which stored one shared 0-1 float here, so songs that never had
// a level of their own don't jump.
const FALLBACK_VOLUME_KEY = 'scaleSongsVolume';

/** Read the shared fallback level (stored 0-1) as a 0-100 percentage. */
function readFallbackVolume(): number {
  try {
    const stored = localStorage.getItem(FALLBACK_VOLUME_KEY);
    if (stored === null) return DEFAULT_VOLUME;
    const asFloat = Number(stored);
    return Number.isNaN(asFloat) ? DEFAULT_VOLUME : elementToStoredVolume(asFloat);
  } catch {
    return DEFAULT_VOLUME;
  }
}

/** The fretboard's song list, or null if it couldn't be fetched. */
async function fetchSongs(): Promise<BackingTrack[] | null> {
  try {
    const res = await fetch('/api/backing-tracks');
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface FretboardMixerProps {
  root: string;
  scaleType: ScaleType;
  /** Show a key + scale on the fretboard — the group a song was picked from. */
  onSelectScale: (root: string, scaleType: ScaleType) => void;
  /** A book song's level was changed here; it is the lesson track's level too. */
  onTrackVolumeChange?: (trackId: string, volume: number) => void;
}

/**
 * The bar docked under the Fretboard screen: pick a backing track, see where
 * you are in it and jump around, set its level, and edit or remove it. Plays
 * YouTube songs and lesson tracks from books alike. Unmounting it — leaving
 * the screen, or starting the Note Trainer — stops the song.
 */
export default function FretboardMixer({ root, scaleType, onSelectScale, onTrackVolumeChange }: FretboardMixerProps) {
  const [songs, setSongs] = useState<BackingTrack[]>([]);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  // Bumped on every load so picking the same song after a failed load retries.
  const [loadToken, setLoadToken] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState({ current: 0, duration: 0 });
  // Volumes here are whole percentages (0-100), like every other volume in
  // the app; the waveform converts at the boundary.
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  // Never rendered, so reading localStorage here can't upset hydration.
  const [fallbackVolume] = useState(readFallbackVolume);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<BackingTrack | null>(null);
  const waveRef = useRef<MixerWaveformHandle>(null);

  const loadedSong = songs.find((s) => s.id === loadedId) ?? null;
  const audioUrl = loadedSong ? songAudioUrl(loadedSong) : null;

  const refetch = useCallback(() => {
    void fetchSongs().then((list) => { if (list) setSongs(list); });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchSongs().then((list) => { if (list && !cancelled) setSongs(list); });
    return () => { cancelled = true; };
  }, []);

  // --- Volume saving --------------------------------------------------------
  // Debounced because dragging fires continuously. The pending save is kept
  // with its own URL, so switching songs or leaving the screen mid-debounce
  // still saves it to the song it was set for.
  const pendingSaveRef = useRef<{ url: string; volume: number } | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushVolumeSave = useCallback((keepalive = false) => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (!pending) return;
    pendingSaveRef.current = null;
    fetch(pending.url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ volume: pending.volume }),
      keepalive,
    }).catch((err) => console.error('Failed to save backing track volume:', err));
  }, []);

  useEffect(() => () => flushVolumeSave(true), [flushVolumeSave]);

  const handleVolume = (next: number) => {
    if (!loadedSong) return;
    const clamped = clampTrackVolume(next);
    setVolume(clamped);
    // Keep the in-memory song in step so re-picking it restores this level.
    setSongs((prev) => applySavedVolume(prev, loadedSong.id, clamped));
    if (loadedSong.source === 'book' && loadedSong.trackId) {
      onTrackVolumeChange?.(loadedSong.trackId, clamped);
    }
    pendingSaveRef.current = { url: volumeSaveUrl(loadedSong), volume: clamped };
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => flushVolumeSave(), 500);
  };

  // --- Picking, playing, removing -------------------------------------------
  const handlePick = (song: BackingTrack, group: { rootNote: string; scaleType: string }) => {
    onSelectScale(group.rootNote, group.scaleType as ScaleType);
    // Already loaded: picking it from another group only moves the fretboard.
    // A newly picked song is loaded, not started — play or Space starts it.
    if (song.id === loadedId && !loadError) return;
    flushVolumeSave();
    setLoadedId(song.id);
    setLoadToken((t) => t + 1);
    setLoadError(false);
    setPlaying(false);
    setTime({ current: 0, duration: song.duration ?? 0 });
    setVolume(songVolume(song, fallbackVolume));
  };

  const unload = () => {
    setLoadedId(null);
    setLoadError(false);
    setPlaying(false);
    setTime({ current: 0, duration: 0 });
  };

  const handleRemove = async () => {
    const song = loadedSong;
    if (!song) return;
    const question = song.source === 'book'
      ? `Remove "${song.title}" from the fretboard? It stays in ${song.bookName ?? 'its book'}.`
      : `Delete "${song.title}"? Its download is removed.`;
    if (!confirm(question)) return;
    try {
      const res = await fetch(`/api/backing-tracks/${song.id}`, { method: 'DELETE' });
      if (!res.ok) return; // leave playback + list untouched on failure
    } catch {
      return;
    }
    flushVolumeSave();
    unload();
    refetch();
  };

  // Only the tags changed; keep the local copy's level, which may be newer
  // than the saved one if a volume save is still pending.
  const handleTagsSaved = (saved: BackingTrack) => {
    setSongs((prev) => prev.map((s) => (s.id === saved.id ? { ...s, tags: saved.tags } : s)));
    setEditing(null);
  };

  // Space plays and pauses, as in Lessons — but not while typing, choosing in
  // a select, or working in the picker or a dialog, and not while something
  // opened over the page has claimed the keyboard.
  const keysBlocked = pickerOpen || showAdd || editing !== null;
  const canPlay = loadedSong !== null && audioUrl !== null && !loadError;
  useEffect(() => {
    if (!canPlay || keysBlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      if (globalShortcutsClaimed()) return;
      if ((e.target as Element | null)?.closest?.(`${SPACE_STAYS_LOCAL}, select`)) return;
      e.preventDefault();
      waveRef.current?.toggle();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canPlay, keysBlocked]);

  // + (or =, its unshifted key) and - step the level by 5, as in Lessons,
  // under the same guards as Space. The volume slider is exempt from the
  // typing check, so the keys still work right after dragging it. Ctrl/Cmd
  // with them is left to the browser's zoom.
  const stepVolume = useEffectEvent((delta: number) => handleVolume(volume + delta));
  const hasSong = loadedSong !== null;
  useEffect(() => {
    if (!hasSong || keysBlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const delta = e.key === '+' || e.key === '=' ? 5 : e.key === '-' ? -5 : 0;
      if (delta === 0) return;
      if (globalShortcutsClaimed()) return;
      if ((e.target as Element | null)?.closest?.('input:not([type="range"]), textarea, select, [contenteditable]')) return;
      e.preventDefault();
      stepVolume(delta);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasSong, keysBlocked]);

  const iconButton =
    'w-8 h-8 rounded flex items-center justify-center text-amber-200/80 enabled:hover:bg-amber-900/50 disabled:opacity-30 disabled:cursor-not-allowed';

  return (
    <div
      className="shrink-0 border-t border-amber-800/40 px-4 py-2"
      style={{ background: 'hsl(23, 64%, 7%)' }}
      data-testid="fretboard-mixer"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <SongPicker
          songs={songs}
          currentRoot={root}
          currentScale={scaleType}
          loadedId={loadedId}
          onPick={handlePick}
          onAdd={() => setShowAdd(true)}
          onOpenChange={setPickerOpen}
        />

        <button
          type="button"
          onClick={() => waveRef.current?.toggle()}
          disabled={!canPlay}
          className="w-9 h-9 shrink-0 rounded-full bg-amber-600 enabled:hover:bg-amber-500 text-white text-xs flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? '❚❚' : '▶'}
        </button>

        <div className="flex-1 min-w-48 h-12">
          {canPlay ? (
            <MixerWaveform
              key={`${loadedSong.id}:${loadToken}`}
              ref={waveRef}
              url={audioUrl}
              volume={volume}
              onPlayingChange={setPlaying}
              // Re-render once a second, not on every animation frame.
              onTime={(current, duration) =>
                setTime((prev) =>
                  Math.floor(prev.current) === Math.floor(current) && prev.duration === duration
                    ? prev
                    : { current, duration }
                )
              }
              onError={() => { setLoadError(true); setPlaying(false); }}
            />
          ) : (
            <div className="h-12 flex items-center justify-center rounded bg-black/20 text-sm text-amber-200/40">
              {loadError ? "Couldn't load this song" : 'Pick a song'}
            </div>
          )}
        </div>

        <span className="shrink-0 text-xs tabular-nums text-amber-200/70">
          {formatTime(time.current)} / {formatTime(time.duration)}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-neutral-400">🔊</span>
          <input
            type="range" min={0} max={100} step={1} value={volume}
            onChange={(e) => handleVolume(Number(e.target.value))}
            disabled={!loadedSong}
            className="w-24 accent-amber-500 disabled:opacity-40"
            aria-label={loadedSong ? `Volume for ${loadedSong.title}` : 'Volume'}
          />
          <span className="text-xs text-neutral-400 w-7 text-right tabular-nums">{volume}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => loadedSong && setEditing(loadedSong)}
            disabled={!loadedSong}
            className={iconButton}
            aria-label="Edit keys & scales"
            title="Edit which keys & scales this song is listed under"
          >
            ✎
          </button>
          <button
            type="button"
            onClick={() => void handleRemove()}
            disabled={!loadedSong}
            className={`${iconButton} enabled:hover:text-rose-400`}
            aria-label="Remove from the fretboard"
            title={loadedSong?.source === 'book' ? 'Remove from the fretboard (stays in its book)' : 'Delete this song'}
          >
            ✕
          </button>
        </div>
      </div>

      <AddScaleSongModal
        isOpen={showAdd}
        onClose={() => setShowAdd(false)}
        initialRoot={root}
        initialScale={scaleType}
        onCreated={() => { setShowAdd(false); refetch(); }}
      />
      <EditSongTagsModal
        song={editing}
        defaultRoot={root}
        defaultScale={scaleType}
        onClose={() => setEditing(null)}
        onSaved={handleTagsSaved}
      />
    </div>
  );
}
