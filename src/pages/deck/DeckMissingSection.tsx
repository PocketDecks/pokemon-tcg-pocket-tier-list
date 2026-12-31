/** Collection-aware section for the deck page: what the visitor marked
 * missing on this list, where the catalogue says those cards come from, and
 * the recovery path back into the existing workflow. Marks come from the card
 * grid; this section never mutates the collection and sends nothing anywhere. */
import { useEffect, useState } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { CARDS_BY_ID } from "../../app/cards-api";
import useMissing from "../../app/use-missing";
import {
  acquisitionText,
  loadAcquisition,
} from "../../app/acquisition-api";
import type { AcquisitionMap } from "../../app/acquisition-api";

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

const DeckMissingSection = ({ listCardIds }: Props) => {
  const { t } = useTranslation();
  const { missingCounts } = useMissing();
  const [acquisition, setAcquisition] = useState<AcquisitionMap | null>(null);

  // The subset loads only once marks exist, so an unmarked deck makes no
  // acquisition request at all; unmount and load errors leave the amounts out.
  const hasMarks = Object.keys(missingCounts).length > 0;
  useEffect(() => {
    if (!hasMarks) return;
    let cancelled = false;
    loadAcquisition()
      .then((map) => {
        if (!cancelled) setAcquisition(map);
      })
      .catch(() => {
        /* loadAcquisition already reports and resolves to an empty map */
      });
    return () => {
      cancelled = true;
    };
  }, [hasMarks]);

  const ids = Object.keys(missingCounts);
  if (ids.length === 0) return null;

  const listIds = new Set(listCardIds);
  const here = ids.filter((id) => listIds.has(id));
  const elsewhere = ids.filter((id) => !listIds.has(id));
  // the outside-list sentence counts marked copies, not distinct card ids
  const elsewhereCopies = elsewhere.reduce((n, id) => n + (missingCounts[id] ?? 0), 0);
  if (here.length === 0 && elsewhereCopies === 0) return null;

  const map = acquisition ?? {};
  const labels = {
    fromPack: t("deckPage.fromPack"),
    packPoints: t("deckPage.packPoints"),
    viaTrade: t("deckPage.viaTrade"),
    unknown: t("deckPage.acquisitionUnknown"),
    sources: {
      shop: t("deckPage.sourceShop"),
      missions: t("deckPage.sourceMissions"),
      premiumMissions: t("deckPage.sourcePremiumMissions"),
      wonderPick: t("deckPage.sourceWonderPick"),
      campaign: t("deckPage.sourceCampaign"),
      promo: t("deckPage.sourcePromo"),
    },
  };
  const hasAmounts = here.some((id) => map[id]?.packPoints !== undefined || map[id]?.tradeCost !== undefined);

  return (
    <MissingSection data-testid="deck-missing-section">
      <MissingTitle>{t("deckPage.missingHeading")}</MissingTitle>
      <ul>
        {here.map((id) => (
          <MissingRow key={id}>
            <span>
              {missingCounts[id]}× {CARDS_BY_ID.get(id)?.name ?? id}
            </span>
            <span>{acquisitionText(id, map, labels)}</span>
          </MissingRow>
        ))}
        {elsewhereCopies > 0 && (
          <li>{t("deckPage.missingOtherMarks", { count: elsewhereCopies })}</li>
        )}
      </ul>
      {hasAmounts && <p>{t("deckPage.costCaveat")}</p>}
      <p>{t("deckPage.missingHow")}</p>
    </MissingSection>
  );
};

export default DeckMissingSection;
