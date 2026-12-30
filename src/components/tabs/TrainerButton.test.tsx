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
    expect(menu.textContent).toContain("88 ×1 → 90 ×3 → 92 ×2");
  });

  it("has a pass count for each speed: slower, at speed, faster", () => {
    renderButton();
    hover(screen.getByRole("button", { name: "Speed trainer" }));
    const menu = screen.getByRole("menu", { name: "Speed trainer" });
    for (const label of ["Slower", "At speed", "Faster"]) expect(menu.textContent).toContain(label);
    expect(menu.textContent).not.toContain("Passes per speed");
  });

  it("changes the step and each count on its own", () => {
    const { onSettingsChange } = renderButton();
    hover(screen.getByRole("button", { name: "Speed trainer" }));
    fireEvent.click(screen.getByRole("button", { name: "Bigger step" }));
    expect(onSettingsChange).toHaveBeenLastCalledWith({ step: 3, slower: 1, atSpeed: 3, faster: 2 });
    fireEvent.click(screen.getByRole("button", { name: "Fewer slower passes" }));
    expect(onSettingsChange).toHaveBeenLastCalledWith({ step: 2, slower: 0, atSpeed: 3, faster: 2 });
    fireEvent.click(screen.getByRole("button", { name: "More passes at speed" }));
    expect(onSettingsChange).toHaveBeenLastCalledWith({ step: 2, slower: 1, atSpeed: 4, faster: 2 });
    fireEvent.click(screen.getByRole("button", { name: "More faster passes" }));
    expect(onSettingsChange).toHaveBeenLastCalledWith({ step: 2, slower: 1, atSpeed: 3, faster: 3 });
  });

  it("stops each setting at its limits: at speed never below one, slower and faster down to none", () => {
    renderButton({ settings: { step: 1, slower: 0, atSpeed: 1, faster: 6 } });
    hover(screen.getByRole("button", { name: "Speed trainer" }));
    const disabled = (name: string) => (screen.getByRole("button", { name }) as HTMLButtonElement).disabled;
    expect(disabled("Fewer slower passes")).toBe(true);
    expect(disabled("Fewer passes at speed")).toBe(true);
    expect(disabled("More faster passes")).toBe(true);
    expect(disabled("Smaller step")).toBe(true);
    expect(disabled("Bigger step")).toBe(false);
    expect(disabled("More slower passes")).toBe(false);
    expect(disabled("Fewer faster passes")).toBe(false);
  });
});
