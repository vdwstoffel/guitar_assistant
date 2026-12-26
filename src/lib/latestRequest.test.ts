import { describe, expect, it } from "vitest";
import { createLatestRequest } from "./latestRequest";

describe("createLatestRequest", () => {
  it("lets only the newest request land", () => {
    const next = createLatestRequest();
    const a = next();
    const b = next();
    expect(a.isLatest()).toBe(false);
    expect(b.isLatest()).toBe(true);
  });

  it("keeps separate counters per gate", () => {
    const one = createLatestRequest();
    const two = createLatestRequest();
    const a = one();
    two();
    expect(a.isLatest()).toBe(true);
  });
});
