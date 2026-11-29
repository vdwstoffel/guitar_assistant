import { describe, it, expect } from "vitest";
import {
  parseTags,
  songAudioUrl,
  songVolume,
  sortTags,
  toBackingTrackDto,
  volumeSaveUrl,
  type BackingTrackRow,
} from "./fretboardSongs";

const ROW_BASE: BackingTrackRow = {
  id: "s1",
  youtubeUrl: "https://youtu.be/abc",
  videoId: "abc",
  title: "Heavy Metal Backing Track in Am",
  thumbnailUrl: "https://i.ytimg.com/vi/abc/hqdefault.jpg",
  audioPath: "BackingTracks/heavy-abc/heavy-abc.mp3",
  duration: 240,
  volume: 60,
  trackId: null,
  createdAt: new Date("2026-11-01T10:00:00.000Z"),
  updatedAt: new Date("2026-11-02T10:00:00.000Z"),
  tags: [
    { rootNote: "A", scaleType: "Minor Pentatonic" },
    { rootNote: "A", scaleType: "Minor" },
  ],
  track: null,
};

describe("toBackingTrackDto", () => {
  it("keeps a YouTube song's own fields", () => {
    expect(toBackingTrackDto(ROW_BASE)).toEqual({
      id: "s1",
      source: "youtube",
      title: "Heavy Metal Backing Track in Am",
      youtubeUrl: "https://youtu.be/abc",
      videoId: "abc",
      thumbnailUrl: "https://i.ytimg.com/vi/abc/hqdefault.jpg",
      audioPath: "BackingTracks/heavy-abc/heavy-abc.mp3",
      duration: 240,
      volume: 60,
      trackId: null,
      bookName: null,
      tags: [
        { rootNote: "A", scaleType: "Minor" },
        { rootNote: "A", scaleType: "Minor Pentatonic" },
      ],
      createdAt: "2026-11-01T10:00:00.000Z",
      updatedAt: "2026-11-02T10:00:00.000Z",
    });
  });

  it("takes a book song's title, audio, length and volume from its lesson track", () => {
    const dto = toBackingTrackDto({
      ...ROW_BASE,
      youtubeUrl: null,
      videoId: null,
      thumbnailUrl: null,
      audioPath: null,
      duration: null,
      volume: null,
      trackId: "t1",
      title: "old title",
      track: {
        title: "Dorian Backing II",
        filePath: "A/B/09.mp3",
        duration: 180,
        volume: 35,
        book: { name: "Guitar Scales in Context" },
      },
    });
    expect(dto).toMatchObject({
      source: "book",
      title: "Dorian Backing II",
      audioPath: "A/B/09.mp3",
      duration: 180,
      volume: 35,
      trackId: "t1",
      bookName: "Guitar Scales in Context",
    });
  });
});

describe("sortTags", () => {
  it("orders by note, then by the scale list's order", () => {
    const input = [
      { rootNote: "A", scaleType: "Minor" },
      { rootNote: "C", scaleType: "Major" },
      { rootNote: "A", scaleType: "Minor Pentatonic" },
      { rootNote: "A", scaleType: "Major" },
    ];
    expect(sortTags(input)).toEqual([
      { rootNote: "C", scaleType: "Major" },
      { rootNote: "A", scaleType: "Major" },
      { rootNote: "A", scaleType: "Minor" },
      { rootNote: "A", scaleType: "Minor Pentatonic" },
    ]);
  });

  it("leaves its input alone", () => {
    const input = [
      { rootNote: "B", scaleType: "Minor" },
      { rootNote: "C", scaleType: "Major" },
    ];
    sortTags(input);
    expect(input[0].rootNote).toBe("B");
  });
});

describe("parseTags", () => {
  it("collapses a repeated tag", () => {
    const result = parseTags([
      { rootNote: "A", scaleType: "Minor" },
      { rootNote: "A", scaleType: "Minor" },
    ]);
    expect(result).toEqual({ ok: true, tags: [{ rootNote: "A", scaleType: "Minor" }] });
  });

  it("returns the tags sorted", () => {
    const result = parseTags([
      { rootNote: "A", scaleType: "Minor Pentatonic" },
      { rootNote: "A", scaleType: "Minor" },
    ]);
    expect(result).toEqual({
      ok: true,
      tags: [
        { rootNote: "A", scaleType: "Minor" },
        { rootNote: "A", scaleType: "Minor Pentatonic" },
      ],
    });
  });

  it.each([
    ["an empty list", []],
    ["null", null],
    ["a string", "A Minor"],
    ["no scale", [{ rootNote: "A", scaleType: "None" }]],
    ["an unknown note", [{ rootNote: "H", scaleType: "Minor" }]],
    ["a scale the fretboard lacks", [{ rootNote: "A", scaleType: "Locrian" }]],
    ["a non-object entry", [{ rootNote: "A", scaleType: "Minor" }, 7]],
  ])("rejects %s", (_label, input) => {
    expect(parseTags(input).ok).toBe(false);
  });
});

describe("songAudioUrl", () => {
  it("encodes each path segment but keeps the slashes", () => {
    expect(songAudioUrl({ audioPath: "Troy Stetina/Book #1/01 Intro.mp3" })).toBe(
      "/api/audio/Troy%20Stetina/Book%20%231/01%20Intro.mp3"
    );
  });

  it("is null without audio", () => {
    expect(songAudioUrl({ audioPath: null })).toBeNull();
  });
});

describe("songVolume", () => {
  it("plays an unset book track at the lesson player's default, not the fallback", () => {
    expect(songVolume({ source: "book", volume: null }, 70)).toBe(50);
  });

  it("plays a book track at its own level", () => {
    expect(songVolume({ source: "book", volume: 30 }, 70)).toBe(30);
  });

  it("plays an unset YouTube song at the fallback", () => {
    expect(songVolume({ source: "youtube", volume: null }, 70)).toBe(70);
  });

  it("plays a YouTube song at its own level", () => {
    expect(songVolume({ source: "youtube", volume: 20 }, 70)).toBe(20);
  });
});

describe("volumeSaveUrl", () => {
  it("saves a book track's level on the lesson track", () => {
    expect(volumeSaveUrl({ source: "book", id: "b1", trackId: "t1" })).toBe("/api/tracks/t1/tempo");
  });

  it("saves a YouTube song's level on the song", () => {
    expect(volumeSaveUrl({ source: "youtube", id: "b1", trackId: null })).toBe("/api/backing-tracks/b1");
  });
});
