import { WINDOW_IDS } from "../../../src/types/meta-windows";
import type { WindowId } from "../../../src/types/meta-windows";

const hasEveryWindow = <T>(value: Record<string, T>): value is Record<WindowId, T> =>
  WINDOW_IDS.every((window) => window in value);

export const windowRecord = <T>(build: (window: WindowId) => T): Record<WindowId, T> => {
  const windows: Record<string, T> = Object.fromEntries(
    WINDOW_IDS.map((window) => [window, build(window)])
  );
  if (!hasEveryWindow(windows)) throw new Error("missing window artefact");
  return windows;
};
