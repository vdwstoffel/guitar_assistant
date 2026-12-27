"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { createHoverIntent } from "@/lib/hoverIntent";

const EDGE = 8;

/**
 * A toolbar button whose settings open in a menu on hover: the Loop button's
 * breather, the Trainer button's step and passes. Shared so the two open,
 * close and sit the same way.
 *
 * Hover-to-open like the player's ♫ tabs menu (same intent delays), opening
 * downwards because the toolbars sit at the top. Mouse only: a tap on a
 * touch screen emulates pointerenter and would open it under the toggle.
 * Spread the pointer handlers on the button AND the menu, so the two act as
 * one hover target.
 */
export function useHoverMenu() {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [intent] = useState(() => createHoverIntent(setOpen));

  useEffect(() => () => intent.dispose(), [intent]);

  // Anchor to the button while open; it can move on resize or scroll.
  useEffect(() => {
    if (!open) return;
    const update = () => {
      if (buttonRef.current) setRect(buttonRef.current.getBoundingClientRect());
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

  const onPointerEnter = useCallback(
    (e: PointerEvent) => {
      if (e.pointerType === "mouse") intent.enter();
    },
    [intent],
  );
  const onPointerLeave = useCallback(
    (e: PointerEvent) => {
      if (e.pointerType === "mouse") intent.leave();
    },
    [intent],
  );

  return { open, rect, buttonRef, onPointerEnter, onPointerLeave, close: intent.close };
}

/** Where the menu sits: just under the button, kept inside the window. */
export function hoverMenuPosition(rect: DOMRect, width: number): CSSProperties {
  return {
    position: "fixed",
    top: rect.bottom + EDGE / 2,
    left: Math.max(EDGE, Math.min(rect.left, window.innerWidth - width - EDGE)),
    width,
    zIndex: 100,
  };
}
