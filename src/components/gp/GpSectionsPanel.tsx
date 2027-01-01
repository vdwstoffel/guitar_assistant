"use client";

import { useState } from "react";
import type { GpSongSection } from "@/types";
import type { BarRange } from "./useAlphaTabPlayback";

interface GpSectionsPanelProps {
  sections: GpSongSection[];
  activeId: string | null;
  /** A range dragged out on the score that has not been saved yet. */
  draggedRange: BarRange | null;
  /** The song's own speed, shown on the Whole song row. */
  songSpeed: number;
  /** Short names of the song's parts, index-aligned with its trackNames. */
  partLabels: string[];
  /** The part on screen, which a section saved now is made on. */
  currentPart: number;
  onPlay: (section: GpSongSection) => void;
  /** Drop the picked section and go back to playing everything. */
  onWholeSong: () => void;
  /**
   * Fill the element it is placed in, rather than being a narrow column
   * beside the score — for when the page gives it room of its own.
   */
  fill?: boolean;
  onSave: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
}

/** Bars are stored 0-based and shown 1-based; this is the only conversion. */
const label = (range: { startBar: number; endBar: number }) =>
  range.startBar === range.endBar
    ? `bar ${range.startBar + 1}`
    : `bars ${range.startBar + 1}–${range.endBar + 1}`;

/**
 * The part a section opens on, for its second line — only when the song has
 * more than one to choose from, and the section kept one.
 */
const withPart = (detail: string, part: number | null, partLabels: string[]) =>
  partLabels.length > 1 && part !== null && partLabels[part] ? `${detail} · ${partLabels[part]}` : detail;

/**
 * A row's two lines: the name with the speed it plays at on the right, and
 * what it covers underneath. A speed borrowed from the song — a section made
 * before sections had speeds of their own — is shown dimmed.
 */
function RowText({
  name,
  speed,
  inherited = false,
  detail,
}: {
  name: string;
  speed: number;
  inherited?: boolean;
  detail: string;
}) {
  return (
    <>
      <span className="flex items-baseline gap-2">
        <span className="flex-1 min-w-0 truncate text-sm">{name}</span>
        <span
          className={`shrink-0 text-xs tabular-nums ${inherited ? "text-gray-500" : ""}`}
          title={inherited ? "Plays at the song's speed" : undefined}
        >
          {speed}%
        </span>
      </span>
      <span className="block truncate text-[11px] text-gray-400" title={detail}>
        {detail}
      </span>
    </>
  );
}

const ROW = "text-left px-2.5 py-1.5 rounded border";
const ROW_ON = "bg-blue-900/60 border-blue-700 text-blue-100";
const ROW_OFF = "bg-gray-700 border-gray-600 text-gray-300 hover:bg-gray-600 hover:text-white";

/**
 * The sections you drill, saved with the song.
 *
 * Drag a range out on the score, name it, and it is there next time.
 * Clicking one plays it once and stops at its end, at its own speed — the
 * speed control then saves to that section, so each riff is worked up on
 * its own. Whole song goes back to the song and the song's speed.
 */
export default function GpSectionsPanel({
  sections,
  activeId,
  draggedRange,
  songSpeed,
  partLabels,
  currentPart,
  onPlay,
  onWholeSong,
  fill = false,
  onSave,
  onRename,
  onDelete,
}: GpSectionsPanelProps) {
  const [draft, setDraft] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");

  return (
    <div className={`flex flex-col gap-2 ${fill ? "w-full p-3" : "w-40 shrink-0"}`}>
      <h3 className="text-[11px] uppercase tracking-wide text-gray-400">Sections</h3>

      {draggedRange && (
        <form
          className="flex flex-col gap-1 p-2 rounded bg-gray-800 border border-blue-700"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(draft);
            setDraft("");
          }}
        >
          <span className="text-xs text-blue-300">
            Selected {withPart(label(draggedRange), currentPart, partLabels)}
          </span>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Name it, e.g. Solo"
            aria-label="Section name"
            className="bg-gray-700 text-gray-200 text-xs rounded px-2 py-1 border border-gray-600 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            className="px-2 py-1 text-xs rounded bg-blue-700 hover:bg-blue-600 text-white"
          >
            Save section
          </button>
        </form>
      )}

      {sections.length === 0 && !draggedRange && (
        <p className="text-[11px] leading-snug text-gray-500">
          Drag across the score to pick a section, then name it.
        </p>
      )}

      <ul className="flex flex-col gap-1 overflow-y-auto">
        {(sections.length > 0 || draggedRange) && (
          <li className="flex items-center gap-1">
            <button
              type="button"
              onClick={onWholeSong}
              title="Play the whole song at its own speed"
              className={`flex-1 min-w-0 ${ROW} ${activeId === null && !draggedRange ? ROW_ON : ROW_OFF}`}
            >
              <RowText name="Whole song" speed={songSpeed} detail="every bar" />
            </button>
            {/* The width of a section row's ✎ ✕, so every row lines up. */}
            <span aria-hidden className="invisible flex gap-1 text-xs">
              <span className="px-1">✎</span>
              <span className="px-1">✕</span>
            </span>
          </li>
        )}
        {sections.map((section) => (
          <li key={section.id} className="flex items-center gap-1">
            {renaming === section.id ? (
              <form
                className="flex-1 flex gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  onRename(section.id, renameText);
                  setRenaming(null);
                }}
              >
                <input
                  autoFocus
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  aria-label={`Rename ${section.name}`}
                  onBlur={() => setRenaming(null)}
                  className="flex-1 min-w-0 bg-gray-700 text-gray-200 text-xs rounded px-2 py-1 border border-gray-600 focus:outline-none focus:border-blue-500"
                />
              </form>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onPlay(section)}
                  title={`Play ${label(section)} once`}
                  className={`flex-1 min-w-0 ${ROW} ${section.id === activeId ? ROW_ON : ROW_OFF}`}
                >
                  <RowText
                    name={section.name}
                    speed={section.playbackSpeed ?? songSpeed}
                    inherited={section.playbackSpeed === null}
                    detail={withPart(label(section), section.trackIndex, partLabels)}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenaming(section.id);
                    setRenameText(section.name);
                  }}
                  aria-label={`Rename ${section.name}`}
                  className="px-1 py-1 text-xs text-gray-400 hover:text-white"
                >
                  ✎
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(section.id)}
                  aria-label={`Delete ${section.name}`}
                  className="px-1 py-1 text-xs text-gray-400 hover:text-red-400"
                >
                  ✕
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
