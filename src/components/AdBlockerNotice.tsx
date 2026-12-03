/** Adblocker notice: same gates as before (ads state, blocked probe), new copy.
 * One message and one CTA are drawn per page visit; the shiny CTA carries the
 * game-style actions, with POKéMON resolving the live public default leader. */
import { useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import useAdBlocked from "../ads/useAdBlocked";
import useAdsState from "../ads/useAdsState";
import { drawForThisPageVisit } from "../ads/adblock-draw";
import { publicLeaderDeck } from "../ads/public-leader";
import { newestExpansion } from "../app/expansion-policy.mjs";
import useExpansions from "../app/use-expansions";
import { fetchBestDecks } from "../app/deck-payload";
import { decksKey } from "../app/query-keys";
import { DEFAULT_WINDOW } from "../types/meta-windows";
import { useMetaWindow } from "../app/use-meta-window";
import { deckHref } from "../app/deck-window-link";
import { KOFI_URL } from "../app/constants";
import { LocaleLink } from "../app/locale-link";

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
  const draw = useMemo(() => drawForThisPageVisit(), []);
  const expansions = useExpansions();
  const { window: metaWindow } = useMetaWindow();
  // Shares the provider's query key, so the public feed is never fetched
  // twice; it is only read once the notice can actually render.
  const { data: rawDecks = null } = useQuery({
    queryKey: decksKey(DEFAULT_WINDOW),
    queryFn: () => fetchBestDecks(DEFAULT_WINDOW),
    enabled: metaWindow === DEFAULT_WINDOW && blocked,
  });
  const leader = useMemo(
    () => (rawDecks ? publicLeaderDeck(rawDecks, newestExpansion(expansions)?.id ?? null) : null),
    [rawDecks, expansions]
  );
  if (!blocked) return null;

  return (
    <Notice>
      <Card data-testid="adblock-notice">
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
            {leader && <Action to={deckHref(leader.id, DEFAULT_WINDOW)}>POKéMON</Action>}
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
