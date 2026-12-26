// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import PracticeLayout from "./PracticeLayout";

afterEach(cleanup);

const base = {
  list: <div>the list</div>, player: <div>the player</div>,
  listWidthClass: "xl:w-1/2", panelWidthClass: "xl:w-1/2", markersBar: <div>markers</div>,
};

describe("PracticeLayout", () => {
  it("has no panel column without a panel", () => {
    render(<PracticeLayout {...base} panel={null} />);
    expect(screen.queryByTestId("practice-panel")).toBeNull();
    expect(screen.getByText("the list")).toBeTruthy();
    expect(screen.getByText("the player")).toBeTruthy();
    expect(screen.getByText("markers")).toBeTruthy();
  });

  it("sizes the list and the panel", () => {
    render(<PracticeLayout {...base} listWidthClass="xl:w-1/3" panelWidthClass="xl:w-2/3" panel={<div>the panel</div>} />);
    expect(screen.getByTestId("practice-panel").className).toContain("xl:w-2/3");
    expect(screen.getByTestId("practice-list").className).toContain("xl:w-1/3");
    expect(screen.getByText("the panel")).toBeTruthy();
  });

  it("renders a footer when given one", () => {
    render(<PracticeLayout {...base} panel={null} footer={<nav>mobile nav</nav>} />);
    expect(screen.getByText("mobile nav")).toBeTruthy();
  });
});
