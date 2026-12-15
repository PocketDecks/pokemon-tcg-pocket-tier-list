import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router";
import { DECK_ARCHIVE, archiveForHub } from "../../app/deck-archive";
import { resolveDeckDetail } from "../../app/deck-resolution";
import { premiumWindowsForSlug } from "../../app/premium-deck-slugs";
import { useDecks } from "../../app/use-decks";
import useIsPremium from "../../app/use-is-premium";
import { useMetaWindow } from "../../app/use-meta-window";
import { useLocaleHref } from "../../app/locale-link";
import DeckDetailPage from "./DeckDetailPage";
import DeckHubPage from "./DeckHubPage";
import DeckPageSkeleton from "./DeckPageSkeleton";
import DeckPremiumGate from "./DeckPremiumGate";
import DeckLoadError from "./DeckLoadError";
import { WindowToggleBar } from "../../components/WindowToggle";
import { resolveDeckRoute } from "./resolve-deck-route";
import NotFoundPage from "../not-found/NotFoundPage";

const DeckRoute = () => {
  const { deckId = "" } = useParams();
  const { status, decks, rawDecks, currentDeckIds } = useDecks();
  const isPremium = useIsPremium();
  const { window, setWindow } = useMetaWindow();
  const [switchedFor, setSwitchedFor] = useState<string | null>(null);
  const entry = DECK_ARCHIVE.find((candidate) => candidate.variant === deckId);
  const hubHref = useLocaleHref(`/deck/${entry?.hub ?? ""}`);
  const premiumWindows = premiumWindowsForSlug(deckId);
  const route = resolveDeckRoute({
    deckId,
    status,
    decks,
    isPremium,
    premiumWindows,
    window,
    switchedFor,
    entryHub: entry?.hub ?? null,
    hubHasDecks: archiveForHub(deckId).length > 0,
    currentDeckIds,
    hasResolvableDetail: resolveDeckDetail(rawDecks ?? [], deckId, {}) !== null,
  });
  const { switchTo } = route;

  useEffect(() => {
    if (switchTo === null) return;
    setSwitchedFor(deckId);
    setWindow(switchTo);
  }, [switchTo, deckId, setWindow]);

  switch (route.kind) {
    case "skeleton":
      return (
        <>
          <WindowToggleBar />
          <DeckPageSkeleton />
        </>
      );
    case "gate":
      return <DeckPremiumGate />;
    case "detail":
      return <DeckDetailPage />;
    case "error":
      return <DeckLoadError />;
    case "hub":
      return <DeckHubPage />;
    case "redirect":
      return <Navigate replace to={hubHref} />;
    case "not-found":
      return <NotFoundPage />;
  }
};

export default DeckRoute;
