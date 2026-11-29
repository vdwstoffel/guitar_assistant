'use client';

import { useState } from 'react';
import type { BackingTrack, SongTag } from '@/types';
import TagEditor from './TagEditor';

interface EditSongTagsModalProps {
  /** The song to edit; the dialog is open while this is set. */
  song: BackingTrack | null;
  /** Where the add-a-tag selects start: the fretboard's key + scale, which
   *  is usually the one you have just noticed this song fits. */
  defaultRoot: string;
  defaultScale: string;
  onClose: () => void;
  onSaved: (song: BackingTrack) => void;
}

/** Change which keys and scales a fretboard song is listed under. */
export default function EditSongTagsModal({ song, ...rest }: EditSongTagsModalProps) {
  if (!song) return null;
  // Keyed by song so each opening starts from that song's saved tags.
  return <EditSongTagsDialog key={song.id} song={song} {...rest} />;
}

function EditSongTagsDialog({
  song, defaultRoot, defaultScale, onClose, onSaved,
}: { song: BackingTrack } & Omit<EditSongTagsModalProps, 'song'>) {
  const [tags, setTags] = useState<SongTag[]>(song.tags);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/backing-tracks/${song.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tags }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) { onSaved(body as BackingTrack); return; }
      setError(body.error ?? `Request failed (${res.status}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Key & scale"
        className="bg-neutral-900 border border-neutral-700 rounded-lg p-6 w-full max-w-lg mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-amber-100">Key &amp; scale</h2>
            <p className="text-sm text-neutral-400 truncate">
              {song.title}{song.bookName && ` · ${song.bookName}`}
            </p>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-white">×</button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <TagEditor
            tags={tags}
            onChange={setTags}
            defaultRoot={defaultRoot}
            defaultScale={defaultScale}
          />

          {error && <div className="text-sm text-rose-400">{error}</div>}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} disabled={saving}
              className="px-4 py-2 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-sm disabled:opacity-50">
              Cancel
            </button>
            <button type="submit" disabled={saving || tags.length === 0}
              className="px-4 py-2 rounded bg-amber-600 hover:bg-amber-700 text-white text-sm disabled:opacity-50">
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
