import { describe, expect, it } from "vitest";
import { isPlayedToday } from "./relativeDate";

describe("isPlayedToday", () => {
  it("is false for never played, true for now, false for yesterday", () => {
    expect(isPlayedToday(null)).toBe(false);
    expect(isPlayedToday(new Date().toISOString())).toBe(true);
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    expect(isPlayedToday(yesterday.toISOString())).toBe(false);
  });
});
