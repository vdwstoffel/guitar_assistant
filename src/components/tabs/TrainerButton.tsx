"use client";

import { createPortal } from "react-dom";
import {
  TRAINER_AT_SPEED_PASSES,
  TRAINER_SIDE_PASSES,
  TRAINER_STEP,
  trainerSummary,
  type TrainerSettings,
  type TrainerState,
} from "@/lib/tabscore/speedTrainer";
import { hoverMenuPosition, useHoverMenu } from "./useHoverMenu";

const MENU_WIDTH = 224;

interface TrainerButtonProps {
  /** The tab's own speed, which a run is centred on. */
  speed: number;
  settings: TrainerSettings;
  onSettingsChange: (next: TrainerSettings) => void;
  /** The run under way, or null. */
  running: TrainerState | null;
  /** Start a run, or end the one under way. */
  onToggle: () => void;
  disabled?: boolean;
}

/** One setting's − value + row. */
function Stepper({
  label,
  value,
  unit,
  range,
  lessName,
  moreName,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  range: { min: number; max: number };
  lessName: string;
  moreName: string;
  onChange: (next: number) => void;
}) {
  const buttonClass =
    "w-6 h-6 rounded bg-gray-700 border border-gray-600 text-gray-200 font-bold leading-none hover:bg-gray-600 disabled:opacity-40 disabled:hover:bg-gray-700";
  return (
    <div className="flex items-center justify-between gap-2 px-2 py-1">
      <span className="text-sm text-gray-200">{label}</span>
      <span className="flex items-center gap-1">
        <button
          type="button"
          aria-label={lessName}
          disabled={value <= range.min}
          onClick={() => onChange(value - 1)}
          className={buttonClass}
        >
          −
        </button>
        <span className="w-9 text-center text-sm text-white tabular-nums">
          {value}
          {unit}
        </span>
        <button
          type="button"
          aria-label={moreName}
          disabled={value >= range.max}
          onClick={() => onChange(value + 1)}
          className={buttonClass}
        >
          +
        </button>
      </span>
    </div>
  );
}

/**
 * The tab players' speed trainer: a click plays the tab a step slower, at
 * its own speed, then a step faster — each its own number of passes (1 · 3 ·
 * 2 by default), with a bar of click before every one (see
 * `@/lib/tabscore/speedTrainer`). Its shape is set in a menu that opens on
 * hover, like the Loop button's breather.
 */
export default function TrainerButton({
  speed,
  settings,
  onSettingsChange,
  running,
  onToggle,
  disabled = false,
}: TrainerButtonProps) {
  const { open, rect, buttonRef, onPointerEnter, onPointerLeave } = useHoverMenu();

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={onToggle}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        aria-label="Speed trainer"
        aria-pressed={!!running}
        aria-haspopup="menu"
        title={running ? "End the speed trainer" : `Speed trainer: ${trainerSummary(speed, settings)}`}
        className={`px-2 py-1 text-xs rounded border tabular-nums focus:outline-none focus:border-blue-500 disabled:opacity-40 disabled:cursor-not-allowed ${
          running
            ? "bg-green-700 border-green-600 text-white hover:bg-green-600"
            : "bg-gray-600 border-gray-500 text-gray-300 hover:bg-gray-500 hover:text-white"
        }`}
      >
        {running ? `🎯 ${running.speed}% · ${running.pass}/${running.total}` : "🎯 Trainer"}
      </button>

      {open && rect && typeof document !== "undefined" &&
        createPortal(
          <div
            role="menu"
            aria-label="Speed trainer"
            onPointerEnter={onPointerEnter}
            onPointerLeave={onPointerLeave}
            style={hoverMenuPosition(rect, MENU_WIDTH)}
            className="rounded-lg bg-gray-800 border border-gray-700 shadow-xl p-1"
          >
            <div className="px-2 pt-1 pb-1.5 text-[11px] uppercase tracking-wide text-gray-400">Speed trainer</div>
            <Stepper
              label="Step"
              value={settings.step}
              unit="%"
              range={TRAINER_STEP}
              lessName="Smaller step"
              moreName="Bigger step"
              onChange={(step) => onSettingsChange({ ...settings, step })}
            />
            <Stepper
              label="Slower"
              value={settings.slower}
              unit="×"
              range={TRAINER_SIDE_PASSES}
              lessName="Fewer slower passes"
              moreName="More slower passes"
              onChange={(slower) => onSettingsChange({ ...settings, slower })}
            />
            <Stepper
              label="At speed"
              value={settings.atSpeed}
              unit="×"
              range={TRAINER_AT_SPEED_PASSES}
              lessName="Fewer passes at speed"
              moreName="More passes at speed"
              onChange={(atSpeed) => onSettingsChange({ ...settings, atSpeed })}
            />
            <Stepper
              label="Faster"
              value={settings.faster}
              unit="×"
              range={TRAINER_SIDE_PASSES}
              lessName="Fewer faster passes"
              moreName="More faster passes"
              onChange={(faster) => onSettingsChange({ ...settings, faster })}
            />
            <div className="px-2 pt-1 pb-1.5 text-[11px] leading-snug text-gray-400">
              {trainerSummary(speed, settings)}
              <span className="block">A bar of click before every pass. Nothing is saved.</span>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
