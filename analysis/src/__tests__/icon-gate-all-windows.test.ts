import { expect, it } from "vitest";
import { assertAllWindowIconIdsKnown } from "../get-best-decks";
import type { PipelinePartialDeck } from "../../../src/types/pipeline-data";
import type { WindowId } from "../../../src/types/meta-windows";
import type { WindowArtefacts } from "../utils/build-window-artefacts";

const deck = (name: string): PipelinePartialDeck => ({
  name,
  lists: [],
  popularity: 0,
  percentOfGames: 0,
  score: 0,
  expectedWinRate: 0,
  fieldCoverage: 0,
  powerScore: null,
  freqScore: 0,
  metaScore: null,
});

const healthy = deck("greninja-ex-b1-073&greninja-a1-089");
const invalid = deck("qa-unknown-zz-999&greninja-a1-089");

const artefact = (invalidWindows: readonly WindowId[], window: WindowId): WindowArtefacts => ({
  bestDecks: invalidWindows.includes(window) ? [healthy, invalid] : [healthy],
  metaShare: { generatedAt: "", windowDays: null, decks: [] },
  matchupData: {},
});

const artefacts = (invalidWindows: readonly WindowId[]): Record<WindowId, WindowArtefacts> => ({
  "10d": artefact(invalidWindows, "10d"),
  "20d": artefact(invalidWindows, "20d"),
  "30d": artefact(invalidWindows, "30d"),
  all: artefact(invalidWindows, "all"),
});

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
