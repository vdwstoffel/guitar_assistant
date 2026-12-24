import { describe, expect, it } from "vitest";
import type { BookVideo, Track } from "@/types";
import {
  isVideoOwner,
  speedLinkApiPath,
  tabOwnerTempo,
  tabOwnerTitle,
  tabsApiPath,
  validateTabOwner,
} from "./tabOwner";

describe("validateTabOwner", () => {
  it("accepts a tab on a lesson track", () => {
    expect(validateTabOwner({ trackId: "t", bookVideoId: null })).toBeNull();
  });

  it("accepts a tab on a lesson video", () => {
    expect(validateTabOwner({ trackId: null, bookVideoId: "v" })).toBeNull();
  });

  it("refuses a tab on both", () => {
    expect(validateTabOwner({ trackId: "t", bookVideoId: "v" })).toMatch(/one/);
  });

  it("refuses a tab on neither", () => {
    expect(validateTabOwner({})).toMatch(/one/);
  });

  it("treats an empty string as no owner", () => {
    expect(validateTabOwner({ trackId: "", bookVideoId: "v" })).toBeNull();
  });
});

const TRACK = {
  id: "t1", title: "Example 2g", bookId: "b1", tempo: 97, tabs: [],
} as unknown as Track;
const VIDEO = {
  id: "v1", bookId: "b1", title: "12 Bar Blues", filename: "014 - 12 Bar Blues.mp4",
} as unknown as BookVideo;

describe("isVideoOwner", () => {
  it("tells a lesson video from a lesson track", () => {
    expect(isVideoOwner(VIDEO)).toBe(true);
    expect(isVideoOwner(TRACK)).toBe(false);
  });
});

describe("tabOwnerTitle", () => {
  it("uses a track's title", () => {
    expect(tabOwnerTitle(TRACK)).toBe("Example 2g");
  });

  it("uses a video's title, or its file name when it has none", () => {
    expect(tabOwnerTitle(VIDEO)).toBe("12 Bar Blues");
    expect(tabOwnerTitle({ ...VIDEO, title: null })).toBe("014 - 12 Bar Blues.mp4");
  });
});

describe("tabOwnerTempo", () => {
  it("starts a new tab at the track's tempo, else 120", () => {
    expect(tabOwnerTempo(TRACK)).toBe(97);
    expect(tabOwnerTempo({ ...TRACK, tempo: null })).toBe(120);
  });

  it("starts a video's new tab at 120: a video has no tempo", () => {
    expect(tabOwnerTempo(VIDEO)).toBe(120);
  });
});

describe("api paths", () => {
  it("points a track's tabs and link at the track routes", () => {
    expect(tabsApiPath(TRACK)).toBe("/api/tracks/t1/tabs");
    expect(speedLinkApiPath(TRACK)).toBe("/api/tracks/t1/tempo");
  });

  it("points a video's tabs and link at the book's video routes", () => {
    expect(tabsApiPath(VIDEO)).toBe("/api/books/b1/videos/v1/tabs");
    expect(speedLinkApiPath(VIDEO)).toBe("/api/books/b1/videos/v1");
  });
});
