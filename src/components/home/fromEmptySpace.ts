import type React from "react";

/**
 * Opens a row from a click anywhere on it that isn't one of its buttons: the
 * title is the row's own button (for the keyboard), the chips and Mark
 * complete do their own thing, and the space between them opens the row.
 * Home's list and the Left today list both use it.
 */
export const fromEmptySpace = (open: () => void) => (event: React.MouseEvent) => {
  if (!(event.target as Element).closest("button")) open();
};
