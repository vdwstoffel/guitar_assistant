import { describe, it, expect } from "vitest";
import { groupSongsByScale } from "./scaleSongs";

function song(id: string, title: string, tags: [string, string][], bookName: string | null = null) {
  return { id, title, bookName, tags: tags.map(([rootNote, scaleType]) => ({ rootNote, scaleType })) };
}

const SONGS = [
  song("rock", "Am Backing Track | Pop Rock", [["A", "Minor Pentatonic"]]),
  song("metal", "Heavy Metal Backing Track in Am", [["A", "Minor"], ["A", "Minor Pentatonic"]]),
  song("grunge", "Dark Post-Grunge Backing Track in D Minor", [["D", "Minor"]]),
  song("dorian", "9 Dorian Backing I", [["A", "Dorian"]], "Guitar Scales in Context"),
];

function shape(groups: ReturnType<typeof groupSongsByScale<(typeof SONGS)[number]>>) {
  return groups.map((g) => `${g.rootNote} ${g.scaleType}: ${g.songs.map((s) => s.id).join(",")}`);
}

describe("groupSongsByScale", () => {
  it("lists a song under every key and scale it is tagged with", () => {
    const groups = groupSongsByScale(SONGS, "C", "None");
    const holding = groups.filter((g) => g.songs.some((s) => s.id === "metal"));
    expect(holding.map((g) => `${g.rootNote} ${g.scaleType}`)).toEqual(["A Minor", "A Minor Pentatonic"]);
  });

  it("puts the fretboard's key and scale first, and marks it", () => {
    const groups = groupSongsByScale(SONGS, "A", "Minor Pentatonic");
    expect(groups[0]).toMatchObject({ rootNote: "A", scaleType: "Minor Pentatonic", isCurrent: true });
    expect(groups.slice(1).every((g) => !g.isCurrent)).toBe(true);
  });

  it("marks nothing and keeps plain order when no scale is selected", () => {
    const groups = groupSongsByScale(SONGS, "A", "None");
    expect(groups.some((g) => g.isCurrent)).toBe(false);
    expect(shape(groups)).toEqual([
      "D Minor: grunge",
      "A Minor: metal",
      "A Minor Pentatonic: rock,metal",
      "A Dorian: dorian",
    ]);
  });

  it("orders groups by note first, then by the scale list", () => {
    const groups = groupSongsByScale(
      [
        song("1", "x", [["A", "Minor"]]),
        song("2", "y", [["A", "Major"]]),
        song("3", "z", [["C", "Major"]]),
      ],
      "C",
      "None"
    );
    expect(groups.map((g) => `${g.rootNote} ${g.scaleType}`)).toEqual(["C Major", "A Major", "A Minor"]);
  });

  it("sorts songs by title, reading numbers as numbers", () => {
    const groups = groupSongsByScale(
      [
        song("ten", "10 Dorian Backing II", [["A", "Dorian"]]),
        song("two", "2 major Backing I", [["A", "Dorian"]]),
        song("three", "3 Major Backing II", [["A", "Dorian"]]),
      ],
      "C",
      "None"
    );
    expect(groups[0].songs.map((s) => s.id)).toEqual(["two", "three", "ten"]);
  });

  it("searches titles without caring about case", () => {
    expect(shape(groupSongsByScale(SONGS, "C", "None", "DORIAN"))).toEqual(["A Dorian: dorian"]);
  });

  it("searches book names too", () => {
    expect(shape(groupSongsByScale(SONGS, "C", "None", "scales in"))).toEqual(["A Dorian: dorian"]);
  });

  it("drops the current group when the search leaves it empty", () => {
    const groups = groupSongsByScale(SONGS, "A", "Minor Pentatonic", "grunge");
    expect(shape(groups)).toEqual(["D Minor: grunge"]);
  });

  it("treats a blank search as no search", () => {
    expect(groupSongsByScale(SONGS, "C", "None", "   ")).toHaveLength(4);
  });

  it("returns nothing for an empty library", () => {
    expect(groupSongsByScale([], "A", "Minor")).toEqual([]);
  });
});
