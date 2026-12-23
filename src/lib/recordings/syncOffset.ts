/**
 * How far a take lags the original it was played against, in whole ms.
 * Positive means the take is late (the usual case: the sound reached your
 * ears after the player sent it, and your guitar reached the recorder after
 * you played it).
 */

export const SYNC_OFFSET_LIMIT_MS = 1000;
export const SYNC_OFFSET_STEP_MS = 5;

const STORAGE_KEY = "recordingSyncOffsetMs";

function clamp(ms: number): number {
  return Math.max(-SYNC_OFFSET_LIMIT_MS, Math.min(SYNC_OFFSET_LIMIT_MS, ms));
}

/** A sync offset from a form field or JSON body, or null when it is not a number. */
export function parseSyncOffset(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
  if (!Number.isFinite(n)) return null;
  return clamp(Math.round(n));
}

/**
 * A first guess at the lag from what the browser reports (all in seconds):
 * the player's output latency and base latency, and the input's latency.
 */
export function estimateSyncOffsetMs(l: {
  outputLatency?: number;
  baseLatency?: number;
  inputLatency?: number;
}): number {
  const part = (s: number | undefined) => (typeof s === "number" && Number.isFinite(s) ? s : 0);
  const seconds = part(l.outputLatency) + part(l.baseLatency) + part(l.inputLatency);
  return clamp(Math.round(seconds * 1000));
}

/** The offset last chosen on this device — it belongs to this computer's audio setup. */
export function getDeviceSyncOffset(): number | null {
  try {
    return parseSyncOffset(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

export function setDeviceSyncOffset(ms: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(clamp(Math.round(ms))));
  } catch {
    /* private window or blocked storage: the take still keeps its own value */
  }
}
