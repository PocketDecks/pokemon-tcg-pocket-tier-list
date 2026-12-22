import { useRef } from "react";
import styled from "styled-components";
import { useParams, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import { useDecks } from "../../app/use-decks";
import { dateLocale } from "../../app/format-rankings-date";
import useExpansions from "../../app/use-expansions";
import { CARDS } from "../../app/cards-api";
import { expansionPageData, packNameForSlug } from "../../app/expansion-page-data";
import { cardThumbUrl, onDeckThumbError } from "../../app/deck-thumb";
import { LocaleLink } from "../../app/locale-link";
import useWindowSearchParam from "../../app/use-window-search-param";
import { WindowToggleBar } from "../../components/WindowToggle";
import { expansionCode, isListedExpansion } from "../../app/expansion-policy.mjs";
import { cardHubFor } from "../../app/card-hub";
import DeckCard, { EXPANSION_SECONDARY_SIZES } from "../../components/DeckCard";
import CardPreviewEye from "../../components/CardPreviewEye";
import type { CardType } from "../../app/cards-api";
import NotFoundPage from "../not-found/NotFoundPage";

const Page = styled.div`
  width: 100%;
  max-width: 110rem;
  margin: 0 auto;
  padding: 4rem 2.4rem 8rem;
`;
const Header = styled.header`
  display: grid;
  gap: 1rem;
  margin-bottom: 3.2rem;
`;
const Title = styled.h1`
  font-size: clamp(2.8rem, 5vw, 4.8rem);
  line-height: 1.1;
`;
const Meta = styled.p`
  color: var(--text-muted);
  font-size: 1.6rem;
  line-height: 1.5;
`;
const BackLink = styled(Meta)`
  margin-top: 4rem;
`;
const Section = styled.section`
  display: grid;
  gap: 1.6rem;
  margin-top: 3.6rem;
`;
const SectionTitle = styled.h2`
  font-size: 2.4rem;
`;
const CardGrid = styled.ul`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 2.4rem 1.6rem;
  margin: 0;
  padding: 0;
  list-style: none;

  @media (min-width: 900px) {
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
  }
`;
const CardItem = styled.li`
  display: grid;
  gap: 0.8rem;
  min-width: 0;
`;
const CardImage = styled.img`
  display: block;
  width: 100%;
  height: auto;
  border-radius: 0.6rem;
  transition: box-shadow 150ms ease-out;
`;
const CardLink = styled(LocaleLink)`
  display: grid;
  gap: 0.8rem;
  min-width: 0;
  color: inherit;
  text-decoration: none;
  border-radius: 0.6rem;
  /* the card link keeps its own letters hit-testable where the eye's touch
     overlay reaches under them; the preview panel is portalled above both */
  position: relative;
  z-index: 2;

  &:hover ${CardImage},
  &:focus-visible ${CardImage} {
    box-shadow: 0 0 0 2px var(--focus), 0 0 1.6rem var(--accent-shadow);
  }
`;
const CardName = styled.span`
  color: var(--text-muted);
  font-size: 1.4rem;
`;
const DeckList = styled.ul`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2.4rem;
  margin: 0;
  padding: 0;
  list-style: none;

  @media (min-width: 900px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;
const DeckRow = styled.li`
  display: flex;
  align-items: center;
  gap: 1.6rem;
  min-width: 0;
`;
const DeckSlot = styled.div`
  position: relative;
  flex: 0 0 auto;
  box-sizing: border-box;
  width: 7rem;
  height: 7rem;
  padding: 0 1.2rem 1.2rem 0;

  @media (min-width: 900px) {
    width: 8rem;
    height: 8rem;
  }
`;
const DeckName = styled.span`
  font-size: 1.6rem;
  font-weight: 600;
`;
const EmptyState = styled.div`
  display: grid;
  justify-items: start;
  gap: 1.2rem;
  margin-top: 3.6rem;
`;
const Shrug = styled.span`
  color: var(--text-muted);
  font-size: 4rem;
  line-height: 1;
`;
const Breadcrumbs = styled.nav`
  font-size: 1.4rem;
  color: var(--text-muted);
`;
const BreadcrumbSeparator = styled.span`
  margin: 0 0.6rem;
`;

/** A linked expansion card keeps its hub destination; the eye sits after the
 * link and previews that exact card print. */
const HubCardItem = ({ card, hub }: { card: CardType; hub: string }) => {
  const linkRef = useRef<HTMLAnchorElement>(null);
  return (
    <CardItem>
      <CardLink ref={linkRef} to={`/deck/${hub}`} aria-label={card.name}>
        <CardImage
          src={cardThumbUrl(card.id, 240)}
          width={240}
          height={335}
          alt={card.name}
          loading="lazy"
          onError={onDeckThumbError(card.image)}
        />
        <CardName>{card.name}</CardName>
      </CardLink>
      <CardPreviewEye image={card.image} alt={card.name} linkRef={linkRef} />
    </CardItem>
  );
};

const ExpansionPage = () => {
  const { expansionId } = useParams();
  const [searchParams] = useSearchParams();
  useWindowSearchParam();
  const decksState = useDecks();
  const { decks, rawDecks, metaShareBySlug } = decksState;
  const decksLoading = decksState.status === "loading";
  const decksError = decksState.status === "error";
  const expansions = useExpansions();
  const { t, i18n } = useTranslation();
  const expansion = expansions.find((entry) => entry.id === expansionId);
  const packName = expansion ? packNameForSlug(expansion, searchParams.get("pack")) : null;
  const data = expansion && rawDecks
    ? expansionPageData(expansion, CARDS, rawDecks, decks ?? [], packName ?? undefined)
    : null;
  useMarkContentReady(!decksLoading && !decksError && !!data?.cards.length, !decksLoading);

  if (!expansion || !isListedExpansion(expansion)) return <NotFoundPage />;
  const locale = dateLocale(i18n.language);
  const releaseDate = expansion.release_date
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${expansion.release_date}T00:00:00Z`))
    : null;

  return (
    <Page>
      <Header>
        <Breadcrumbs aria-label={t("expansionPage.breadcrumb")}>
          <LocaleLink to="/">{t("expansionPage.home")}</LocaleLink>
          <BreadcrumbSeparator aria-hidden="true">&gt;</BreadcrumbSeparator>
          <LocaleLink to="/expansion-list">{t("expansionPage.expansions")}</LocaleLink>
          <BreadcrumbSeparator aria-hidden="true">&gt;</BreadcrumbSeparator>
          <span>{expansionCode(expansion.id)}</span>
        </Breadcrumbs>
        <Title>{t("expansionPage.heading", { name: expansion.name, id: expansionCode(expansion.id) })}</Title>
        {packName && (
          <Meta>
            {t("expansionPage.packFilter", { pack: packName })}{" "}
            <LocaleLink to={`/expansion-list/${expansion.id}`}>{t("expansionPage.allPacks")}</LocaleLink>
          </Meta>
        )}
        {releaseDate && <Meta>{t("expansionPage.released", { date: releaseDate })}</Meta>}
        {!(data && data.cards.length === 0) && <Meta>{t("expansionPage.intro", { name: expansion.name })}</Meta>}
      </Header>
      <WindowToggleBar />
      {decksError ? (
        <Meta>{t("expansionPage.loadError")}</Meta>
      ) : data && data.cards.length === 0 ? (
        <EmptyState>
          <Shrug aria-hidden="true">{String.raw`¯\_(ツ)_/¯`}</Shrug>
          <Meta>
            {packName
              ? t("expansionPage.emptyPack", { pack: packName })
              : t("expansionPage.empty", { name: expansion.name })}
            <br />
            {t("expansionPage.emptyAside")}
          </Meta>
        </EmptyState>
      ) : (
        <>
          <Section>
            <SectionTitle>{t("expansionPage.cardsHeading")}</SectionTitle>
            {data && (
              <CardGrid>
                {data.cards.map((card) => {
                  const hub = cardHubFor(card);
                  if (hub) return <HubCardItem key={card.id} card={card} hub={hub} />;
                  return (
                    <CardItem key={card.id}>
                      <CardImage
                        src={cardThumbUrl(card.id, 240)}
                        width={240}
                        height={335}
                        alt={card.name}
                        loading="lazy"
                        onError={onDeckThumbError(card.image)}
                      />
                      <CardName>{card.name}</CardName>
                    </CardItem>
                  );
                })}
              </CardGrid>
            )}
          </Section>
          <Section>
            <SectionTitle>{t("expansionPage.decksHeading")}</SectionTitle>
            {data && (
              <DeckList>
                  {data.decks.map(({ name, hub, deck, displayName: label }) => (
                    <DeckRow key={name}>
                      {deck && (
                        <DeckSlot>
                          <DeckCard
                            deck={deck}
                            linkTo={`/deck/${hub}`}
                            metaShare={metaShareBySlug?.[deck.id] ?? null}
                            secondarySizes={EXPANSION_SECONDARY_SIZES}
                          />
                        </DeckSlot>
                      )}
                      <DeckName>{deck ? label : <LocaleLink to={`/deck/${hub}`}>{label}</LocaleLink>}</DeckName>
                    </DeckRow>
                  ))}
              </DeckList>
            )}
          </Section>
        </>
      )}
      <BackLink><LocaleLink to="/tier-list">{t("notFound.backToTierList")}</LocaleLink></BackLink>
    </Page>
  );
};

export default ExpansionPage;
