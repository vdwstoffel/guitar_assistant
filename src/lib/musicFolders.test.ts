import { describe, it, expect } from "vitest";
import { isAuthorFolder } from "./musicFolders";
import { BACKING_TRACKS_FOLDER } from "./backingTrackAudio";
import { GP_FOLDER } from "./gp/importGpBytes";

describe("isAuthorFolder", () => {
  it("accepts an ordinary author folder", () => {
    expect(isAuthorFolder("Chris Brooks")).toBe(true);
  });

  // The fretboard's YouTube backing tracks were scanned in as Lessons books,
  // and the scan then renamed their mp3s out from under BackingTrack.audioPath.
  it("rejects the fretboard's backing-track folder", () => {
    expect(isAuthorFolder(BACKING_TRACKS_FOLDER)).toBe(false);
  });

  it("rejects the Guitar Pro folder", () => {
    expect(isAuthorFolder(GP_FOLDER)).toBe(false);
  });

  it.each(["JamTracks", "Riffs", "Videos", "Recordings"])(
    "rejects the app-owned %s folder",
    (name) => {
      expect(isAuthorFolder(name)).toBe(false);
    },
  );
});
