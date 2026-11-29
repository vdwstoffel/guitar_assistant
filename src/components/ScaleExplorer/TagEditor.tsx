'use client';

import { useState } from 'react';
import { NOTES, SCALE_FORMULAS } from '@/lib/musicTheory';
import { sortTags } from '@/lib/fretboardSongs';
import type { SongTag } from '@/types';

const SCALE_OPTIONS = Object.keys(SCALE_FORMULAS).filter((s) => s !== 'None');

interface TagEditorProps {
  tags: SongTag[];
  onChange: (tags: SongTag[]) => void;
  /** Where the key/scale selects start: the fretboard's current choice. */
  defaultRoot: string;
  defaultScale: string;
}

/** The keys and scales a song fits, as removable chips plus an "add" row. */
export default function TagEditor({ tags, onChange, defaultRoot, defaultScale }: TagEditorProps) {
  const [root, setRoot] = useState(defaultRoot);
  const [scale, setScale] = useState(defaultScale === 'None' ? SCALE_OPTIONS[0] : defaultScale);

  const same = (a: SongTag, b: SongTag) => a.rootNote === b.rootNote && a.scaleType === b.scaleType;

  const add = () => {
    const tag = { rootNote: root, scaleType: scale };
    if (tags.some((t) => same(t, tag))) return;
    onChange(sortTags([...tags, tag]));
  };

  // A song always fits at least one key + scale, so the last chip stays.
  const remove = (tag: SongTag) => {
    if (tags.length <= 1) return;
    onChange(tags.filter((t) => !same(t, tag)));
  };

  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm text-neutral-300">Fits these keys &amp; scales</label>
      <div className="flex flex-wrap gap-1.5 min-h-7">
        {tags.length === 0 && (
          <span className="text-xs text-neutral-500 self-center">None yet. Add at least one below.</span>
        )}
        {sortTags(tags).map((tag) => (
          <span
            key={`${tag.rootNote}|${tag.scaleType}`}
            className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full text-xs bg-amber-800/40 text-amber-200 border border-amber-700/40"
          >
            {tag.rootNote} {tag.scaleType}
            <button
              type="button"
              onClick={() => remove(tag)}
              disabled={tags.length <= 1}
              className="w-4 h-4 rounded-full leading-none text-amber-300/70 enabled:hover:text-rose-300 enabled:hover:bg-black/30 disabled:opacity-30 disabled:cursor-not-allowed"
              aria-label={`Remove ${tag.rootNote} ${tag.scaleType}`}
              title={tags.length <= 1 ? 'A song needs at least one key & scale' : undefined}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <select
          value={root}
          onChange={(e) => setRoot(e.target.value)}
          aria-label="Key"
          className="px-2 py-1.5 rounded bg-neutral-800 text-white text-sm border border-neutral-700 focus:outline-none focus:border-amber-500"
        >
          {NOTES.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <select
          value={scale}
          onChange={(e) => setScale(e.target.value)}
          aria-label="Scale"
          className="flex-1 px-2 py-1.5 rounded bg-neutral-800 text-white text-sm border border-neutral-700 focus:outline-none focus:border-amber-500"
        >
          {SCALE_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button
          type="button"
          onClick={add}
          className="px-3 py-1.5 rounded bg-amber-800/60 hover:bg-amber-700/60 text-amber-100 text-sm"
        >
          + Add
        </button>
      </div>
    </div>
  );
}
