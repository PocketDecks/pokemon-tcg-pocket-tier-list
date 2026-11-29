import { expect, it } from "vitest";
import { assertAllWindowIconIdsKnown } from "../get-best-decks";
import type { PipelinePartialDeck } from "../../../src/types/pipeline-data";
import type { WindowId } from "../../../src/types/meta-windows";
import type { WindowArtefacts } from "../utils/build-window-artefacts";

const healthy = { name: "greninja-ex-b1-073&greninja-a1-089", lists: [] } as unknown as PipelinePartialDeck;
const invalid = { name: "qa-unknown-zz-999&greninja-a1-089", lists: [] } as unknown as PipelinePartialDeck;

const artefacts = (invalidWindows: readonly WindowId[]): Record<WindowId, WindowArtefacts> =>
  Object.fromEntries(
    (["10d", "20d", "30d", "all"] as const).map((window) => [
      window,
      { bestDecks: invalidWindows.includes(window) ? [healthy, invalid] : [healthy] },
    ])
  ) as unknown as Record<WindowId, WindowArtefacts>;

it("accepts a snapshot with known icon ids in every window", () => {
  expect(() => assertAllWindowIconIdsKnown(artefacts([]))).not.toThrow();
});

it.each(["10d", "20d", "30d", "all"] as const)(
  "refuses an unknown icon id in the %s window",
  (window) => {
    expect(() => assertAllWindowIconIdsKnown(artefacts([window]))).toThrow(
      "Icon card not found in API: zz-999"
    );
  }
);
