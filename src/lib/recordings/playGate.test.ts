import { describe, it, expect } from "vitest";
import { createPlayGate } from "./playGate";

describe("createPlayGate", () => {
  it("lets a play through when nothing cancelled it while it loaded", () => {
    const gate = createPlayGate();
    const ticket = gate.begin();
    expect(gate.isCurrent(ticket)).toBe(true);
  });

  it("stops a pending play once pause cancels it", () => {
    const gate = createPlayGate();
    const ticket = gate.begin();
    gate.cancel();
    expect(gate.isCurrent(ticket)).toBe(false);
  });

  it("only the newest play is current", () => {
    const gate = createPlayGate();
    const first = gate.begin();
    const second = gate.begin();
    expect(gate.isCurrent(first)).toBe(false);
    expect(gate.isCurrent(second)).toBe(true);
  });
});
