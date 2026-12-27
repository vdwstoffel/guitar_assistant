"use client";

import { createPortal } from "react-dom";
import type { BreatherBars } from "@/lib/tabscore/breather";
import { hoverMenuPosition, useHoverMenu } from "./useHoverMenu";

const MENU_WIDTH = 224;

interface LoopButtonProps {
  /** "⟳ Repeat" in the Guitar Pro player, "⟳ Loop" in the tab editor. */
  label: string;
  /** The button's accessible name: "Repeat" or "Loop". */
  name: string;
  looping: boolean;
  onToggle: () => void;
  /** Pause between repeated passes (see `@/lib/tabscore/breather`). */
  breatherBars: BreatherBars;
  onBreatherChange: (bars: BreatherBars) => void;
  /** A breather is under way right now: the button pulses. */
  breathing?: boolean;
}

const CHOICES: { bars: BreatherBars; label: string; hint: string }[] = [
  { bars: 1, label: "1 bar breather", hint: "Before each pass — the count-in, with Count-in on" },
  { bars: 0, label: "No breather", hint: "Straight round into the next pass" },
];

/**
 * The tab players' Loop/Repeat toggle, with the breather chosen from a menu
 * that opens on hover — the setting belongs to the loop, and a button of its
 * own beside it was one more thing in an already full toolbar.
 *
 * Opens on hover, the way `useHoverMenu` describes.
 */
export default function LoopButton({
  label,
  name,
  looping,
  onToggle,
  breatherBars,
  onBreatherChange,
  breathing = false,
}: LoopButtonProps) {
  const { open, rect: buttonRect, buttonRef, onPointerEnter, onPointerLeave, close } = useHoverMenu();

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={onToggle}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        aria-label={name}
        aria-pressed={looping}
        aria-haspopup="menu"
        className={`px-2 py-1 text-xs rounded border focus:outline-none focus:border-blue-500 ${
          looping
            ? "bg-green-700 border-green-600 text-white hover:bg-green-600"
            : "bg-gray-600 border-gray-500 text-gray-300 hover:bg-gray-500 hover:text-white"
        } ${breathing ? "animate-pulse" : ""}`}
      >
        {label}
      </button>

      {open && buttonRect && typeof document !== "undefined" &&
        createPortal(
          <div
            role="menu"
            aria-label="Between passes"
            onPointerEnter={onPointerEnter}
            onPointerLeave={onPointerLeave}
            style={hoverMenuPosition(buttonRect, MENU_WIDTH)}
            className="rounded-lg bg-gray-800 border border-gray-700 shadow-xl p-1"
          >
            <div className="px-2 pt-1 pb-1.5 text-[11px] uppercase tracking-wide text-gray-400">
              Between passes{looping ? "" : " · when looping"}
            </div>
            {CHOICES.map((choice) => (
              <button
                key={choice.bars}
                type="button"
                role="menuitemradio"
                aria-checked={breatherBars === choice.bars}
                onClick={() => {
                  onBreatherChange(choice.bars);
                  close();
                }}
                className="w-full flex items-start gap-2 px-2 py-1.5 rounded text-left hover:bg-gray-700 focus:bg-gray-700 focus:outline-none"
              >
                <span className="w-3 shrink-0 text-xs text-green-400" aria-hidden>
                  {breatherBars === choice.bars ? "●" : ""}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm text-gray-200">{choice.label}</span>
                  <span className="block text-[11px] leading-snug text-gray-400">{choice.hint}</span>
                </span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
