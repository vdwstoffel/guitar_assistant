// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import LessonRowTitle from "./LessonRowTitle";

afterEach(cleanup);

const tabs = [
  { id: "a", name: "A - Intro", speed: 100, kind: "alphatex" as const },
  { id: "b", name: "Babylon - Solo", speed: 90, kind: "alphatex" as const },
  { id: "g", name: "Babylon (Gtr 1)", speed: 100, kind: "gp" as const },
];

/** As in Lessons: the row itself is a button that selects the track. */
function renderRow(rowTabs = tabs, badge?: React.ReactNode) {
  const onRow = vi.fn();
  const onRowKey = vi.fn();
  const onOpenTab = vi.fn();
  render(
    <div role="button" tabIndex={0} onClick={onRow} onKeyDown={onRowKey} className="flex">
      <LessonRowTitle title="Babylon" badge={badge} tabs={rowTabs} onOpenTab={onOpenTab} />
    </div>,
  );
  return { onRow, onRowKey, onOpenTab };
}

describe("LessonRowTitle — a Lessons row's title and its tab chips", () => {
  it("shows the title, then each tab as a chip with its short label", () => {
    renderRow();
    expect(screen.getByText("Babylon")).toBeTruthy();
    expect(screen.getByRole("button", { name: "A - Intro" }).textContent).toBe("A Intro");
    expect(screen.getByRole("button", { name: "Babylon - Solo, 90%" }).textContent).toBe("Solo90");
    expect(screen.getByRole("button", { name: "Babylon (Gtr 1) (Guitar Pro)" }).textContent).toBe("GP(Gtr 1)");
  });

  it("opens a tab from its chip without selecting the row", () => {
    const { onRow, onOpenTab } = renderRow();
    fireEvent.click(screen.getByRole("button", { name: "A - Intro" }));
    expect(onOpenTab).toHaveBeenCalledWith("a");
    expect(onRow).not.toHaveBeenCalled();
  });

  it("keeps Enter on a chip from reaching the row", () => {
    const { onRowKey } = renderRow();
    fireEvent.keyDown(screen.getByRole("button", { name: "A - Intro" }), { key: "Enter" });
    expect(onRowKey).not.toHaveBeenCalled();
  });

  it("still selects the row from its title", () => {
    const { onRow } = renderRow();
    fireEvent.click(screen.getByText("Babylon"));
    expect(onRow).toHaveBeenCalledOnce();
  });

  it("still selects the row from the empty space around its chips", () => {
    const { onRow } = renderRow();
    const chipArea = screen.getByRole("button", { name: "A - Intro" }).parentElement!.parentElement!;
    fireEvent.click(chipArea);
    expect(onRow).toHaveBeenCalledOnce();
  });

  it("lines its chips up on the right, beside the row's icons", () => {
    renderRow();
    const chips = screen.getByRole("button", { name: "A - Intro" }).parentElement!;
    expect(chips.className).toContain("text-right");
  });

  it("puts the speed right after the title, ahead of the chips", () => {
    renderRow(tabs, <span>88%</span>);
    const speed = screen.getByText("88%");
    expect(screen.getByText("Babylon").compareDocumentPosition(speed) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(speed.compareDocumentPosition(screen.getByRole("button", { name: "A - Intro" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("without tabs, is just the title and its speed, the title not held to part of the row", () => {
    renderRow([], <span>88%</span>);
    expect(screen.getAllByRole("button")).toHaveLength(1); // the row itself
    expect(screen.getByText("88%")).toBeTruthy();
    expect(screen.getByText("Babylon").className).not.toContain("max-w");
  });
});
