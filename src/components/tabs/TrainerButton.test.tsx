// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import TrainerButton from "./TrainerButton";
import { DEFAULT_TRAINER } from "@/lib/tabscore/speedTrainer";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function renderButton(props: Partial<Parameters<typeof TrainerButton>[0]> = {}) {
  const onToggle = vi.fn();
  const onSettingsChange = vi.fn();
  render(
    <TrainerButton
      speed={90}
      settings={DEFAULT_TRAINER}
      onSettingsChange={onSettingsChange}
      running={null}
      onToggle={onToggle}
      {...props}
    />,
  );
  return { onToggle, onSettingsChange };
}

/** Hover with a mouse and wait out the open delay. */
function hover(el: HTMLElement) {
  vi.useFakeTimers();
  fireEvent.pointerOver(el, { pointerType: "mouse" });
  act(() => {
    vi.advanceTimersByTime(500);
  });
}

describe("TrainerButton", () => {
  it("reads Trainer while idle", () => {
    renderButton();
    const button = screen.getByRole("button", { name: "Speed trainer" });
    expect(button.textContent).toBe("🎯 Trainer");
    expect(button.getAttribute("aria-pressed")).toBe("false");
  });

  it("shows the live speed and pass during a run, and a click calls toggle", () => {
    const { onToggle } = renderButton({ running: { speed: 88, pass: 2, total: 6 } });
    const button = screen.getByRole("button", { name: "Speed trainer" });
    expect(button.textContent).toBe("🎯 88% · 2/6");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("opens its settings on hover, with the run spelled out", () => {
    renderButton();
    hover(screen.getByRole("button", { name: "Speed trainer" }));
    const menu = screen.getByRole("menu", { name: "Speed trainer" });
    expect(menu.textContent).toContain("88 → 90 → 92, 2× each");
  });

  it("changes the step and the passes", () => {
    const { onSettingsChange } = renderButton();
    hover(screen.getByRole("button", { name: "Speed trainer" }));
    fireEvent.click(screen.getByRole("button", { name: "Bigger step" }));
    expect(onSettingsChange).toHaveBeenLastCalledWith({ step: 3, passes: 2 });
    fireEvent.click(screen.getByRole("button", { name: "Fewer passes" }));
    expect(onSettingsChange).toHaveBeenLastCalledWith({ step: 2, passes: 1 });
  });

  it("stops each setting at its limits", () => {
    renderButton({ settings: { step: 1, passes: 6 } });
    hover(screen.getByRole("button", { name: "Speed trainer" }));
    expect((screen.getByRole("button", { name: "More passes" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Smaller step" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Bigger step" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
