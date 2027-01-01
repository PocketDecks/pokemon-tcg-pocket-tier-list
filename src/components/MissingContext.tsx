import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

interface MissingContextType {
  missing: string[];
  /// Copies marked missing per card id.
  missingCounts: Record<string, number>;
  addMissing: (ids: string[]) => void;
  canUndo: boolean;
  undoMissing: () => void;
  lastRemovedId: string | null;
}

export const MissingContext = createContext<MissingContextType>({
  missing: [],
  missingCounts: {},
  addMissing: () => {},
  canUndo: false,
  undoMissing: () => {},
  lastRemovedId: null,
});

interface Props {
  children: ReactNode;
}

const STORAGE_KEY = "pd-missing-v1";
const HISTORY_KEY = "pd-missing-history-v1";

const loadMissing = (): string[] => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((id) => typeof id === "string") ? parsed : [];
  } catch {
    return [];
  }
};

const loadHistory = (): string[][] => {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((batch) => Array.isArray(batch) && batch.every((id) => typeof id === "string"))
      ? parsed
      : [];
  } catch {
    return [];
  }
};

const MissingContextProvider = ({ children }: Props) => {
  const [missing, setMissing] = useState<string[]>(loadMissing);
  // Each entry is one remove action (e.g. ["a1-001", "a1-001"] when both
  // copies of a card were cut). Undo pops the most recent batch. The history
  // persists with the marks so the recovery action survives a reload,
  // including the screen where no buildable variants remain.
  const [history, setHistory] = useState<string[][]>(loadHistory);

  useEffect(() => {
    // storage access itself may be denied: the reads happen inside their own
    // guard so a SecurityError on the getter or a read degrades to
    // session-only persistence instead of unmounting the hydrated client
    let previousMarks: string | null;
    let previousHistory: string | null;
    try {
      previousMarks = window.localStorage.getItem(STORAGE_KEY);
      previousHistory = window.localStorage.getItem(HISTORY_KEY);
    } catch {
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(missing));
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      // storage may be unavailable or full: the failed write must not leave a
      // half-saved pair, so the previously saved state is restored whole; the
      // most recent Undo batch then survives a reload intact
      try {
        if (previousMarks === null) window.localStorage.removeItem(STORAGE_KEY);
        else window.localStorage.setItem(STORAGE_KEY, previousMarks);
        if (previousHistory === null) window.localStorage.removeItem(HISTORY_KEY);
        else window.localStorage.setItem(HISTORY_KEY, previousHistory);
      } catch {
        // storage unusable; marks stay for the session only
      }
    }
  }, [missing, history]);

  const addMissing = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setMissing((prev) => [...prev, ...ids]);
    setHistory((prev) => [...prev, ids]);
  }, []);

  const undoMissing = useCallback(() => {
    const lastBatch = history.at(-1);
    if (lastBatch) {
      setMissing((prev) => {
        const next = [...prev];
        for (const id of lastBatch) {
          const index = next.lastIndexOf(id);
          if (index !== -1) next.splice(index, 1);
        }
        return next;
      });
      setHistory((prev) => prev.slice(0, -1));
      return;
    }
    // Marks from a version before the history key existed (or with a corrupt
    // or inconsistent history) stay recoverable: the whole current batch is
    // treated as one user removal. No replacement batch is stored, so the
    // exhausted history cannot leave an Undo that has nothing left to remove.
    if (missing.length === 0) return;
    setMissing([]);
    setHistory([]);
  }, [history, missing]);

  const missingCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const id of missing) counts[id] = (counts[id] || 0) + 1;
    return counts;
  }, [missing]);

  const lastBatch = history.at(-1);
  const lastRemovedId = lastBatch ? lastBatch[0] : null;

  const value = useMemo(
    () => ({
      missing,
      missingCounts,
      addMissing,
      canUndo: history.length > 0 || missing.length > 0,
      undoMissing,
      lastRemovedId,
    }),
    [missing, missingCounts, history, addMissing, undoMissing, lastRemovedId]
  );

  return (
    <MissingContext.Provider value={value}>
      {children}
    </MissingContext.Provider>
  );
};

export default MissingContextProvider;
