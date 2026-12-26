import { describe, expect, it } from "vitest";
import { formatBookContents } from "./formatting";

describe("formatBookContents", () => {
  it("lists tracks and videos as before", () => {
    expect(formatBookContents(14, 0, "x.pdf")).toBe("14 tracks");
    expect(formatBookContents(1, 2, null)).toBe("1 track · 2 videos");
    expect(formatBookContents(0, 0, "x.pdf")).toBe("PDF only");
    expect(formatBookContents(0, 0, null)).toBe("0 tracks");
  });

  it("puts a tab book's tab count first", () => {
    expect(formatBookContents(14, 0, "x.pdf", 202)).toBe("202 tabs · 14 tracks");
    expect(formatBookContents(1, 0, null, 1)).toBe("1 tab · 1 track");
  });

  it("ignores a null tab count", () => {
    expect(formatBookContents(14, 0, null, null)).toBe("14 tracks");
  });
});
