"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { TrackTabRow } from "@/lib/gp/trackTabRows";
import { createHoverIntent } from "@/lib/hoverIntent";
import TabSpeedPill from "./TabSpeedPill";

const MENU_WIDTH = 256;
const EDGE = 8;

interface TabsHoverMenuProps {
  /** The track's tabs, in the Guitar Tabs dialog's order (`trackTabRows`). */
  rows: TrackTabRow[];
  /** Closes the menu when the player moves to another track. */
  trackId: string;
  /** Click on the ♫ button: the full Guitar Tabs dialog. */
  onOpenList: () => void;
  /** A row was picked: open that tab straight in the practice dock. */
  onOpenTab: (rowId: string) => void;
}

/**
 * The player's ♫ button. Hovering it lists the track's tabs above it, so a
 * tab is one hover and one click away; clicking the button itself still
 * opens the full dialog (add, import, delete, speed link).
 *
 * The menu is portaled to document.body with position: fixed, like the
 * loops panel, so it escapes the player's overflow-hidden wrapper.
 */
export default function TabsHoverMenu({ rows, trackId, onOpenList, onOpenTab }: TabsHoverMenuProps) {
  const [open, setOpen] = useState(false);
  const [buttonRect, setButtonRect] = useState<DOMRect | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [intent] = useState(() => createHoverIntent(setOpen));

  useEffect(() => () => intent.dispose(), [intent]);

  // Never let a menu built for the previous track open one of its tabs.
  useEffect(() => {
    intent.close();
  }, [trackId, intent]);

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

  // Escape closes the menu and nothing else: the player also binds Escape
  // (it clears the A/B loop), so it is caught in the capture phase, ahead of
  // the player's window listener, and stopped there.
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

  const hasRows = rows.length > 0;
  // Hover is a mouse thing: on a touch screen a tap emulates pointerenter,
  // and the menu would open under the dialog the same tap opens.
  const onPointerEnter = (e: React.PointerEvent) => {
    if (hasRows && e.pointerType === "mouse") intent.enter();
  };
  const onPointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") intent.leave();
  };

  return (
    <>
      <button
        ref={buttonRef}
        onClick={() => {
          intent.close();
          onOpenList();
        }}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        className="relative w-7 h-7 flex items-center justify-center rounded text-gray-400 hover:text-white hover:bg-gray-700 transition-colors"
        // No native tooltip when the menu shows: it would pop up over it.
        title={hasRows ? undefined : "Guitar tabs (0)"}
        aria-label={`Open guitar tabs, ${rows.length} available`}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
        </svg>
        {hasRows && (
          <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 flex items-center justify-center rounded-full bg-blue-500 text-[9px] font-bold text-white">
            {rows.length}
          </span>
        )}
      </button>

      {open && hasRows && buttonRect && typeof document !== "undefined" &&
        createPortal(
          <div
            role="menu"
            aria-label="Guitar tabs"
            onPointerEnter={onPointerEnter}
            onPointerLeave={onPointerLeave}
            style={{
              position: "fixed",
              bottom: window.innerHeight - buttonRect.top + EDGE,
              left: Math.max(EDGE, Math.min(buttonRect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - EDGE)),
              width: MENU_WIDTH,
              zIndex: 100,
            }}
            className="max-h-72 overflow-y-auto rounded-lg bg-gray-800 border border-gray-700 shadow-xl p-1"
          >
            {rows.map((row) => (
              <button
                key={row.id}
                role="menuitem"
                onClick={() => {
                  intent.close();
                  onOpenTab(row.id);
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-left hover:bg-gray-700 focus:bg-gray-700 focus:outline-none"
              >
                {row.kind === "gp" && (
                  <span className="shrink-0 px-1.5 py-0.5 text-[10px] rounded bg-purple-900 text-purple-200 border border-purple-700">
                    GP
                  </span>
                )}
                <span className="flex-1 min-w-0 truncate text-sm text-gray-200">{row.name}</span>
                <TabSpeedPill speed={row.speed} />
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
