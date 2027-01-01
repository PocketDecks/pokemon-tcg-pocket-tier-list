/** Renders a published pilot guide. Returns null when no approved record applies.
 * Records carrying an article body render the full write-up; list-only records
 * keep the three-section layout. */

import { useRef } from "react";
import type { ReactNode } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { CARDS_BY_ID } from "../../app/cards-api";
import { cardIdFromHref, cardImageFromHref } from "../../app/card-preview";
import { friendlyName } from "../../app/deck-friendly-name";
import { LocaleLink } from "../../app/locale-link";
import { usePublishedGuideRecord } from "../../app/pilot-guide-store";
import type { PilotGuideArticle, PilotGuideSegment } from "../../app/pilot-guide-contract";
import CardPreviewEye from "../../components/CardPreviewEye";

interface Props {
  deckId: string;
}

// Scoped article typography: the surrounding SeoContent styles paragraphs and
// list items but not tables, which left table cells at the 10px root default.
const ArticleBody = styled.div`
  p,
  li,
  td,
  th {
    font-size: 1.6rem;
    line-height: 1.7;
    color: var(--white-82);
  }

  h3 {
    font-size: 2rem;
    font-weight: 500;
    margin-top: 1.6rem;
  }

  h4 {
    font-size: 1.8rem;
    font-weight: 500;
    margin-top: 1.2rem;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding-left: 2.4rem;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin-block: 0.8rem;
  }

  th,
  td {
    padding: 0.5rem 0.8rem;
    text-align: left;
    vertical-align: top;
  }

  a {
    color: var(--link);
    text-decoration: underline;
    /* The eye's touch overlay is wider than its glyph and sits one layer
       down. A card link owns its own letters even where that overlay
       reaches under them, so a tap on the last or first letters of a name
       follows the link and only the eye's own area opens the preview. */
    position: relative;
    z-index: 2;
  }
`;

const cardName = (id: string): string => CARDS_BY_ID.get(id)?.name ?? id;

const SegmentView = ({ segment }: { segment: PilotGuideSegment }): ReactNode => {
  // The eye sits after the link, never inside it, so the anchor keeps its
  // own accessible name and dynamic destination.
  const linkRef = useRef<HTMLAnchorElement>(null);
  if (segment.href && segment.external) {
    const cardImage = cardImageFromHref(segment.href);
    // the preview, its figure and the eye's control name carry the card's
    // identity, not the guide phrase around the link: an attack name like
    // "Crimson Dive" links to Charizard ex and the eye must say so
    const cardId = cardIdFromHref(segment.href);
    const identity = cardId ? (CARDS_BY_ID.get(cardId)?.name ?? cardId) : segment.text;
    return (
      <>
        <a ref={linkRef} href={segment.href} target="_blank" rel="noopener noreferrer">
          {segment.text}
        </a>
        {cardImage && <CardPreviewEye image={cardImage} alt={identity} linkRef={linkRef} />}
      </>
    );
  }
  if (segment.href) {
    return <LocaleLink to={segment.href}>{segment.text}</LocaleLink>;
  }
  return <>{segment.text}</>;
};

const Segments = ({ segments }: { segments: readonly PilotGuideSegment[] }): ReactNode => (
  <>
    {segments.map((segment, index) => (
      <SegmentView key={index} segment={segment} />
    ))}
  </>
);

/** Heading segments stay plain links: preview eyes inside headings would put
 * buttons into the heading's accessible name and break it. */
const PlainSegmentView = ({ segment }: { segment: PilotGuideSegment }): ReactNode => {
  if (segment.href && segment.external) {
    return (
      <a href={segment.href} target="_blank" rel="noopener noreferrer">
        {segment.text}
      </a>
    );
  }
  if (segment.href) {
    return <LocaleLink to={segment.href}>{segment.text}</LocaleLink>;
  }
  return <>{segment.text}</>;
};

const PlainSegments = ({ segments }: { segments: readonly PilotGuideSegment[] }): ReactNode => (
  <>
    {segments.map((segment, index) => (
      <PlainSegmentView key={index} segment={segment} />
    ))}
  </>
);

const ArticleBlocks = ({ article }: { article: PilotGuideArticle }): ReactNode => {
  const { t } = useTranslation();
  return (
    <>
    {article.blocks.map((block, index) => {
      switch (block.kind) {
        case "h2":
          return <h3 key={index}>{block.segments ? <PlainSegments segments={block.segments} /> : block.text}</h3>;
        case "h3":
          return <h4 key={index}>{block.segments ? <PlainSegments segments={block.segments} /> : block.text}</h4>;
        case "p":
          return (
            <p key={index}>
              <Segments segments={block.segments} />
            </p>
          );
        case "scenario":
          return (
            <p key={index}>
              <strong>{t("pilotGuide.scenarioLabel")}</strong> <Segments segments={block.segments} />
            </p>
          );
        case "ul":
          return (
            <ul key={index}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <Segments segments={item} />
                </li>
              ))}
            </ul>
          );
        case "table":
          return (
            <table key={index} data-testid="pilot-guide-article-table">
              <thead>
                <tr>
                  {block.head.map((cell, cellIndex) => (
                    <th key={cellIndex}>
                      <Segments segments={cell} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex}>
                        <Segments segments={cell} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        default:
          return null;
      }
    })}
    </>
  );
};

const PilotGuideSection = ({ deckId }: Props) => {
  const { i18n, t } = useTranslation();
  const locale = i18n.language.split("-")[0];
  // the registry record (owner pipeline, tests) is synchronous; the
  // production-published record — with its article payload — loads lazily so
  // the guide bytes are only fetched on the deck route
  const guide = usePublishedGuideRecord(deckId, locale);

  if (!guide) return null;

  return (
    <section data-testid="pilot-guide" data-deck={guide.deckId} data-locale={guide.locale}>
      {guide.article ? (
        <h2 data-testid="pilot-guide-heading">
          {guide.article.titleSegments && guide.article.titleSegments.length > 0 ? (
            <PlainSegments segments={guide.article.titleSegments} />
          ) : (
            guide.article.title
          )}
        </h2>
      ) : (
        <h2 data-testid="pilot-guide-heading">{friendlyName(guide.deckId)}</h2>
      )}
      <p data-testid="pilot-guide-meta">
        {t("pilotGuide.reviewed", { date: guide.reviewedAt })} | {t("pilotGuide.window", { window: guide.window })} | {t("pilotGuide.data", { data: guide.dataVersion })}
      </p>
      {guide.article ? (
        <ArticleBody data-testid="pilot-guide-article">
          <ArticleBlocks article={guide.article} />
        </ArticleBody>
      ) : (
        <>
          <ul data-testid="pilot-guide-gameplan">
            {guide.gamePlan.map((statement, index) => (
              <li key={`plan-${index}`}>{statement.text} <small>({statement.source})</small></li>
            ))}
          </ul>
          <ul data-testid="pilot-guide-substitutions">
            {guide.substitutions.map((entry, index) => (
              <li key={`sub-${index}`}>
                {t("pilotGuide.swap")}: +{entry.addCount} {cardName(entry.addCardId)} / -{entry.removeCount} {cardName(entry.removeCardId)} <small>({entry.source})</small>
              </li>
            ))}
          </ul>
          <ul data-testid="pilot-guide-matchups">
            {guide.matchupNotes.map((note, index) => (
              <li key={`matchup-${index}`}>{note.text} <small>({note.source})</small></li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};

export default PilotGuideSection;
