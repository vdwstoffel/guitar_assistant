import { describe, it, expect } from "vitest";
import { waitForRunning } from "./contextReady";

/** A context that starts suspended and only advances after `startsAfter` polls. */
function fakeContext(startsAfter: number) {
  let polls = 0;
  const ctx = {
    state: "suspended" as string,
    get currentTime() {
      polls++;
      return polls > startsAfter ? polls * 0.01 : 0;
    },
    resume: async () => {
      ctx.state = "running";
    },
  };
  return ctx;
}

describe("waitForRunning", () => {
  it("resolves true once the context is running and its clock moves", async () => {
    await expect(waitForRunning(fakeContext(3), 1000, 1)).resolves.toBe(true);
  });

  it("waits for the clock to move, not just for the running state", async () => {
    const ctx = fakeContext(5);
    const done = waitForRunning(ctx, 1000, 1);
    await expect(done).resolves.toBe(true);
    // It must have kept polling past the point where state turned "running".
    expect(ctx.currentTime).toBeGreaterThan(0);
  });

  it("gives up with false when the clock never starts", async () => {
    await expect(waitForRunning(fakeContext(Infinity), 30, 1)).resolves.toBe(false);
  });
});
