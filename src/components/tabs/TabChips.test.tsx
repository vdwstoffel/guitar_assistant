// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import TabChips from "./TabChips";

afterEach(cleanup);

describe("TabChips", () => {
  it("never strikes a chip without a played-today rule (Lessons)", () => {
    render(
      <TabChips
        tabs={[{ id: "v", name: "Verse", speed: 100, kind: "alphatex", lastPlayed: new Date().toISOString() }]}
        rowTitle="Babylon"
        onOpen={vi.fn()}
      />,
    );
    const chip = screen.getByRole("button", { name: "Verse" });
    expect(within(chip).getByText("Verse").className).not.toContain("line-through");
  });
});
