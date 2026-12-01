/** Renders a published pilot guide. Returns null when no approved record applies.
 * Records carrying an article body render the full write-up; list-only records
 * keep the three-section layout. */

import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CARDS_BY_ID } from "../../app/cards-api";
import { friendlyName } from "../../app/deck-friendly-name";
import { LocaleLink } from "../../app/locale-link";
import { usePublishedGuide } from "../../app/pilot-guide-store";
import type { PilotGuideArticle, PilotGuideSegment } from "../../app/pilot-guide-contract";

interface Props {
  deckId: string;
}

const cardName = (id: string): string => CARDS_BY_ID.get(id)?.name ?? id;

const SegmentView = ({ segment }: { segment: PilotGuideSegment }): ReactNode => {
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

const Segments = ({ segments }: { segments: readonly PilotGuideSegment[] }): ReactNode => (
  <>
    {segments.map((segment, index) => (
      <SegmentView key={index} segment={segment} />
    ))}
  </>
);

const ArticleBody = ({ article }: { article: PilotGuideArticle }): ReactNode => (
  <div data-testid="pilot-guide-article">
    {article.blocks.map((block, index) => {
      switch (block.kind) {
        case "h2":
          return <h3 key={index}>{block.text}</h3>;
        case "h3":
          return <h4 key={index}>{block.text}</h4>;
        case "p":
          return (
            <p key={index}>
              <Segments segments={block.segments} />
            </p>
          );
        case "scenario":
          return (
            <p key={index}>
              <strong>Hypothetical scenario.</strong> <Segments segments={block.segments} />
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
      }
    })}
  </div>
);

const PilotGuideSection = ({ deckId }: Props) => {
  const { i18n, t } = useTranslation();
  const locale = i18n.language.split("-")[0];
  const guide = usePublishedGuide(deckId, locale);

  if (!guide) return null;

  return (
    <section data-testid="pilot-guide" data-deck={guide.deckId} data-locale={guide.locale}>
      {guide.article ? (
        <h2 data-testid="pilot-guide-heading">{guide.article.title}</h2>
      ) : (
        <h2 data-testid="pilot-guide-heading">{friendlyName(guide.deckId)}</h2>
      )}
      <p data-testid="pilot-guide-meta">
        {t("pilotGuide.reviewed", { date: guide.reviewedAt })} | {t("pilotGuide.window", { window: guide.window })} | {t("pilotGuide.data", { data: guide.dataVersion })}
      </p>
      {guide.article ? (
        <ArticleBody article={guide.article} />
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
