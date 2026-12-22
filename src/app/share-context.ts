import { formatRankingsTimestamp } from "./format-rankings-date";
import { LAST_UPDATED } from "./last-updated";
import { META_WINDOW_LABEL_KEYS } from "./meta-window";
import { ALL_EXPANSIONS } from "./constants";
import { expansionCode, newestExpansion } from "./expansion-policy.mjs";
import type { WindowId } from "../types/meta-windows";

export const buildShareContextLine = (
  t: (key: string, options?: Record<string, string>) => string,
  language: string,
  window: WindowId
): string => {
  const newest = newestExpansion(ALL_EXPANSIONS);
  const label = t(META_WINDOW_LABEL_KEYS[window], window === "all" ? { id: newest ? expansionCode(newest.id) : "" } : undefined);
  return `${label} · ${t("lastUpdated")} ${formatRankingsTimestamp(LAST_UPDATED, language)}`;
};
