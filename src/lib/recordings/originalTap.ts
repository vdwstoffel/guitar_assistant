/**
 * Where the recorder finds "the original": the main player publishes a live
 * stream of what it is sending to the speakers (after speed, loops and its
 * own volume), and the recorder records it beside the input.
 *
 * Only one player is current. A newer player replaces the tap; an older
 * player's unregister then leaves the newer one alone.
 */

export interface OriginalTap {
  /** The player's audio exactly as it is heard. */
  stream: MediaStream;
  /** The player's output delay right now (output + base latency), in seconds. */
  latencySeconds(): number;
}

let current: OriginalTap | null = null;
const listeners = new Set<(tap: OriginalTap | null) => void>();

function set(tap: OriginalTap | null): void {
  current = tap;
  listeners.forEach((cb) => cb(tap));
}

export function registerOriginalTap(tap: OriginalTap): () => void {
  set(tap);
  return () => {
    if (current === tap) set(null);
  };
}

export function getOriginalTap(): OriginalTap | null {
  return current;
}

export function subscribeOriginalTap(cb: (tap: OriginalTap | null) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
