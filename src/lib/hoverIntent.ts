/**
 * Hover-to-open timing for a menu that sits apart from its trigger (the
 * player's ♫ tabs menu is portaled above the button).
 *
 * The open delay keeps the menu from flashing up when the pointer merely
 * passes over the button. The close delay lets the pointer leave the button
 * and cross the gap into the menu: entering either one cancels a pending
 * close, so the button and the menu act as one hover target.
 */
export const HOVER_OPEN_DELAY_MS = 100;
export const HOVER_CLOSE_DELAY_MS = 200;

export interface HoverIntent {
  /** The pointer entered the button or the menu. */
  enter(): void;
  /** The pointer left the button or the menu. */
  leave(): void;
  /** Close now (a pick, Escape, a track change), cancelling any pending timer. */
  close(): void;
  /** Cancel any pending timer without a callback: the owner is going away. */
  dispose(): void;
}

/** `onChange` fires only when the menu actually opens or closes. */
export function createHoverIntent(onChange: (open: boolean) => void): HoverIntent {
  let open = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const set = (next: boolean) => {
    if (open === next) return;
    open = next;
    onChange(next);
  };

  return {
    enter() {
      cancel();
      if (!open) timer = setTimeout(() => set(true), HOVER_OPEN_DELAY_MS);
    },
    leave() {
      cancel();
      if (open) timer = setTimeout(() => set(false), HOVER_CLOSE_DELAY_MS);
    },
    close() {
      cancel();
      set(false);
    },
    dispose: cancel,
  };
}
