import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHoverIntent, HOVER_CLOSE_DELAY_MS, HOVER_OPEN_DELAY_MS } from "./hoverIntent";

describe("createHoverIntent", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function openIntent() {
    const onChange = vi.fn();
    const intent = createHoverIntent(onChange);
    intent.enter();
    vi.advanceTimersByTime(HOVER_OPEN_DELAY_MS);
    return { onChange, intent };
  }

  it("uses a 100 ms open delay and a 200 ms close delay", () => {
    expect(HOVER_OPEN_DELAY_MS).toBe(100);
    expect(HOVER_CLOSE_DELAY_MS).toBe(200);
  });

  it("opens after the open delay", () => {
    const onChange = vi.fn();
    const intent = createHoverIntent(onChange);
    intent.enter();
    vi.advanceTimersByTime(99);
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onChange.mock.calls).toEqual([[true]]);
  });

  it("a pass-over shorter than the open delay never opens", () => {
    const onChange = vi.fn();
    const intent = createHoverIntent(onChange);
    intent.enter();
    vi.advanceTimersByTime(50);
    intent.leave();
    vi.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("closes after the close delay", () => {
    const { onChange, intent } = openIntent();
    intent.leave();
    vi.advanceTimersByTime(199);
    expect(onChange.mock.calls).toEqual([[true]]);
    vi.advanceTimersByTime(1);
    expect(onChange.mock.calls).toEqual([[true], [false]]);
  });

  // The menu is portaled away from the button, so the pointer leaves the
  // button and crosses a gap before it enters the menu.
  it("re-entering within the close delay keeps it open", () => {
    const { onChange, intent } = openIntent();
    intent.leave();
    vi.advanceTimersByTime(150);
    intent.enter();
    vi.advanceTimersByTime(1000);
    expect(onChange.mock.calls).toEqual([[true]]);
  });

  it("close() cancels a pending open", () => {
    const onChange = vi.fn();
    const intent = createHoverIntent(onChange);
    intent.enter();
    intent.close();
    vi.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("close() closes an open menu at once", () => {
    const { onChange, intent } = openIntent();
    intent.close();
    expect(onChange.mock.calls).toEqual([[true], [false]]);
  });

  it("dispose() cancels without a callback", () => {
    const onChange = vi.fn();
    const intent = createHoverIntent(onChange);
    intent.enter();
    intent.dispose();
    vi.advanceTimersByTime(1000);
    expect(onChange).not.toHaveBeenCalled();
  });
});
