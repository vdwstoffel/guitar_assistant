import { DEFAULT_PLAYBACK_SPEED } from "@/lib/playbackSpeed";

/**
 * A tab's saved practice speed, so a slowed-down tab is visible before it is
 * opened. Amber like the track list's pill when it differs from normal; 100%
 * stays quiet. Shared by the Guitar Tabs dialog and the player's ♫ menu so
 * the two always read the same.
 */
export default function TabSpeedPill({ speed }: { speed: number }) {
  const normal = speed === DEFAULT_PLAYBACK_SPEED;
  return (
    <span
      title={normal ? "Practice speed: normal" : `Practice speed: ${speed}% of the written tempo`}
      className={`shrink-0 min-w-11 px-1.5 py-0.5 rounded-full border text-center text-[11px] font-medium tabular-nums ${
        normal ? "border-gray-600 text-gray-400" : "border-amber-500/50 bg-amber-900/30 text-amber-400"
      }`}
    >
      {speed}%
    </span>
  );
}
