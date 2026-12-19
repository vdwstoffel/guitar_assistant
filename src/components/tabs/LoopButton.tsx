"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createHoverIntent } from "@/lib/hoverIntent";
import type { BreatherBars } from "@/lib/tabscore/breather";

const MENU_WIDTH = 224;
const EDGE = 8;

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
 * Hover-to-open like the player's ♫ tabs menu (same intent delays), opening
 * downwards because the toolbars sit at the top. Mouse only: a tap on a
 * touch screen emulates pointerenter and would open it under the toggle.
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
  const [open, setOpen] = useState(false);
  const [buttonRect, setButtonRect] = useState<DOMRect | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [intent] = useState(() => createHoverIntent(setOpen));

  useEffect(() => () => intent.dispose(), [intent]);

  // Anchor to the button while open; it can move on resize or scroll.
  useEffect(() => {
    if (!open) return;
    const update = () => {
      if (buttonRef.current) setButtonRect(buttonRef.current.getBoundingClientRect());
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open]);

  // Escape closes the menu and nothing else — the editor binds Escape too
  // (closing its note menu, clearing a selection), so it is caught in the
  // capture phase and stopped there.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      intent.close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, intent]);

  const onPointerEnter = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") intent.enter();
  };
  const onPointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") intent.leave();
  };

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
            style={{
              position: "fixed",
              top: buttonRect.bottom + EDGE / 2,
              left: Math.max(EDGE, Math.min(buttonRect.left, window.innerWidth - MENU_WIDTH - EDGE)),
              width: MENU_WIDTH,
              zIndex: 100,
            }}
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
                  intent.close();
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
