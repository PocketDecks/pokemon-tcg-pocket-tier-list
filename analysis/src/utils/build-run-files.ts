import { DEFAULT_WINDOW, WINDOW_IDS, PREMIUM_WINDOWS, isPremiumWindow, windowArtefactName, windowDataFile } from "../../../src/types/meta-windows";
import type { WindowId } from "../../../src/types/meta-windows";
import type { WindowArtefacts } from "./build-window-artefacts";
import { premiumFilePath, premiumVersion, renderDataVersion, splitWindowArtefacts } from "./premium-artefacts";
import type { JsonValue } from "../../../src/app/json";
import {
  buildPremiumDeckSlugs,
  PREMIUM_DECK_SLUGS_FILE,
  renderPremiumDeckSlugs,
} from "./premium-deck-slugs";

export const buildRunFiles = ({
  artefacts,
  trendsByWindow,
  cardScoresByWindow,
  today,
  premiumDir,
}: {
  artefacts: Record<WindowId, WindowArtefacts>;
  trendsByWindow: Record<WindowId, JsonValue>;
  cardScoresByWindow: Record<WindowId, JsonValue>;
  today: Date;
  premiumDir: string;
}) => {
  const { publicFiles, premiumFiles } = splitWindowArtefacts(artefacts);
  const extraPremium: Record<string, string> = {};
  const statsFiles: Record<string, string> = {};
  for (const window of WINDOW_IDS) {
    const trendsContent = JSON.stringify(trendsByWindow[window], null, 2);
    const scoresContent = JSON.stringify(cardScoresByWindow[window], null, 2);
    if (isPremiumWindow(window)) {
      extraPremium[premiumFilePath(windowArtefactName("historical-trends", window), premiumDir)] = trendsContent;
      extraPremium[premiumFilePath(windowArtefactName("card-scores", window), premiumDir)] = scoresContent;
      continue;
    }
    statsFiles[`../public/data/${windowDataFile("historical-trends", window)}`] = trendsContent;
    statsFiles[`../public/data/${windowDataFile("card-scores", window)}`] = scoresContent;
  }
  return {
    ...publicFiles,
    ...statsFiles,
    ...Object.fromEntries(
      Object.entries(premiumFiles).map(([name, content]) => [
        premiumFilePath(name, premiumDir),
        content,
      ])
    ),
    ...extraPremium,
    "../public/data/data-version.json": renderDataVersion(premiumVersion({
      ...premiumFiles,
      ...Object.fromEntries(
        Object.entries(extraPremium).map(([pathKey, content]) => [
          pathKey.slice(pathKey.lastIndexOf("/") + 1, -".json".length),
          content,
        ])
      ),
    })),
    [PREMIUM_DECK_SLUGS_FILE]: renderPremiumDeckSlugs(
      buildPremiumDeckSlugs(
        Object.fromEntries(WINDOW_IDS.map((window) => [window, artefacts[window].bestDecks])),
        DEFAULT_WINDOW,
        PREMIUM_WINDOWS
      )
    ),
    "../public/data/historical-trends.json": JSON.stringify(trendsByWindow[DEFAULT_WINDOW], null, 2),
    "../public/data/card-scores.json": JSON.stringify(cardScoresByWindow[DEFAULT_WINDOW], null, 2),
    "../src/app/last-updated.ts": `export const LAST_UPDATED = new Date("${today.toISOString()}");`,
  };
};
