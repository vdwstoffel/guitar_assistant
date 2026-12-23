"use client";

interface Props {
  label: string;
  muted: boolean;
  onToggle: () => void;
  size?: "sm" | "md";
}

/** An on/off pill for one part of a take's mix ("Original", "You"). */
export default function MixPartToggle({ label, muted, onToggle, size = "sm" }: Props) {
  const pad = size === "sm" ? "px-2 py-1 text-xs" : "px-2.5 py-1 text-sm";
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={!muted}
      title={muted ? `Unmute ${label.toLowerCase()}` : `Mute ${label.toLowerCase()}`}
      className={`${pad} rounded-full border transition-colors shrink-0 ${
        muted
          ? "border-gray-600 text-gray-500 line-through hover:text-gray-300"
          : "border-blue-500 bg-blue-600/20 text-blue-200 hover:bg-blue-600/30"
      }`}
    >
      {label}
    </button>
  );
}
