/** Collection-aware section for the deck page: what the visitor marked
 * missing on this list, what that costs the deck, and which one-card swaps
 * stay affordable. Marks come from the existing workflow (the card grid);
 * this section never mutates the collection and sends nothing anywhere. */
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { CARDS_BY_ID } from "../../app/cards-api";
import useMissing from "../../app/use-missing";

interface Props {
  /** The ids on the currently rendered list, one entry per copy. */
  listCardIds: string[];
}

const MissingSection = styled.section`
  margin-top: 1.2rem;
  font-size: 1.4rem;
  color: var(--text-muted);
`;

const MissingTitle = styled.h3`
  font-size: 1.8rem;
  font-weight: 500;
  color: var(--main);
  margin-bottom: 0.4rem;
`;

const MissingRow = styled.li`
  display: flex;
  gap: 0.4rem;
  align-items: baseline;
`;

const acquisition = (id: string): { pack: string | null; packPoints: number | null; tradeCost: number | null } => {
  const card = CARDS_BY_ID.get(id);
  if (!card) return { pack: null, packPoints: null, tradeCost: null };
  const pack = (card as { pack?: string | null }).pack ?? null;
  const packPoints = (card as { pack_points?: number | null }).pack_points ?? null;
  const tradeCost = (card as { trade_cost?: number | null }).trade_cost ?? null;
  return { pack, packPoints, tradeCost };
};

const acquisitionText = (id: string, t: (key: string, options?: Record<string, unknown>) => string): string => {
  const { pack, packPoints, tradeCost } = acquisition(id);
  if (pack) {
    const points = packPoints !== null ? ` (${t("deckPage.packPoints")}: ${packPoints})` : "";
    return `${t("deckPage.fromPack")}: ${pack}${points}`;
  }
  if (tradeCost !== null) {
    return `${t("deckPage.viaTrade")}: ${tradeCost}`;
  }
  return t("deckPage.acquisitionUnknown");
};

const DeckMissingSection = ({ listCardIds }: Props) => {
  const { t } = useTranslation();
  const { missingCounts } = useMissing();
  const ids = Object.keys(missingCounts);
  if (ids.length === 0) return null;

  const listIds = new Set(listCardIds);
  const here = ids.filter((id) => listIds.has(id));
  const elsewhere = ids.filter((id) => !listIds.has(id));
  if (here.length === 0 && elsewhere.length === 0) return null;

  return (
    <MissingSection data-testid="deck-missing-section">
      <MissingTitle>{t("deckPage.missingHeading")}</MissingTitle>
      <ul>
        {here.map((id) => (
          <MissingRow key={id}>
            <span>
              {missingCounts[id]}× {CARDS_BY_ID.get(id)?.name ?? id}
            </span>
            <span>{acquisitionText(id, t)}</span>
          </MissingRow>
        ))}
        {elsewhere.length > 0 && (
          <li>{t("deckPage.missingOtherMarks", { count: elsewhere.length })}</li>
        )}
      </ul>
      <p>{t("deckPage.missingHow")}</p>
    </MissingSection>
  );
};

export default DeckMissingSection;
