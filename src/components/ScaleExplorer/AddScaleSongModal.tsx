'use client';

import { useEffect, useMemo, useState } from 'react';
import { isValidYouTubeUrl } from '@/lib/youtube';
import type { BackingTrack, SongTag } from '@/types';
import { consumeDownloadStream, type DownloadProgressEvent } from '@/lib/downloadStream';
import DownloadProgress from './DownloadProgress';
import TagEditor from './TagEditor';

interface AddScaleSongModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (track: BackingTrack) => void;
  /** Prefill the first key + scale from the fretboard's current selection. */
  initialRoot: string;
  initialScale: string;
}

type Source = 'book' | 'youtube';

interface BookOption { id: string; name: string; authorName: string }
interface BookTrackOption { id: string; title: string; onFretboard: boolean }

function initialTags(root: string, scale: string): SongTag[] {
  return scale === 'None' ? [] : [{ rootNote: root, scaleType: scale }];
}

export default function AddScaleSongModal({
  isOpen, onClose, onCreated, initialRoot, initialScale,
}: AddScaleSongModalProps) {
  const [source, setSource] = useState<Source>('book');
  const [tags, setTags] = useState<SongTag[]>(() => initialTags(initialRoot, initialScale));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // YouTube
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [needsTitle, setNeedsTitle] = useState(false);
  const [progress, setProgress] = useState<DownloadProgressEvent | null>(null);

  // From a book
  const [books, setBooks] = useState<BookOption[] | null>(null);
  const [bookId, setBookId] = useState('');
  const [bookTracks, setBookTracks] = useState<BookTrackOption[] | null>(null);
  const [trackQuery, setTrackQuery] = useState('');
  const [trackId, setTrackId] = useState<string | null>(null);

  // Start fresh, with the fretboard's current key + scale, every time it opens.
  // The component stays mounted while closed, so state would otherwise linger.
  useEffect(() => {
    if (!isOpen) return;
    setTags(initialTags(initialRoot, initialScale));
    setError(null);
  }, [isOpen, initialRoot, initialScale]);

  useEffect(() => {
    if (!isOpen || books !== null) return;
    let cancelled = false;
    fetch('/api/backing-tracks/book-tracks')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Request failed (${res.status})`))))
      .then((body: { books: BookOption[] }) => { if (!cancelled) setBooks(body.books); })
      .catch(() => { if (!cancelled) setError('Could not load your books.'); });
    return () => { cancelled = true; };
  }, [isOpen, books]);

  useEffect(() => {
    setBookTracks(null);
    setTrackId(null);
    setTrackQuery('');
    if (!bookId) return;
    let cancelled = false;
    fetch(`/api/backing-tracks/book-tracks?bookId=${encodeURIComponent(bookId)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Request failed (${res.status})`))))
      .then((body: { tracks: BookTrackOption[] }) => { if (!cancelled) setBookTracks(body.tracks); })
      .catch(() => { if (!cancelled) setError("Could not load that book's tracks."); });
    return () => { cancelled = true; };
  }, [bookId]);

  const visibleTracks = useMemo(() => {
    const needle = trackQuery.trim().toLowerCase();
    return (bookTracks ?? []).filter((t) => !needle || t.title.toLowerCase().includes(needle));
  }, [bookTracks, trackQuery]);

  if (!isOpen) return null;

  const reset = () => {
    setUrl(''); setTitle(''); setNeedsTitle(false); setProgress(null);
    setBookId(''); setTrackId(null); setTrackQuery('');
    // Book tracks get added and become "already added"; fetch afresh next time.
    setBooks(null);
    setError(null); setSubmitting(false);
  };
  const handleClose = () => { reset(); onClose(); };
  const finish = (track: BackingTrack) => { onCreated(track); reset(); onClose(); };

  const submitBook = async () => {
    if (!trackId) { setError('Pick a track.'); return; }
    setSubmitting(true);
    try {
      const res = await fetch('/api/backing-tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId, tags }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) { finish(body as BackingTrack); return; }
      setError(body.error ?? `Request failed (${res.status}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSubmitting(false);
    }
  };

  const submitYouTube = async () => {
    if (!isValidYouTubeUrl(url)) {
      setError('Please enter a valid YouTube URL.');
      return;
    }
    setSubmitting(true);
    setProgress({ percent: 0, phase: 'downloading' });
    try {
      const res = await fetch('/api/backing-tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, title: title.trim() || undefined, tags }),
      });
      if (res.ok) {
        finish(await consumeDownloadStream(res, setProgress));
        return;
      }
      const body = await res.json().catch(() => ({}));
      if (res.status === 409) { setError(body.error ?? 'This song is already added.'); return; }
      if (res.status === 422 && body.needsTitle) {
        setNeedsTitle(true);
        setError('Could not fetch the video title. Please enter it below.');
        return;
      }
      setError(body.error ?? `Request failed (${res.status}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSubmitting(false);
      setProgress(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (tags.length === 0) { setError('Add at least one key & scale.'); return; }
    void (source === 'book' ? submitBook() : submitYouTube());
  };

  const tabClass = (tab: Source) =>
    `flex-1 px-3 py-1.5 rounded text-sm transition-colors ${
      source === tab ? 'bg-amber-600 text-white' : 'text-neutral-300 hover:bg-neutral-800'
    }`;
  const fieldClass =
    'px-3 py-2 rounded bg-neutral-800 text-white border border-neutral-700 focus:outline-none focus:border-amber-500';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" onClick={handleClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add Song"
        className="bg-neutral-900 border border-neutral-700 rounded-lg p-6 w-full max-w-lg mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-amber-100">Add Song</h2>
          <button onClick={handleClose} className="text-neutral-400 hover:text-white">×</button>
        </div>

        <div className="flex gap-1 p-1 mb-4 rounded bg-neutral-950 border border-neutral-800" role="tablist">
          <button type="button" role="tab" aria-selected={source === 'youtube'} disabled={submitting}
            onClick={() => { setSource('youtube'); setError(null); }} className={tabClass('youtube')}>
            YouTube
          </button>
          <button type="button" role="tab" aria-selected={source === 'book'} disabled={submitting}
            onClick={() => { setSource('book'); setError(null); }} className={tabClass('book')}>
            From a book
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {source === 'youtube' ? (
            <>
              <div className="flex flex-col gap-1">
                <label className="text-sm text-neutral-300">YouTube URL</label>
                <input
                  type="url" value={url} onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className={fieldClass}
                  required
                />
              </div>

              {needsTitle && (
                <div className="flex flex-col gap-1">
                  <label className="text-sm text-neutral-300">Title (required — auto-fetch failed)</label>
                  <input
                    type="text" value={title} onChange={(e) => setTitle(e.target.value)}
                    className={fieldClass}
                    required
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1">
                <label className="text-sm text-neutral-300">Book</label>
                <select value={bookId} onChange={(e) => setBookId(e.target.value)} className={fieldClass}>
                  <option value="">{books === null ? 'Loading…' : 'Choose a book'}</option>
                  {(books ?? []).map((b) => (
                    <option key={b.id} value={b.id}>{b.authorName} — {b.name}</option>
                  ))}
                </select>
              </div>

              {bookId && (
                <div className="flex flex-col gap-1">
                  <label className="text-sm text-neutral-300">Track</label>
                  <input
                    type="search" value={trackQuery} onChange={(e) => setTrackQuery(e.target.value)}
                    placeholder="Search this book's tracks…"
                    className={`${fieldClass} text-sm py-1.5`}
                  />
                  <div className="max-h-64 overflow-y-auto rounded border border-neutral-800 mt-1" role="listbox">
                    {bookTracks === null ? (
                      <p className="px-3 py-2 text-xs text-neutral-500">Loading…</p>
                    ) : visibleTracks.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-neutral-500">No matching tracks.</p>
                    ) : (
                      visibleTracks.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          role="option"
                          aria-selected={trackId === t.id}
                          disabled={t.onFretboard}
                          onClick={() => setTrackId(t.id)}
                          className={`w-full text-left px-3 py-1.5 text-sm flex justify-between gap-2 disabled:opacity-40 disabled:cursor-not-allowed ${
                            trackId === t.id ? 'bg-amber-700/50 text-white' : 'text-neutral-200 enabled:hover:bg-neutral-800'
                          }`}
                        >
                          <span className="truncate">{t.title}</span>
                          {t.onFretboard && <span className="text-xs text-neutral-500 shrink-0">already added</span>}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          <TagEditor
            tags={tags}
            onChange={setTags}
            defaultRoot={initialRoot}
            defaultScale={initialScale}
          />

          {error && <div className="text-sm text-rose-400">{error}</div>}
          {submitting && source === 'youtube' && <DownloadProgress progress={progress} />}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={handleClose} disabled={submitting}
              className="px-4 py-2 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-sm disabled:opacity-50">
              Cancel
            </button>
            <button type="submit"
              disabled={submitting || tags.length === 0 || (source === 'book' && !trackId)}
              className="px-4 py-2 rounded bg-amber-600 hover:bg-amber-700 text-white text-sm disabled:opacity-50">
              {submitting ? (source === 'youtube' ? 'Downloading…' : 'Adding…') : 'Add'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
