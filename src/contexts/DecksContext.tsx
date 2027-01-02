import React, { createContext, useContext, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { UNSAFE_LocationContext } from "react-router";
import { splitLocale } from "../app/locale-route";
import useMissing from "../app/use-missing";
import useFilters from "../app/use-filters";
import { useAccountState, windowAllowedForAccount } from "../app/use-is-premium";
import type { AccountState } from "../app/use-is-premium";
import type { CardType } from "../app/cards-api";
import useExpansions from "../app/use-expansions";
import { newestExpansion } from "../app/expansion-policy.mjs";
import type {
  MetaShareEntry,
  PipelineMetaShare,
  PipelinePartialDeck,
} from "../types/pipeline-data";
import type { FullDeckType, MatchupType } from "../app/deck-types";
import { settleAllNewShares } from "../app/meta-share-window";
import { buildDecks } from "../app/build-decks";
import { rawDeckId, resolveDeckDetail } from "../app/deck-resolution";
import {
  fetchBestDecks,
  fetchMatchupData,
  loadMetaShare,
  sanitiseMatchupData,
} from "../app/deck-payload";
import { getScoreBaseline } from "../app/score-baseline";
import type { ScoreBaseline } from "../app/score-baseline";
import {
  DEFAULT_WINDOW,
  isPremiumWindow,
} from "../types/meta-windows";
import type { WindowId } from "../types/meta-windows";
import type { ArtefactTier } from "../app/meta-window";
import { PremiumAccessError } from "../app/premium-data";
import { decksKey, matchupsKey, metaShareKey } from "../app/query-keys";
import { useMetaWindow } from "../app/use-meta-window";

export type { CardType };
export type { FullDeckType };
export type { MatchupType };
export { sanitiseMatchupData };

interface DecksShared {
  rawDecks: PipelinePartialDeck[] | null;
  currentDeckIds?: readonly string[] | null;
  metaShare: PipelineMetaShare | null;
  metaShareBySlug: Record<string, MetaShareEntry> | null;
  metaShareUnavailable?: boolean;
}

/// `ready` is the only state with a deck list; `error` is reported only while
/// there is none. `scoreBaseline` is null when no deck has a finite power score.
export type DecksState = DecksShared &
  (
    | { status: "loading"; decks: null; scoreBaseline: null }
    | { status: "error"; decks: null; scoreBaseline: null; error: Error }
    | { status: "ready"; decks: FullDeckType[]; scoreBaseline: ScoreBaseline | null }
  );

const DecksContext = createContext<DecksState | undefined>(undefined);

export const DecksProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { missingCounts } = useMissing();
  const { energy, pokemonType, pokemonTypeMode, builtOnEnergy, includeEx, deckAmount, sortBy, latestExpansionCards } = useFilters();
  const expansions = useExpansions();
  const { window } = useMetaWindow();
  // The privacy page is static and must not pull the ranking feeds. Gate
  // both queries on the route; navigating away re-enables them, and the
  // query cache means a return visit does not refetch. Tests render the
  // provider without a router, so a missing location keeps the old
  // always-fetch behaviour.
  const feedsEnabled = useFeedsEnabled();

  const { data: rawDecks = null, error: decksError } = useDecksData(window, feedsEnabled);
  useFallbackWhenDenied(decksError);
  const shareQuery = useMetaShareData(window, feedsEnabled);
  // Share data is optional: a failed load reads as no share data.
  const metaShare = shareQuery.isError ? null : (shareQuery.data ?? null);

  const scoreBaseline = useMemo(
    () => (rawDecks ? getScoreBaseline(rawDecks) : null),
    [rawDecks]
  );

  const settledMetaShare = useMemo<PipelineMetaShare | null>(() => {
    if (!metaShare) return null;
    return { ...metaShare, decks: settleAllNewShares(metaShare.decks) };
  }, [metaShare]);

  const currentDeckIds = useMemo(
    () => (rawDecks ? rawDecks.map(rawDeckId) : null),
    [rawDecks]
  );

  const metaShareBySlug = useMemo(() => {
    if (!settledMetaShare) return null;
    return Object.fromEntries(
      settledMetaShare.decks.map((d) => [d.name, d])
    ) as Record<string, MetaShareEntry>;
  }, [settledMetaShare]);

  const latestExpansionId = useMemo(
    () => newestExpansion(expansions)?.id ?? null,
    [expansions]
  );

  const decks = useMemo(() => {
    if (!rawDecks) return null;
    return buildDecks(rawDecks, {
      missingCounts,
      energy,
      pokemonType,
      pokemonTypeMode,
      builtOnEnergy,
      includeEx,
      deckAmount,
      sortBy,
      latestExpansionId,
      latestExpansionCards,
      applyPairedTrim: energy === null && pokemonType === null && builtOnEnergy === null,
    });
  }, [
    rawDecks,
    missingCounts,
    energy,
    pokemonType,
    pokemonTypeMode,
    builtOnEnergy,
    includeEx,
    deckAmount,
    sortBy,
    latestExpansionCards,
    latestExpansionId,
  ]);

  const value = useMemo<DecksState>(() => {
    const shared = {
      rawDecks,
      currentDeckIds,
      metaShare: settledMetaShare,
      metaShareBySlug,
      metaShareUnavailable: shareQuery.isError,
    };
    if (decks !== null) {
      return { ...shared, status: "ready", decks, scoreBaseline };
    }
    if (decksError) {
      return { ...shared, status: "error", decks: null, scoreBaseline: null, error: decksError };
    }
    return { ...shared, status: "loading", decks: null, scoreBaseline: null };
  }, [
    decks,
    rawDecks,
    currentDeckIds,
    scoreBaseline,
    settledMetaShare,
    metaShareBySlug,
    shareQuery.isError,
    decksError,
  ]);

  return (
    <DecksContext.Provider value={value}>{children}</DecksContext.Provider>
  );
};

