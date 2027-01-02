/** Adblocker notice: same gates as before (ads state, blocked probe), new copy.
 * One message and one CTA are drawn per route; the shiny CTA carries the
 * game-style actions, with POKéMON resolving the live public default leader. */
import { useLayoutEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import useAdBlocked from "../ads/useAdBlocked";
import useAdsState from "../ads/useAdsState";
import { drawForRouteVisit } from "../ads/adblock-draw";
import { publicLeaderDeck } from "../ads/public-leader";
import { newestExpansion } from "../app/expansion-policy.mjs";
import useExpansions from "../app/use-expansions";
import { fetchBestDecks } from "../app/deck-payload";
import { decksKey } from "../app/query-keys";
import { DEFAULT_WINDOW } from "../types/meta-windows";
import { deckHref } from "../app/deck-window-link";
import { isPrivacyRoute, splitLocale } from "../app/locale-route";
import { KOFI_URL } from "../app/constants";
import { LocaleLink } from "../app/locale-link";
import { useMetaWindow } from "../contexts/meta-window-state";

const Notice = styled.div`
  width: 100%;
  display: flex;
  justify-content: center;
  padding: 1.2rem 2rem;

  @media (max-width: 900px) {
    padding: 1rem 1.2rem;
  }
`;

const Card = styled.p`
  max-width: 97rem;
  margin: 0;
  font-size: 1.5rem;
  line-height: 1.6;
  color: var(--white-78);
  text-align: center;

  @media (max-width: 900px) {
    font-size: 1.3rem;
  }
`;

const Link = styled.a`
  color: var(--link);
  text-decoration: underline;
  font-weight: 500;
  font-size: inherit;

  &:hover {
    opacity: 0.8;
  }
`;

const ActionRow = styled.span`
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.4rem 1.2rem;
  margin-left: 0.8rem;
`;

const Action = styled(LocaleLink)`
  color: var(--link);
  font-weight: 700;
  letter-spacing: 0.05em;
`;

const ActionButton = styled.button`
  border: 0;
  background: none;
  padding: 0;
  color: var(--link);
  font: inherit;
  font-weight: 700;
  letter-spacing: 0.05em;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
`;

/** Renders a translated string that may carry <em>…</em> emphasis or a
 * <link>…</link> slot, turning the inner parts into nodes. The split never
 * touches raw HTML, so a translation cannot inject markup. */
const richNodes = (text: string): ReactNode[] => {
  const nodes: ReactNode[] = [];
  const pattern = /<(em|link)>(.*?)<\/\1>/g;
  let position = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > position) {
      nodes.push(<span key={position}>{text.slice(position, match.index)}</span>);
    }
    if (match[1] === "link") {
      nodes.push(
        <Link key={match.index} href={KOFI_URL} target="_blank" rel="noopener noreferrer">
          {match[2]}
        </Link>
      );
    } else {
      nodes.push(<em key={match.index}>{match[2]}</em>);
    }
    position = match.index + match[0].length;
  }
  if (position < text.length) {
    nodes.push(<span key={position}>{text.slice(position)}</span>);
  }
  return nodes;
};

const RichText = ({ text }: { text: string }) => <>{richNodes(text)}</>;

const AdBlockerNotice = () => {
  const { t } = useTranslation();
  const { useReal } = useAdsState();
  const blocked = useAdBlocked(useReal);
  const location = useLocation();
  // One draw per committed route: the locale prefix is not part of the route,
  // so a language change keeps the variant while real navigation redraws. The
  // draw is consumed in an effect, not during render: a suspended navigation
  // that never commits (a lazy page still loading, or a discarded render)
  // must not spend the visit's draw, and a same-route rerender must keep it.
  const route = splitLocale(location.pathname).rest;
  const [draw, setDraw] = useState(() => drawForRouteVisit(route));
  // a layout effect, not a passive one: the state update lands before the
  // browser paints, so a route change never paints the previous route's message,
  // CTA or shiny gate. It still runs only in the commit phase, which a suspended
  // transition never reaches, so a lazy navigation that never commits spends no
  // draw. Deriving the draw during render would fail that second condition.
  useLayoutEffect(() => {
    setDraw(drawForRouteVisit(route));
  }, [route]);
  const expansions = useExpansions();
  // the shiny CTA opens the default ranking's leader, so its activation also
  // selects that ranking: a visitor who arrived on another window would
  // otherwise keep it on the deck page and land on a different feed's detail
  const { window: activeWindow, setWindow } = useMetaWindow();
  // Shares the provider's query key, so the public default feed is never
  // fetched twice regardless of the visitor's window; only the shiny CTA
  // needs the ranking, so other draws request nothing.
  const { data: rawDecks = null } = useQuery({
    queryKey: decksKey(DEFAULT_WINDOW),
    queryFn: () => fetchBestDecks(DEFAULT_WINDOW),
    enabled: blocked && draw.cta === "shiny" && !isPrivacyRoute(route),
  });
  const leader = useMemo(
    () => (rawDecks ? publicLeaderDeck(rawDecks, newestExpansion(expansions)?.id ?? null) : null),
    [rawDecks, expansions]
  );
  if (!blocked) return null;

  return (
    <Notice>
      <Card data-testid="adblock-notice" data-draw={`${draw.message}:${draw.cta}`}>
        <RichText text={t(`adblocker.message${draw.message}`)} />{" "}
        {draw.cta === "share" && t("adblocker.ctaShare")}
        {draw.cta === "kofi" && <RichText text={t("adblocker.ctaKofi")} />}
        {draw.cta === "placeholder1" && t("adblocker.ctaPlaceholder1")}
        {draw.cta === "placeholder2" && t("adblocker.ctaPlaceholder2")}
        {draw.cta === "shiny" && (
          <ActionRow>
            <span>{t("adblocker.ctaShiny")}</span>
            <Action to="/tier-list/">FIGHT</Action>
            <Action to="/expansion-list/">BAG</Action>
            {leader && (
              <Action
                to={deckHref(leader.id, DEFAULT_WINDOW)}
                onClick={(event) => {
                  // a modified or middle click opens the leader in another tab or
                  // window, so the originating tab keeps the window it is on;
                  // only a plain activation in this tab switches the ranking
                  if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  ) {
                    return;
                  }
                  if (activeWindow !== DEFAULT_WINDOW) setWindow(DEFAULT_WINDOW);
                }}
              >
                POKéMON
              </Action>
            )}
            <ActionButton type="button" onClick={() => window.location.reload()} data-testid="adblock-run">
              RUN
            </ActionButton>
          </ActionRow>
        )}
      </Card>
    </Notice>
  );
};

export default AdBlockerNotice;
