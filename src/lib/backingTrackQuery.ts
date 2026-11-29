// What every backing-tracks route reads with a song, so all of them can hand
// the row to toBackingTrackDto.
export const BACKING_TRACK_INCLUDE = {
  tags: { select: { rootNote: true, scaleType: true } },
  track: {
    select: {
      title: true,
      filePath: true,
      duration: true,
      volume: true,
      book: { select: { name: true } },
    },
  },
} as const;
