import { describe, expect, it, vi } from "vitest";
import { runHomeAction } from "./homeActions";

const response = (status: number) => ({ ok: status >= 200 && status < 300, status }) as Response;

describe("runHomeAction", () => {
  it("refreshes after a saved action", async () => {
    const refresh = vi.fn();
    await runHomeAction(async () => response(200), refresh);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("still refreshes when the server refuses, so a gone item drops out, then reports it", async () => {
    const refresh = vi.fn();
    await expect(runHomeAction(async () => response(404), refresh)).rejects.toThrow("404");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("reports a request that never reached the server", async () => {
    const refresh = vi.fn();
    await expect(runHomeAction(async () => { throw new TypeError("Failed to fetch"); }, refresh)).rejects.toThrow("Failed to fetch");
  });
});
