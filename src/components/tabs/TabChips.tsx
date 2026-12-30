"use client";

import { chipLabel } from "@/lib/practiceTabs";

/** What a chip needs from a tab: Home's tab refs and Lessons' tab rows both have it. */
export interface ChipTab {
  id: string;
  name: string;
  /** Saved practice speed in percent; shown only when it isn't 100. */
  speed: number;
  /** A tab scored in the canvas editor, or an imported Guitar Pro file. */
  kind: "alphatex" | "gp";
  /** When the tab itself was last played (ISO), where the screen knows it (Home). */
  lastPlayed?: string | null;
}

/** What a chip is called for a screen reader: its full name, even though it shows a short one. */
function chipName(tab: ChipTab, played: boolean): string {
  return `${tab.name}${tab.kind === "gp" ? " (Guitar Pro)" : ""}${tab.speed !== 100 ? `, ${tab.speed}%` : ""}${played ? ", played today" : ""}`;
}

function chipColours(kind: ChipTab["kind"], played: boolean): string {
  if (played) return kind === "gp" ? "bg-purple-950/50 hover:bg-purple-900/60" : "bg-gray-800/80 hover:bg-gray-700";
  return kind === "gp" ? "bg-purple-900/60 text-purple-200 hover:bg-purple-800/70" : "bg-gray-700/70 text-gray-200 hover:bg-gray-600";
}

/**
 * A row's tabs as small chips that flow like words and wrap, for Home and
 * Lessons. Each shows a short label (see `chipLabel`: the row's title at the
 * front goes, `A - Intro` reads **A** Intro), cut off with "…" past a width;
 * the full name is on hover and is what a screen reader reads. A speed shows
 * only when the tab is slowed down; Guitar Pro files are marked. Given
 * `isDoneToday` (Home), a tab played today is greyed and struck through like
 * its row would be; its speed stays readable.
 */
export default function TabChips<T extends ChipTab>({
  tabs,
  rowTitle,
  onOpen,
  align = "start",
  isDoneToday,
}: {
  tabs: T[];
  /** The row's title, which a tab's name often repeats. */
  rowTitle: string;
  onOpen: (tab: T) => void;
  /** "end" lines the chips up on the right, wrapped lines too (Lessons, beside the row's icons). */
  align?: "start" | "end";
  /** Home's "played today" rule; without it no chip is ever struck (Lessons). */
  isDoneToday?: (lastPlayed: string | null) => boolean;
}) {
  const end = align === "end";
  return (
    <div className={end ? "text-right" : undefined}>
      {tabs.map((tab) => {
        const label = chipLabel(tab.name, rowTitle);
        const played = isDoneToday?.(tab.lastPlayed ?? null) ?? false;
        const speedNote = tab.speed === 100 ? "" : ` — practising at ${tab.speed}%`;
        return (
          <button
            key={tab.id}
            onClick={() => onOpen(tab)}
            aria-label={chipName(tab, played)}
            title={`${tab.name}${speedNote}${played ? " — played today" : ""}`}
            className={`inline-flex align-top my-0.5 items-center max-w-[11rem] ${end ? "ml-1" : "mr-1"} text-[11px] leading-4 px-2 py-0.5 rounded-full transition-colors ${chipColours(tab.kind, played)}`}
          >
            {tab.kind === "gp" && (
              <span className={`mr-1 text-[9px] font-semibold shrink-0 ${played ? "text-purple-400/60" : "text-purple-300"}`}>GP</span>
            )}
            <span className={`truncate min-w-0 ${played ? "text-gray-500 line-through" : ""}`}>
              {label.letter && <span className={`font-semibold ${played ? "" : "text-white"}`}>{label.letter} </span>}
              {label.text}
            </span>
            {tab.speed !== 100 && <span className="ml-1 text-amber-400 tabular-nums shrink-0">{tab.speed}</span>}
          </button>
        );
      })}
    </div>
  );
}
