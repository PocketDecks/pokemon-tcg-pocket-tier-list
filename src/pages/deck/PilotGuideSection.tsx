/** Renders a published pilot guide. Returns null when no approved record applies. */

import { useTranslation } from "react-i18next";
import { usePublishedGuide } from "../../app/pilot-guide-store";

interface Props {
  deckId: string;
}

const PilotGuideSection = ({ deckId }: Props) => {
  const { i18n } = useTranslation();
  const locale = i18n.language.split("-")[0];
  const guide = usePublishedGuide(deckId, locale);

  if (!guide) return null;

  return (
    <section data-testid="pilot-guide" data-deck={guide.deckId} data-locale={guide.locale}>
      <h2 data-testid="pilot-guide-heading">{guide.deckId}</h2>
      <p data-testid="pilot-guide-meta">
        {guide.locale} | reviewed {guide.reviewedAt} | window {guide.window} | data {guide.dataVersion}
      </p>
      <ul data-testid="pilot-guide-gameplan">
        {guide.gamePlan.map((statement, index) => (
          <li key={`plan-${index}`}>{statement.text} <small>({statement.source})</small></li>
        ))}
      </ul>
      <ul data-testid="pilot-guide-substitutions">
        {guide.substitutions.map((entry, index) => (
          <li key={`sub-${index}`}>
            +{entry.addCount} {entry.addCardId} / -{entry.removeCount} {entry.removeCardId} <small>({entry.source})</small>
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
