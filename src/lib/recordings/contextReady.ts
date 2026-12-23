interface StartableContext {
  state: string;
  currentTime: number;
  resume(): Promise<void>;
}

/**
 * Resume a context and wait until its clock is actually moving: a new
 * AudioContext reports "running" before its output device has opened, and
 * anything recorded from it before then would start late.
 * Resolves false when the clock has not started within `timeoutMs`.
 */
export async function waitForRunning(
  ctx: StartableContext,
  timeoutMs = 2000,
  pollMs = 10,
): Promise<boolean> {
  await ctx.resume().catch(() => {});
  const deadline = Date.now() + timeoutMs;
  const start = ctx.currentTime;
  while (Date.now() < deadline) {
    if (ctx.state === "running" && ctx.currentTime > start) return true;
    await new Promise((r) => setTimeout(r, pollMs));
  }
  return false;
}
