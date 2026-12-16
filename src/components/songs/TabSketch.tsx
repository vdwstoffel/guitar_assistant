"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  applySketchKey,
  parseSketch,
  serializeSketch,
  sketchKeyFor,
  sketchToText,
  type SketchCursor,
  type SketchState,
} from "@/lib/songwriting/tabSketch";

export interface TabSketchProps {
  /** The part's stored notes (JSON), read once: the strip owns its text after that. */
  initial: string | null;
  /** 6 for a guitar part, 4 for a bass part. */
  strings: number;
  /** Line names, high string first. */
  labels: string[];
  /** The part's name, for the strip's label. */
  name: string;
  /** The notes changed: their JSON, or null once nothing is written. */
  onChange(sketch: string | null): void;
}

/** One string's height in the staff, px. */
const LINE_H = 18;
const LABEL = "text-[11px] uppercase tracking-wide text-gray-400";
const SMALL_GHOST =
  "rounded-md border border-gray-600 px-2 py-0.5 text-xs text-gray-300 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // No clipboard API (plain http on the LAN): the old way still works.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

/**
 * Tab notes under a take: tab lines with the frets typed on them, lined up
 * slot by slot, with no timing. Arrows move (↑↓ strings, ←→ slots), Space
 * steps on, Enter starts a new row, `|` adds a bar line just to split things
 * up. Keys it uses never reach the page's own shortcuts (Space would start
 * the player); everything else (Tab, Ctrl/⌘ shortcuts) passes through.
 */
export default function TabSketch({ initial, strings, labels, name, onChange }: TabSketchProps) {
  const [state, setState] = useState<SketchState>(() => ({
    sketch: parseSketch(initial, strings),
    cursor: { row: 0, slot: 0, string: 0 },
  }));
  const current = useRef(state);
  const sent = useRef(serializeSketch(state.sketch));
  const [focused, setFocused] = useState(false);
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  const staff = useRef<HTMLDivElement>(null);

  // Keep the cursor in view as it moves (a long row scrolls sideways; new rows grow downwards).
  useEffect(() => {
    if (!focused) return;
    staff.current?.querySelector("[data-cursor]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [state, focused]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  const commit = (next: SketchState) => {
    current.current = next;
    setState(next);
    const text = serializeSketch(next.sketch);
    if (text !== sent.current) {
      sent.current = text;
      onChange(text);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const key = sketchKeyFor(e);
    if (!key) return;
    e.preventDefault();
    e.stopPropagation();
    commit(applySketchKey(current.current, key, strings));
  };

  const place = (cursor: SketchCursor) => {
    commit({ ...current.current, cursor });
    staff.current?.focus();
  };

  const { sketch, cursor } = state;
  const empty = serializeSketch(sketch) === null;
  const labelWidth = `${Math.max(...labels.map((l) => l.length), 1) + 1}ch`;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className={LABEL}>Notes</span>
        <button
          type="button"
          onClick={async () => setCopied((await copyText(sketchToText(sketch, labels))) ? "ok" : "failed")}
          disabled={empty}
          className={`ml-auto ${SMALL_GHOST}`}
          aria-label={`Copy the tab notes of ${name} as text`}
        >
          {copied === "ok" ? "Copied" : copied === "failed" ? "Couldn't copy" : "Copy as text"}
        </button>
      </div>

      <div
        ref={staff}
        tabIndex={0}
        role="group"
        aria-label={`Tab notes: ${name}`}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className={`flex flex-col gap-3 rounded-lg border bg-gray-900 p-2 font-mono text-[13px] leading-none outline-none ${
          focused ? "border-amber-700" : "border-gray-700"
        }`}
      >
        {sketch.rows.map((row, r) => (
          <div key={r} className="flex">
            <div className="flex shrink-0 flex-col pr-1 text-right text-gray-500 select-none" style={{ width: labelWidth }}>
              {labels.map((label, s) => (
                <span key={s} className="flex items-center justify-end" style={{ height: LINE_H }}>
                  {label}
                </span>
              ))}
            </div>
            {/* One staff per row: a long row scrolls sideways (the names stay put) rather than wrapping under itself. */}
            <div className="flex min-w-0 flex-1 overflow-x-auto border-x border-gray-500">
              {row.map((slot, i) => {
                const here = focused && cursor.row === r && cursor.slot === i;
                const width =
                  slot.kind === "bar" ? "1.5ch" : `${Math.max(2, ...slot.notes.map((n) => n.length)) + 1}ch`;
                return (
                  <div key={i} className="relative flex shrink-0 flex-col" style={{ width }}>
                    {slot.kind === "bar" && (
                      <span className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-gray-400" aria-hidden />
                    )}
                    {Array.from({ length: strings }, (_, s) => {
                      const text = slot.kind === "notes" ? slot.notes[s] : "";
                      const mark = here && (slot.kind === "bar" || cursor.string === s);
                      return (
                        <div
                          key={s}
                          data-cursor={mark || undefined}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            place({ row: r, slot: i, string: s });
                          }}
                          className={`relative flex cursor-text items-center justify-center ${mark ? "rounded-sm bg-amber-900/60 ring-1 ring-amber-500" : ""}`}
                          style={{ height: LINE_H }}
                        >
                          <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-gray-600" aria-hidden />
                          {text && (
                            <span className={`relative px-px text-gray-100 ${mark ? "bg-transparent" : "bg-gray-900"}`}>{text}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
              {/* The lines run on to the row's closing edge; a click there goes to the row's last slot. */}
              <div className="flex min-w-[2ch] flex-1 flex-col">
                {Array.from({ length: strings }, (_, s) => (
                  <div
                    key={s}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      place({ row: r, slot: row.length - 1, string: s });
                    }}
                    className="relative cursor-text"
                    style={{ height: LINE_H }}
                  >
                    <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-gray-600" aria-hidden />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      {(focused || empty) && (
        <p className="text-xs text-gray-500">
          {focused ? "↑↓ string · ←→ / Space move · Enter new row · | bar line" : "Click a line and type the frets you played."}
        </p>
      )}
    </div>
  );
}
