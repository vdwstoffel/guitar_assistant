'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { groupSongsByScale } from '@/lib/scaleSongs';
import type { BackingTrack } from '@/types';

interface SongPickerProps {
  songs: BackingTrack[];
  /** The fretboard's key + scale; its group is listed first. */
  currentRoot: string;
  currentScale: string;
  loadedId: string | null;
  /** `group` is the key + scale the song was picked from. */
  onPick: (song: BackingTrack, group: { rootNote: string; scaleType: string }) => void;
  onAdd: () => void;
  onOpenChange: (open: boolean) => void;
}

interface Row {
  key: string;
  song: BackingTrack;
  group: { rootNote: string; scaleType: string };
}

/** A YouTube song whose download is missing has nothing to play. */
const playable = (song: BackingTrack) => song.audioPath !== null;

/**
 * The mixer's song dropdown: every song, under a divider for each key + scale
 * it fits. Opens upward, since the mixer sits at the bottom of the screen.
 */
export default function SongPicker({
  songs, currentRoot, currentScale, loadedId, onPick, onAdd, onOpenChange,
}: SongPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const groups = useMemo(
    () => groupSongsByScale(songs, currentRoot, currentScale, query),
    [songs, currentRoot, currentScale, query]
  );
  const rows: Row[] = useMemo(
    () =>
      groups.flatMap((g) =>
        g.songs.map((song) => ({
          key: `${g.rootNote}|${g.scaleType}|${song.id}`,
          song,
          group: { rootNote: g.rootNote, scaleType: g.scaleType },
        }))
      ),
    [groups]
  );
  const enabledRows = rows.filter((r) => playable(r.song));
  const loadedSong = songs.find((s) => s.id === loadedId) ?? null;

  const setOpenState = (next: boolean) => {
    setOpen(next);
    onOpenChange(next);
    if (next) {
      setQuery('');
      // Start on the loaded song where it is first listed, else the top.
      const all = groupSongsByScale(songs, currentRoot, currentScale).flatMap((g) =>
        g.songs.filter(playable).map((s) => ({ key: `${g.rootNote}|${g.scaleType}|${s.id}`, id: s.id }))
      );
      setActiveKey((all.find((r) => r.id === loadedId) ?? all[0])?.key ?? null);
    }
  };

  const pick = (row: Row) => {
    setOpenState(false);
    onPick(row.song, row.group);
  };

  // Close on a click anywhere else.
  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        onOpenChange(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, activeKey]);

  const onSearchChange = (value: string) => {
    setQuery(value);
    const first = groupSongsByScale(songs, currentRoot, currentScale, value)
      .flatMap((g) => g.songs.filter(playable).map((s) => `${g.rootNote}|${g.scaleType}|${s.id}`))[0];
    setActiveKey(first ?? null);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpenState(false);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (enabledRows.length === 0) return;
      const at = enabledRows.findIndex((r) => r.key === activeKey);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const next = at === -1 ? 0 : (at + step + enabledRows.length) % enabledRows.length;
      setActiveKey(enabledRows[next].key);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const row = enabledRows.find((r) => r.key === activeKey);
      if (row) pick(row);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpenState(!open)}
        className="w-64 max-w-full flex items-center gap-2 px-3 py-2 rounded bg-amber-900/50 hover:bg-amber-800/50 border border-amber-700/50 text-left"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex-1 min-w-0 truncate text-sm">
          {loadedSong ? (
            <>
              <span className="text-amber-100">{loadedSong.title}</span>
              {loadedSong.bookName && <span className="text-amber-200/45"> · {loadedSong.bookName}</span>}
            </>
          ) : (
            <span className="text-amber-200/60">Pick a song</span>
          )}
        </span>
        <span className="text-amber-300/70 text-xs">▾</span>
      </button>

      {open && (
        <div
          className="absolute bottom-full left-0 mb-2 z-40 w-96 max-w-[calc(100vw-2rem)] max-h-[60vh] flex flex-col rounded-lg border border-amber-800/60 bg-neutral-900 shadow-2xl"
          onKeyDown={onKeyDown}
        >
          <div className="p-2 border-b border-neutral-800">
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search songs or books…"
              className="w-full px-3 py-1.5 rounded bg-neutral-800 text-white text-sm border border-neutral-700 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div ref={listRef} role="listbox" className="flex-1 min-h-0 overflow-y-auto py-1">
            {songs.length === 0 ? (
              <p className="px-3 py-2 text-xs text-amber-200/50">No songs yet.</p>
            ) : groups.length === 0 ? (
              <p className="px-3 py-2 text-xs text-amber-200/50">No matches</p>
            ) : (
              groups.map((g) => (
                <div key={`${g.rootNote}|${g.scaleType}`}>
                  <div className="flex items-center gap-2 px-3 pt-2 pb-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-400/80 whitespace-nowrap">
                      {g.rootNote} {g.scaleType}
                      {g.isCurrent && <span className="normal-case font-normal text-amber-200/50"> (on the fretboard)</span>}
                    </span>
                    <span className="flex-1 h-px bg-amber-800/40" />
                  </div>
                  {g.songs.map((song) => {
                    const key = `${g.rootNote}|${g.scaleType}|${song.id}`;
                    const enabled = playable(song);
                    const isActive = key === activeKey;
                    const isLoaded = song.id === loadedId;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="option"
                        aria-selected={isLoaded}
                        data-active={isActive}
                        disabled={!enabled}
                        onClick={() => pick({ key, song, group: { rootNote: g.rootNote, scaleType: g.scaleType } })}
                        onMouseEnter={() => enabled && setActiveKey(key)}
                        className={`w-full text-left px-3 py-1.5 text-sm flex items-baseline gap-1.5 min-w-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                          isActive ? 'bg-amber-800/40' : ''
                        } ${isLoaded ? 'text-amber-300' : 'text-amber-100'}`}
                      >
                        <span className="truncate">
                          {isLoaded && '♪ '}
                          {song.title}
                        </span>
                        {song.bookName && (
                          <span className="truncate shrink text-xs text-amber-200/45">· {song.bookName}</span>
                        )}
                        {!enabled && <span className="text-xs text-neutral-500 shrink-0">(not downloaded)</span>}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => { setOpenState(false); onAdd(); }}
            className="px-3 py-2 text-left text-sm text-amber-300 hover:bg-amber-900/40 border-t border-neutral-800"
          >
            + Add song
          </button>
        </div>
      )}
    </div>
  );
}
