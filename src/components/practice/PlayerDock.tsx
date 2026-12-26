import type { ReactNode } from "react";

/**
 * The strip under a practice list that holds the waveform player. It slides
 * shut while nothing is loaded, so the list gets the whole column.
 */
export default function PlayerDock({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div
      className={`shrink-0 overflow-hidden transition-all duration-300 ease-in-out ${
        open ? "h-[30vh] min-h-55 max-h-80" : "h-0 min-h-0 max-h-0"
      }`}
    >
      {children}
    </div>
  );
}
