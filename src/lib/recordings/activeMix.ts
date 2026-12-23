/**
 * Only one take's mix stays loaded at a time: each holds both files decoded
 * in memory (about 46 MB per minute of take) and an open AudioContext, so
 * loading another one releases the previous.
 */

let current: (() => void) | null = null;

/** Become the loaded mix; the previous one is released. Returns "let go". */
export function claimMix(release: () => void): () => void {
  if (current && current !== release) {
    const previous = current;
    current = null;
    previous();
  }
  current = release;
  return () => {
    if (current === release) current = null;
  };
}
