import { formatRankingsTimestamp } from "./format-rankings-date";
import { LAST_UPDATED } from "./last-updated";
import { META_WINDOW_LABEL_KEYS } from "./meta-window";
import type { WindowId } from "../types/meta-windows";

export const buildShareContextLine = (
  t: (key: string, options?: Record<string, string>) => string,
  language: string,
  window: WindowId
): string =>
  `${t(META_WINDOW_LABEL_KEYS[window])} · ${t("lastUpdated")} ${formatRankingsTimestamp(LAST_UPDATED, language)}`;
