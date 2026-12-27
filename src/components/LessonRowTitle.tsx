"use client";

import TabChips, { type ChipTab } from "@/components/tabs/TabChips";

/** Only a chip's own click or key stops at the chips; the space around them is still the row's. */
function stopIfOnChip(event: React.SyntheticEvent) {
  if ((event.target as Element).closest("button")) event.stopPropagation();
}

/**
 * A Lessons row's title, its practice speed right beside it (as Home shows a
 * row's speed), then its tabs as chips in the row's empty middle — the same
 * chips as Home's, lined up on the right beside the row's icons so they read
 * as a column down the list. Flex items for the row to lay out; with no tabs
 * the chips' place is an empty spacer and the title takes what it needs.
 *
 * The row is itself a button that selects the track or video, so a chip's
 * click and Enter stop here — a chip opens its tab, not the row. The space
 * around the chips still selects the row, as the empty middle always has.
 */
export default function LessonRowTitle({
  title,
  className = "",
  badge,
  tabs,
  onOpenTab,
}: {
  title: string;
  /** Extra classes for the title (its text size, say). */
  className?: string;
  /** Beside the title: the practice-speed pill. */
  badge?: React.ReactNode;
  tabs: ChipTab[];
  onOpenTab: (tabId: string) => void;
}) {
  const hasTabs = tabs.length > 0;
  return (
    <>
      <span className={`truncate min-w-0 ${hasTabs ? "max-w-[45%]" : ""} ${className}`}>{title}</span>
      {badge}
      <span className="flex-1 min-w-0 leading-6" onClick={stopIfOnChip} onKeyDown={stopIfOnChip}>
        {hasTabs && <TabChips tabs={tabs} rowTitle={title} align="end" onOpen={(tab) => onOpenTab(tab.id)} />}
      </span>
    </>
  );
}
