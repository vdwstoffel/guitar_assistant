// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import PlayerDock from "./PlayerDock";

afterEach(cleanup);

describe("PlayerDock", () => {
  it("collapses to nothing when closed", () => {
    render(<PlayerDock open={false}><div>player</div></PlayerDock>);
    const dock = screen.getByText("player").parentElement!;
    expect(dock.className).toContain("h-0");
    expect(dock.className).not.toContain("h-[30vh]");
  });

  it("takes its height when open", () => {
    render(<PlayerDock open={true}><div>player</div></PlayerDock>);
    expect(screen.getByText("player").parentElement!.className).toContain("h-[30vh]");
  });
});
