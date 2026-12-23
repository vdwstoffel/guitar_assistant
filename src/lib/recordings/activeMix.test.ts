import { describe, it, expect } from "vitest";
import { claimMix } from "./activeMix";

describe("claimMix", () => {
  it("releases the previously loaded mix when another one claims", () => {
    const released: string[] = [];
    claimMix(() => released.push("a"));
    claimMix(() => released.push("b"));
    expect(released).toEqual(["a"]);
  });

  it("does not release a mix that claims again", () => {
    const released: string[] = [];
    const release = () => released.push("a");
    claimMix(release);
    claimMix(release);
    expect(released).toEqual([]);
  });

  it("forgets a mix that let go itself, so it is not released later", () => {
    const released: string[] = [];
    const letGo = claimMix(() => released.push("a"));
    letGo();
    claimMix(() => released.push("b"));
    expect(released).toEqual([]);
  });
});
