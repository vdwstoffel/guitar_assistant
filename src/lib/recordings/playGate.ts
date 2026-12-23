/**
 * Decides whether a play that had to wait (for its files to load) may still
 * start: a pause, or a newer play, while it waited cancels it.
 */
export function createPlayGate() {
  let generation = 0;
  return {
    begin(): number {
      generation += 1;
      return generation;
    },
    cancel(): void {
      generation += 1;
    },
    isCurrent(ticket: number): boolean {
      return ticket === generation;
    },
  };
}
