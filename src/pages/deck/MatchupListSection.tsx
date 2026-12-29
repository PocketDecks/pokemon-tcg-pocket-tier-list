import { useTranslation } from "react-i18next";
import { useMetaWindow } from "../../app/use-meta-window";
import DeckCard, { MATCHUP_SECONDARY_SIZES } from "../../components/DeckCard";
import type { FullDeckType, MatchupType } from "../../app/deck-types";
import {
  DeckCardContainer,
  MatchupContainer,
  MatchupLabel,
  MatchupList,
  MatchupSampleCount,
  MatchupSection,
  MatchupSkeletonTile,
  MatchupUnavailable,
  SubHeader,
  VisuallyHidden,
} from "./deck-page.styles";

interface Props {
  title: string;
  headerColour: string;
  pending: boolean;
  failed: boolean;
  matchups: MatchupType[];
  decksByName: ReadonlyMap<string, FullDeckType>;
}

const MatchupListSection = ({ title, headerColour, pending, failed, matchups, decksByName }: Props) => {
  const { t } = useTranslation();
  const { window: metaWindow } = useMetaWindow();
  return (
    <MatchupSection>
      <SubHeader $backgroundColor={headerColour}>{title}</SubHeader>
      {pending ? (
        <MatchupList aria-busy="true">
          {Array.from({ length: 6 }, (_, index) => (
            <MatchupSkeletonTile key={index} aria-hidden="true" />
          ))}
          <VisuallyHidden role="status">{t("deckPage.matchupsLoading")}</VisuallyHidden>
        </MatchupList>
      ) : failed ? (
        <MatchupUnavailable>
          {t("deckPage.matchupsUnavailable", { window: t(`window.${metaWindow}`) })}
        </MatchupUnavailable>
      ) : (
        <MatchupList>
          {matchups.map((matchup) => {
            const deck = decksByName.get(matchup.name);
            if (!deck) return null;
            return (
              <MatchupContainer key={matchup.name}>
                <DeckCardContainer>
                  <DeckCard deck={deck} secondarySizes={MATCHUP_SECONDARY_SIZES} />
                </DeckCardContainer>
                <MatchupLabel $winRate={matchup.winRate}>
                  <span>{`${(matchup.winRate * 100).toFixed(0)}%`}</span>
                  <MatchupSampleCount>
                    <span aria-hidden="true">{`(${matchup.totalGames})`}</span>
                    <VisuallyHidden>
                      {t("deckPage.matchupGameCount", { ns: "seo", count: matchup.totalGames })}
                    </VisuallyHidden>
                  </MatchupSampleCount>
                </MatchupLabel>
              </MatchupContainer>
            );
          })}
        </MatchupList>
      )}
    </MatchupSection>
  );
};

export default MatchupListSection;
