"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PartGoneError, RiffGoneError, inRiffOrder, patchPart, patchPartOnUnload } from "./riffApi";
import type { Riff } from "@/types";

/** How long typing has to pause before the notes are saved. */
const SAVE_DELAY_MS = 600;
const SAVE_FAILED = "Couldn't save the tab notes. They'll save with your next change.";

/**
 * Saves each part's tab notes a moment after typing stops, in order with the
 * riff's other saves (`inRiffOrder`). Notes still waiting are saved when the
 * riff closes or the page goes away, so leaving straight after typing loses
 * nothing.
 */
export function useSketchSave(
  riffId: string,
  handlers: { onRiffChange(riff: Riff): void; onGone(): void },
): { save(partId: string, sketch: string | null): void; error: string | null } {
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  const pending = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; sketch: string | null }>());

  const send = useCallback(
    (partId: string, sketch: string | null) => {
      void inRiffOrder(riffId, async () => {
        try {
          const { riff } = await patchPart(riffId, partId, { sketch });
          setError(null);
          latest.current.onRiffChange(riff);
        } catch (err) {
          if (err instanceof PartGoneError) latest.current.onRiffChange(err.riff);
          else if (err instanceof RiffGoneError) latest.current.onGone();
          else setError(SAVE_FAILED);
        }
      });
    },
    [riffId],
  );

  const save = useCallback(
    (partId: string, sketch: string | null) => {
      const waiting = pending.current;
      const before = waiting.get(partId);
      if (before) clearTimeout(before.timer);
      const timer = setTimeout(() => {
        waiting.delete(partId);
        send(partId, sketch);
      }, SAVE_DELAY_MS);
      waiting.set(partId, { timer, sketch });
    },
    [send],
  );

  // The page itself going away (reload, tab closed) unmounts nothing, so the
  // flush below never runs: send what is waiting as the page hides instead.
  useEffect(() => {
    const waiting = pending.current;
    const onPageHide = () => {
      for (const [partId, { timer, sketch }] of waiting) {
        clearTimeout(timer);
        patchPartOnUnload(riffId, partId, { sketch });
      }
      waiting.clear();
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [riffId]);

  // Flush on the way out (the riff closing, or another riff opening).
  useEffect(() => {
    const waiting = pending.current;
    return () => {
      for (const [partId, { timer, sketch }] of waiting) {
        clearTimeout(timer);
        send(partId, sketch);
      }
      waiting.clear();
    };
  }, [send]);

  return { save, error };
}