export const useDecks = () => {
  const context = useContext(DecksContext);
  if (context === undefined) {
    throw new Error("useDecks must be used within a DecksProvider");
  }
  return context;
};

export const useMatchups = (enabled = true) => {
  const { window } = useMetaWindow();
  const account = useAccountState();
  const queryOptions = windowQueryOptions(window, account);
  const { data, isLoading, error } = useQuery({
    queryKey: matchupsKey(window),
    queryFn: () => fetchMatchupData(window),
    retry: 1,
    ...queryOptions,
    enabled: queryOptions.enabled && enabled,
  });
  useFallbackWhenDenied(error);
  return { matchupsByName: data ?? null, loading: isLoading, error: error ?? null };
};

/// Detail-page deck resolution. Kept out of the provider so only deck pages
/// pay for it, but sharing the provider's query keys means no extra fetches.
export const useDeckDetail = (
  deckId: string | undefined,
  missingCounts: Record<string, number>
) => {
  const { window } = useMetaWindow();
  const { data: rawDecks } = useDecksData(window);
  return useMemo(() => {
    if (!rawDecks || !deckId) {
      return { deck: null, extinct: false };
    }
    const resolved = resolveDeckDetail(rawDecks, deckId, missingCounts);
    return {
      deck: resolved?.deck ?? null,
      extinct: resolved?.extinct ?? false,
    };
  }, [rawDecks, deckId, missingCounts]);
};

// The server refused a Supporter read even though the entitlement said yes
// (for example a grant that was revoked in the meantime): show the public window.
const useFallbackWhenDenied = (error: Error | null) => {
  const { setWindow } = useMetaWindow();
  useEffect(() => {
    if (error instanceof PremiumAccessError) setWindow(DEFAULT_WINDOW);
  }, [error, setWindow]);
};

const PREMIUM_LOAD_ATTEMPTS = 3;

const retryUnlessDenied = (failureCount: number, error: Error): boolean =>
  !(error instanceof PremiumAccessError) && failureCount < PREMIUM_LOAD_ATTEMPTS - 1;

const windowQueryOptions = (window: WindowId, account: AccountState, feedsEnabled = true) => {
  const enabled = windowAllowedForAccount(account, window) && feedsEnabled;
  return isPremiumWindow(window)
    ? { enabled, retry: retryUnlessDenied }
    : { enabled };
};

const tierOf = (account: AccountState): ArtefactTier =>
  account === "supporter" ? "full" : "public";

const useFeedsEnabled = () => {
  // The location context defaults to null outside a router, which is how
  // the provider's tests render it; keep fetching in that case.
  const location = useContext(UNSAFE_LocationContext)?.location;
  if (!location) return true;
  const { rest } = splitLocale(location.pathname);
  return rest !== "/privacy" && rest !== "/privacy/";
};

const useDecksData = (window: WindowId, feedsEnabled = true) => {
  const account = useAccountState();
  return useQuery({
    queryKey: decksKey(window),
    queryFn: () => fetchBestDecks(window),
    ...windowQueryOptions(window, account, feedsEnabled),
  });
};

const useMetaShareData = (window: WindowId, feedsEnabled = true) => {
  const account = useAccountState();
  const tier = tierOf(account);
  return useQuery({
    queryKey: metaShareKey(window, tier),
    queryFn: () => loadMetaShare(window, tier),
    ...windowQueryOptions(window, account, feedsEnabled),
    // Two retries for a failed share load; a denied premium read is not retried.
    retry: retryUnlessDenied,
  });
};
