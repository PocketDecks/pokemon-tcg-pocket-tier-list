/** Renders a published pilot guide. Returns null when no approved record applies. */

import { useTranslation } from "react-i18next";
import { CARDS_BY_ID } from "../../app/cards-api";
import { friendlyName } from "../../app/deck-friendly-name";
import { usePublishedGuide } from "../../app/pilot-guide-store";

interface Props {
  deckId: string;
}

const cardName = (id: string): string => CARDS_BY_ID.get(id)?.name ?? id;

const PilotGuideSection = ({ deckId }: Props) => {
  const { i18n, t } = useTranslation();
  const locale = i18n.language.split("-")[0];
  const guide = usePublishedGuide(deckId, locale);

  if (!guide) return null;

  return (
    <section data-testid="pilot-guide" data-deck={guide.deckId} data-locale={guide.locale}>
      <h2 data-testid="pilot-guide-heading">{friendlyName(guide.deckId)}</h2>
      <p data-testid="pilot-guide-meta">
        {t("pilotGuide.reviewed", { date: guide.reviewedAt })} | {t("pilotGuide.window", { window: guide.window })} | {t("pilotGuide.data", { data: guide.dataVersion })}
      </p>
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
    </section>
  );
};

export default PilotGuideSection;
