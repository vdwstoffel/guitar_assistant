/**
 * Timing for playing a take together with the original it was recorded
 * against. The mix runs on the original's timeline; the take's own time is
 * `t + syncOffsetMs / 1000`.
 */

export interface PartStart {
  /** Seconds to wait before this part starts. */
  delay: number;
  /** Where in the part's own file to start, in seconds (never negative). */
  offset: number;
}

export function scheduleParts(
  t: number,
  syncOffsetMs: number,
): { original: PartStart; take: PartStart } {
  const takeTime = t + syncOffsetMs / 1000;
  return {
    original: { delay: 0, offset: t },
    take: takeTime < 0 ? { delay: -takeTime, offset: 0 } : { delay: 0, offset: takeTime },
  };
}

/** How long the mix runs, in seconds of the original's timeline. */
export function mixDuration(originalDur: number, takeDur: number, syncOffsetMs: number): number {
  return Math.max(originalDur, takeDur - syncOffsetMs / 1000);
}

/** Whether a block of samples holds anything above (near-)silence. */
export function hasSignal(samples: Float32Array, threshold = 0.001): boolean {
  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i]) > threshold) return true;
  }
  return false;
}

/** The original's file name next to its take: `x.webm` → `x.original.webm`. */
export function originalFileName(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  if (dot <= 0) return `${fileName}.original`;
  return `${fileName.slice(0, dot)}.original${fileName.slice(dot)}`;
}
