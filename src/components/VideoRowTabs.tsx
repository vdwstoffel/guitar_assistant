"use client";

import type { BookVideo } from "@/types";
import type { TrackTabRow } from "@/lib/gp/trackTabRows";
import TabsHoverMenu from "./TabsHoverMenu";

interface VideoRowTabsProps {
  video: BookVideo;
  rows: TrackTabRow[];
  /** The Guitar Tabs list (rowId null), or one tab straight in the practice dock. */
  onOpen: (video: BookVideo, rowId: string | null) => void;
}

/**
 * A lesson video row's ♫ button: its tabs without selecting the video, so
 * the book's PDF can stay open beside the tab.
 */
export default function VideoRowTabs({ video, rows, onOpen }: VideoRowTabsProps) {
  return (
    // The menu is portaled, but React still bubbles its events through this
    // row: stop them here, or opening a tab would also select the video.
    <span
      className="flex-shrink-0"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <TabsHoverMenu
        rows={rows}
        trackId={video.id}
        onOpenList={() => onOpen(video, null)}
        onOpenTab={(rowId) => onOpen(video, rowId)}
      />
    </span>
  );
}
