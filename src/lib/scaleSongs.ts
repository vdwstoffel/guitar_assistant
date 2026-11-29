// How the fretboard mixer's song picker lists songs.
//
// Every song is listed under each key + scale it is tagged with, so a song that
// fits A Minor and A Minor Pentatonic shows up twice. The group matching what
// the fretboard is showing comes first, since that is usually what you want to
// play over; the rest follow in note order, then scale order.

import { compareTags } from "@/lib/fretboardSongs";
import type { SongTag } from "@/types";

export interface ScaleSongGroup<T> {
  rootNote: string;
  scaleType: string;
  /** The key + scale the fretboard is showing. */
  isCurrent: boolean;
  songs: T[];
}

export function groupSongsByScale<T extends { title: string; bookName: string | null; tags: SongTag[] }>(
  songs: T[],
  currentRoot: string,
  currentScale: string,
  query = ""
): ScaleSongGroup<T>[] {
  const needle = query.trim().toLowerCase();
  const matches = (song: T) =>
    !needle ||
    song.title.toLowerCase().includes(needle) ||
    (song.bookName?.toLowerCase().includes(needle) ?? false);

  const groups = new Map<string, ScaleSongGroup<T>>();
  for (const song of songs) {
    if (!matches(song)) continue;
    for (const tag of song.tags) {
      const key = `${tag.rootNote}|${tag.scaleType}`;
      let group = groups.get(key);
      if (!group) {
        group = {
          rootNote: tag.rootNote,
          scaleType: tag.scaleType,
          isCurrent: currentScale !== "None" && tag.rootNote === currentRoot && tag.scaleType === currentScale,
          songs: [],
        };
        groups.set(key, group);
      }
      group.songs.push(song);
    }
  }

  const byTitle = (a: T, b: T) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" });
  for (const group of groups.values()) group.songs.sort(byTitle);

  return [...groups.values()].sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || compareTags(a, b));
}
