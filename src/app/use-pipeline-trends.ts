import { useQuery } from "@tanstack/react-query";
import type { PipelineTrendRow } from "../types/pipeline-data";
import type { WindowId } from "../types/meta-windows";
import { useMetaWindow } from "./use-meta-window";
import { useAccountState, windowAllowedForAccount } from "./use-is-premium";
import { loadWindowArtefact } from "./meta-window";
import { trendsKey } from "./query-keys";

const isTrendRow = (value: unknown): value is PipelineTrendRow => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  if (!("date" in value) || typeof value.date !== "string") return false;
  return Object.entries(value).every(([key, item]) =>
    key === "date" || typeof item === "string" || typeof item === "number"
  );
};

// Windowed trends follow the active window and the account ladder. A window
// the account may not read reports unavailable instead of another window's rows.
const loadTrends = async (window: WindowId): Promise<PipelineTrendRow[]> => {
  const data = await loadWindowArtefact("historical-trends", window);
  if (!Array.isArray(data)) {
    throw new Error(`historical-trends for ${window} has an invalid row shape`);
  }
  const rows: PipelineTrendRow[] = [];
  for (const row of data) {
    if (!isTrendRow(row)) {
      throw new Error(`historical-trends for ${window} has an invalid row shape`);
    }
    rows.push(row);
  }
  return rows;
};

const usePipelineTrends = () => {
  const { window } = useMetaWindow();
  const account = useAccountState();
  const allowed = windowAllowedForAccount(account, window);
  const query = useQuery<PipelineTrendRow[], Error>({
    queryKey: trendsKey(window),
    retry: false,
    staleTime: Infinity,
    enabled: allowed,
    queryFn: () => loadTrends(window),
  });

  return {
    rows: query.data ?? [],
    isLoading: allowed && query.isPending,
    locked: account !== "loading" && !allowed,
    failed: account !== "loading" && allowed && query.isError,
    unavailableWindow: account === "loading" || allowed ? null : window,
  };
};

export default usePipelineTrends;
