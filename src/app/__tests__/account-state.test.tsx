import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useAccountState, windowAllowedForAccount } from "../use-is-premium";
describe("windowAllowedForAccount ladder", () => {
  it("gives guests 30d only and loading the guest rung", () => {
    expect(windowAllowedForAccount("guest", "30d")).toBe(true);
    expect(windowAllowedForAccount("guest", "20d")).toBe(false);
    expect(windowAllowedForAccount("loading", "30d")).toBe(true);
    expect(windowAllowedForAccount("loading", "10d")).toBe(false);
  });

  it("adds 20d for free accounts and everything for supporters", () => {
    expect(windowAllowedForAccount("free", "20d")).toBe(true);
    expect(windowAllowedForAccount("free", "10d")).toBe(false);
    expect(windowAllowedForAccount("supporter", "all")).toBe(true);
  });
});

describe("useAccountState", () => {
  it("stays loading without providers, which is the guest-safe rung", () => {
    expect(renderHook(() => useAccountState()).result.current).toBe("loading");
  });
});
