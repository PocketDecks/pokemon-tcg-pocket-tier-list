/** Guest collection persistence: a fresh visitor starts empty, marks survive a
 * reload through local storage, Undo pops the most recent batch, and denied
 * storage degrades to session-only marks without crashing. Local storage is
 * per-browser: no synchronisation across accounts, browsers or devices is
 * claimed or implemented. */
import { useContext, useEffect, useRef, type ReactNode } from "react";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { act, render } from "@testing-library/react";
import MissingContextProvider, { MissingContext } from "../MissingContext";

const Probe = ({ onReady }: { onReady: (state: { counts: Record<string, number>; canUndo: boolean }) => void }) => {
  const { missingCounts, canUndo } = useContext(MissingContext);
  useEffect(() => {
    onReady({ counts: missingCounts, canUndo });
  }, [onReady, missingCounts, canUndo]);
  return null;
};

const MarkOnce = ({ ids }: { ids: readonly string[] }) => {
  const { addMissing } = useContext(MissingContext);
  const fired = useRef(false);
  useEffect(() => {
    if (fired.current || ids.length === 0) return;
    fired.current = true;
    addMissing([...ids]);
  }, [addMissing, ids]);
  return null;
};

const renderProbe = (onReady: Parameters<typeof Probe>[0]["onReady"]): void => {
  act(() => {
    render(
      <MissingContextProvider>
        <Probe onReady={onReady} />
      </MissingContextProvider>
    );
  });
};

const read = (key: string): string | null => window.localStorage.getItem(key);
const stringArray = (value: unknown): string[] | null => {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") return null;
    out.push(entry);
  }
  return out;
};

const readJson = (key: string): string[] | string[][] | null => {
  const value: unknown = JSON.parse(read(key) ?? "null");
  if (value === null) return null;
  const strings = stringArray(value);
  if (strings !== null) return strings;
  if (!Array.isArray(value)) throw new Error(`${key} is not an array`);
  const batches: string[][] = [];
  for (const entry of value) {
    const batch = stringArray(entry);
    if (batch === null) throw new Error(`${key} has an unexpected shape`);
    batches.push(batch);
  }
  return batches;
};
const lastCall = <T extends unknown[]>(mock: { mock: { calls: T[] } }): T => {
  const call = mock.mock.calls.at(-1);
  if (!call) throw new Error("expected a call");
  return call;
};

beforeEach(() => {
  window.localStorage.clear();
});

describe("guest collection persistence", () => {
  it("starts a fresh guest with no marks and no undo", () => {
    const ready = vi.fn();
    renderProbe(ready);
    const last = lastCall(ready)[0];
    expect(last.counts).toEqual({});
    expect(last.canUndo).toBe(false);
  });

  it("writes saved marks and history so they survive a reload", () => {
    act(() => {
      render(
        <MissingContextProvider>
          <MarkOnce ids={["b2b-007"]} />
        </MissingContextProvider>
      );
    });
    expect(readJson("pd-missing-v1")).toEqual(["b2b-007"]);
    expect(readJson("pd-missing-history-v1")).toEqual([["b2b-007"]]);
    // a reload: a brand-new provider over the same storage
    const ready = vi.fn();
    renderProbe(ready);
    const last = lastCall(ready)[0];
    expect(last.counts).toEqual({ "b2b-007": 1 });
    expect(last.canUndo).toBe(true);
  });

  it("undo pops the most recent batch, in memory and in storage, and survives another reload", () => {
    const undoRef: { current: () => void } = { current: () => {} };
    const Harness = ({ children }: { children: ReactNode }) => {
      const { undoMissing } = useContext(MissingContext);
      useEffect(() => {
        undoRef.current = undoMissing;
      }, [undoMissing]);
      return <>{children}</>;
    };
    act(() => {
      render(
        <MissingContextProvider>
          <Harness>
            <MarkOnce ids={["b2b-007"]} />
            <MarkOnce ids={["c1-018"]} />
          </Harness>
        </MissingContextProvider>
      );
    });
    expect(readJson("pd-missing-v1")).toEqual(["b2b-007", "c1-018"]);
    act(() => {
      undoRef.current();
    });
    expect(readJson("pd-missing-v1")).toEqual(["b2b-007"]);
    expect(readJson("pd-missing-history-v1")).toEqual([["b2b-007"]]);
    const ready = vi.fn();
    renderProbe(ready);
    const last = lastCall(ready)[0];
    expect(last.counts).toEqual({ "b2b-007": 1 });
    expect(last.canUndo).toBe(true);
  });

  it("restores two stored batches, then undo removes only the newest with live counts", () => {
    // two separate batches are written while mounted
    act(() => {
      render(
        <MissingContextProvider>
          <MarkOnce ids={["b2b-007"]} />
        </MissingContextProvider>
      );
    });
    act(() => {
      render(
        <MissingContextProvider>
          <MarkOnce ids={["c1-018"]} />
        </MissingContextProvider>
      );
    });
    expect(readJson("pd-missing-history-v1")).toEqual([["b2b-007"], ["c1-018"]]);
    // a reload reads BOTH batches back: one undo removes only the newest,
    // and the probe's live counts must reflect the remaining marks directly
    const ready = vi.fn();
    renderProbe(ready);
    const restored = lastCall(ready)[0];
    expect(restored.counts).toEqual({ "b2b-007": 1, "c1-018": 1 });
    expect(restored.canUndo).toBe(true);
    const undoRef: { current: () => void } = { current: () => {} };
    const Harness = ({ children }: { children: ReactNode }) => {
      const { undoMissing } = useContext(MissingContext);
      useEffect(() => {
        undoRef.current = undoMissing;
      }, [undoMissing]);
      return <>{children}</>;
    };
    act(() => {
      render(
        <MissingContextProvider>
          <Harness>
            <Probe onReady={ready} />
          </Harness>
        </MissingContextProvider>
      );
    });
    act(() => {
      undoRef.current();
    });
    // the LIVE view (the still-mounted probe) shows the undo took effect:
    // one mark left and one batch remaining to undo
    const afterUndo = lastCall(ready)[0];
    expect(afterUndo.counts).toEqual({ "b2b-007": 1 });
    expect(afterUndo.canUndo).toBe(true);
    expect(readJson("pd-missing-history-v1")).toEqual([["b2b-007"]]);
    expect(readJson("pd-missing-v1")).toEqual(["b2b-007"]);
  });

  it("degrades to session-only marks when storage denies access", () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    try {
      const ready = vi.fn();
      // the probe sits inside the provider it observes, so the reported state
      // is this provider's in-memory count, not another instance's
      act(() => {
        render(
          <MissingContextProvider>
            <Probe onReady={ready} />
            <MarkOnce ids={["b2b-007"]} />
          </MissingContextProvider>
        );
      });
      expect(ready).toHaveBeenCalled();
      expect(lastCall(ready)[0]).toEqual({ counts: { "b2b-007": 1 }, canUndo: true });
      // nothing was written and nothing threw: the marks live for the session
      // only, and reads are denied just like writes
      let stored: string | null = null;
      try {
        stored = read("pd-missing-v1");
      } catch {
        stored = "denied";
      }
      expect(stored).toBe("denied");
      const secondReady = vi.fn();
      renderProbe(secondReady);
      // a reload therefore starts empty again; no synchronisation is claimed
      expect(lastCall(secondReady)[0].counts).toEqual({});
    } finally {
      getItem.mockRestore();
      setItem.mockRestore();
    }
  });
});
