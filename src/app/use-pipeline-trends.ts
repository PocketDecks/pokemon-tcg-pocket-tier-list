import { useQuery } from "@tanstack/react-query";
import { PipelineTrendRow } from "../types/pipeline-data";
import { useMetaWindow } from "./use-meta-window";
import { useAccountState, windowAllowedForAccount } from "./use-is-premium";
import { loadWindowArtefact } from "./meta-window";

// Windowed trends follow the active window and the account ladder. A window
// the account may not read reports unavailable instead of another window's rows.
const loadTrends = async (window: string): Promise<PipelineTrendRow[]> => {
  const data = await loadWindowArtefact("historical-trends", window as never);
  const rows = data as unknown;
  if (
    !Array.isArray(rows) ||
    rows.some(
      (row) =>
        typeof row !== "object" ||
        row === null ||
        typeof (row as PipelineTrendRow).date !== "string"
    )
  ) {
    throw new Error(`historical-trends for ${window} has an invalid row shape`);
  }
  return rows as PipelineTrendRow[];
};

const usePipelineTrends = () => {
  const { window } = useMetaWindow();
  const account = useAccountState();
  const allowed = windowAllowedForAccount(account, window);
  const query = useQuery<PipelineTrendRow[], Error>({
    queryKey: ["historical-trends", window],
    retry: false,
    staleTime: Infinity,
    enabled: allowed,
    placeholderData: (previous) => previous,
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
