import { describe, expect, it } from "vitest";
import { uploadedVideoFields, videoNumberFromFilename, videoTitleFromFilename } from "./videoFilename";

describe("videoNumberFromFilename", () => {
  it("reads the leading number", () => {
    expect(videoNumberFromFilename("001 - Power Chords 1.mp4")).toBe(1);
    expect(videoNumberFromFilename("6.mp4")).toBe(6);
    expect(videoNumberFromFilename("05_Lesson.mov")).toBe(5);
  });

  it("is null without a leading number", () => {
    expect(videoNumberFromFilename("Intro.mp4")).toBeNull();
    expect(videoNumberFromFilename("Lesson 3.mp4")).toBeNull();
  });
});

describe("videoTitleFromFilename", () => {
  it("drops the number, separator and extension", () => {
    expect(videoTitleFromFilename("001 - Power Chords 1.mp4")).toBe("Power Chords 1");
    expect(videoTitleFromFilename("05_Lesson.mov")).toBe("Lesson");
  });

  it("keeps the bare name when nothing else is left", () => {
    expect(videoTitleFromFilename("6.mp4")).toBe("6");
    expect(videoTitleFromFilename("001 - 01.mp4")).toBe("01");
    expect(videoTitleFromFilename("Intro.mp4")).toBe("Intro");
  });
});

describe("uploadedVideoFields", () => {
  it("places a numbered video by its number, as the library scan does", () => {
    expect(uploadedVideoFields("012 - Tapping.mp4", 40)).toEqual({ title: "Tapping", trackNumber: 12, sortOrder: 12 });
  });

  it("puts an unnumbered video after the book's last one", () => {
    expect(uploadedVideoFields("Outro.mp4", 40)).toEqual({ title: "Outro", trackNumber: null, sortOrder: 41 });
    expect(uploadedVideoFields("Outro.mp4", null)).toEqual({ title: "Outro", trackNumber: null, sortOrder: 0 });
  });
});
