import { describe, it, expect, afterEach } from "vitest";
import {
  registerOriginalTap,
  getOriginalTap,
  subscribeOriginalTap,
  type OriginalTap,
} from "./originalTap";

const fakeTap = (): OriginalTap => ({
  stream: {} as MediaStream,
  latencySeconds: () => 0.02,
});

let cleanups: Array<() => void> = [];
afterEach(() => {
  cleanups.forEach((c) => c());
  cleanups = [];
});

describe("original tap registry", () => {
  it("makes a registered tap current and tells subscribers", () => {
    const heard: Array<OriginalTap | null> = [];
    cleanups.push(subscribeOriginalTap((t) => heard.push(t)));
    const tap = fakeTap();
    cleanups.push(registerOriginalTap(tap));
    expect(getOriginalTap()).toBe(tap);
    expect(heard).toEqual([tap]);
  });

  it("lets a newer player replace the tap, and the old one's unregister leaves it alone", () => {
    const first = fakeTap();
    const second = fakeTap();
    const unregisterFirst = registerOriginalTap(first);
    cleanups.push(registerOriginalTap(second));
    unregisterFirst();
    expect(getOriginalTap()).toBe(second);
  });

  it("clears the tap when its own player unregisters", () => {
    const heard: Array<OriginalTap | null> = [];
    const unregister = registerOriginalTap(fakeTap());
    cleanups.push(subscribeOriginalTap((t) => heard.push(t)));
    unregister();
    expect(getOriginalTap()).toBeNull();
    expect(heard).toEqual([null]);
  });
});
