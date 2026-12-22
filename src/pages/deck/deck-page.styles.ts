import styled from "styled-components";
import { Link } from "react-router";
import { WINRATE_THRESHOLD } from "../../app/config";
import NavIcon from "../../components/NavIcon";

export const StyledDeckPage = styled.div`
  width: 100%;
  min-height: 100dvh;
  display: flex;
  padding: 3rem;
  gap: 3rem;

  @media (max-width: 900px) {
    padding: 2.4rem;
    flex-direction: column;
    align-items: center;
  }
`;

export const DeckActions = styled.nav`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem 1.4rem;
  margin: 2.4rem auto 0;
  width: min(160rem, calc(100% - 6rem));

  @media (max-width: 900px) {
    width: calc(100% - 4.8rem);
    margin-top: 2rem;
  }
`;

export const BackToTierList = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  margin-left: auto;
  min-height: 4.4rem;
  color: var(--text-muted);
  font-size: 1.4rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    color: var(--main);
  }
`;

export const CompareDeckLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  min-height: 4.4rem;
  padding: 0 2rem;
  border-radius: 999px;
  background: var(--main);
  color: var(--bg);
  font-size: 1.5rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    opacity: 0.88;
  }

  &:focus-visible {
    outline: 2px solid var(--main);
    outline-offset: 3px;
  }
`;

export const CompareDeckDisabled = styled.button`
  display: inline-flex;
  align-items: center;
  min-height: 4.4rem;
  padding: 0 2rem;
  border: 0;
  border-radius: 999px;
  background: var(--fill-hover);
  color: var(--text-muted);
  font-size: 1.5rem;
  font-weight: 600;
  cursor: not-allowed;
`;

export const BackIcon = styled(NavIcon)`
  transform: rotate(180deg);
`;

export const CardSection = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2.4rem;
  flex: 1;
  width: calc(100% - 35rem - 3rem);

  @media (max-width: 900px) {
    width: 100%;
  }
`;

export const PanelSection = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2.4rem;
  width: 35rem;

  @media (max-width: 900px) {
    width: 100%;
  }
`;

export const FinderHelper = styled.p`
  width: 100%;
  max-width: 72ch;
  align-self: flex-start;
  font-size: 1.5rem;
  line-height: 1.5;
  color: var(--white-72);
`;

export const Strength = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  min-width: min(18rem, 100%);
`;

export const StrengthLabel = styled.span`
  font-size: 1.2rem;
  font-weight: 500;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
`;

export const StrengthTrack = styled.span`
  height: 0.8rem;
  border-radius: 0.4rem;
  background: var(--line);
  overflow: hidden;
`;

export const StrengthFill = styled.span<{ $value: number }>`
  display: block;
  width: ${(props) => Math.round(props.$value * 100)}%;
  height: 100%;
  border-radius: 0.4rem;
  background: var(--main);
`;

export const CardList = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  gap: 2.4rem;
  width: 100%;
  max-width: 160rem;

  @media (max-width: 900px) {
    grid-template-columns: 1fr 1fr;
  }
`;

export const CardContainer = styled.button<{ $stacked: boolean }>`
  position: relative;
  isolation: isolate;
  container-type: inline-size;
  width: 100%;
  cursor: pointer;

  ${(props) =>
    props.$stacked &&
    `
      &::before {
        content: "";
        position: absolute;
        inset: 0.4rem -0.6rem -0.6rem 0.4rem;
        z-index: -1;
        border-radius: 1rem;
        background: var(--white-16);
        box-shadow: 0 0.4rem 1.2rem var(--shadow-medium);
      }
    `}

  img {
    transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  &:hover img {
    transform: translateY(-0.3rem);
  }
`;

export const CardImage = styled.img`
  width: 100%;
  height: auto;
  aspect-ratio: 63 / 88;
  display: block;
`;

export const CardNumber = styled.span<{ $count: number }>`
  position: absolute;
  right: 4.5cqw;
  bottom: 4.5cqw;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.4em;
  height: 1.7em;
  padding: 0 0.5em;
  border-radius: 0.85em;
  font-size: clamp(1.1rem, 9cqw, 1.7rem);
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  background: ${(props) => (props.$count > 1 ? "var(--main)" : "var(--badge-bg)")};
  color: ${(props) => (props.$count > 1 ? "var(--bg)" : "var(--text)")};
  box-shadow: 0 0.1em 0.5em var(--shadow-strong);

  &::before {
    content: "×";
    margin-right: 0.08em;
  }
`;

export const Overlay = styled.div`
  min-height: 100%;
  width: 100%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 2.4rem;
  font-size: 2rem;
  font-weight: 500;
`;

export const Shrug = styled.div`
  font-size: 5rem;
  font-weight: 400;
  color: var(--main);
  line-height: 1.2;
  max-width: 60rem;
  text-align: center;

  @media (max-width: 900px) {
    font-size: 3.4rem;
  }
`;

export const EmptyMessage = styled.p`
  font-size: 2rem;
  font-weight: 500;
  max-width: 60rem;
  text-align: center;
  line-height: 1.6;
  color: var(--main);

  strong,
  em {
    font-size: inherit;
  }
`;

export const EmptyActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 1.6rem;
`;

export const Or = styled.span`
  font-size: 1.8rem;
  color: var(--white-60);
`;

export const UndoButton = styled.button<{ $disabled?: boolean }>`
  font-size: 1.8rem;
  font-weight: 500;
  color: var(--main);
  background: transparent;
  border: 1px solid var(--main);
  border-radius: 1.2rem;
  padding: 1rem 2.4rem;
  cursor: ${(props) => (props.$disabled ? "default" : "pointer")};
  opacity: ${(props) => (props.$disabled ? 0.4 : 1)};
  transition: opacity 0.2s ease;

  &:focus-visible {
    outline: 2px solid var(--main);
    outline-offset: 2px;
  }

  &:hover:not(:disabled) {
    opacity: 0.8;
  }
`;

export const StyledLink = styled(Link)`
  color: var(--main);
  font-weight: 500;
  font-size: 2rem;
  margin-left: 5px;
  text-decoration: underline;
`;

export const Matchups = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  gap: 2.4rem;

  @media (max-width: 900px) {
    flex-direction: column;
  }
`;

export const SubHeader = styled.h2<{ $backgroundColor: string }>`
  display: flex;
  align-items: center;
  gap: 1rem;
  width: 100%;
  font-size: 2rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--main);

  &::before {
    content: "";
    flex-shrink: 0;
    width: 1.2rem;
    height: 1.2rem;
    border-radius: 0.3rem;
    background: ${(props) => props.$backgroundColor};
  }
`;

export const MatchupSection = styled.section`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  flex: 1;
  gap: 1.6rem;
  width: 100%;
  height: auto;
  padding: 2.8rem 0 0;
  border-top: 1px solid var(--line);

  @media (max-width: 900px) {
    width: 100%;
  }
`;

export const MatchupList = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
  gap: 1.2rem;
  flex: 1;
  width: 100%;

  @media (max-width: 900px) {
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
  }
`;

export const MatchupSkeletonTile = styled.span`
  display: block;
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 1rem;
  background: var(--line);
`;

export const WinRatePlaceholder = styled.span`
  display: inline-block;
  border-radius: 0.4rem;
  background: var(--line);
  color: transparent;
  font-variant-numeric: tabular-nums;

  &::before {
    content: "00%";
  }
`;

export const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
`;

export const MatchupUnavailable = styled.p`
  width: 100%;
  margin: 0;
  color: var(--white-72);
  line-height: 1.5;
`;

export const DataNotice = styled.p`
  width: min(160rem, calc(100% - 6rem));
  margin: 1.6rem auto 0;
  padding: 1.2rem 1.6rem;
  border: 1px solid var(--line-strong);
  border-radius: 1rem;
  background: var(--surface-sunk);
  color: var(--text-muted);
  font-size: 1.4rem;
  line-height: 1.5;
  box-sizing: border-box;

  @media (max-width: 900px) {
    width: calc(100% - 4.8rem);
    margin-top: 1.2rem;
    padding: 1rem 1.2rem;
  }
`;

export const MatchupContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 1;
  gap: 1.2rem;
`;

export const DeckCardContainer = styled.div`
  position: relative;
  height: 10rem;
  aspect-ratio: 1 / 1;

  @media (max-width: 900px) {
    height: 12rem;
  }
`;

export const MatchupLabel = styled.div<{ $winRate: number }>`
  display: flex;
  justify-content: center;
  align-items: center;
  width: 100%;
  font-size: 2.4rem;
  font-weight: 500;
  color: ${(props) =>
      props.$winRate > WINRATE_THRESHOLD ? "var(--f-text)" : "var(--s-text)"};

  @media (max-width: 900px) {
    font-size: 2rem;
  }
`;

export const MatchupSampleCount = styled.span`
  font-size: 1.1rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
`;

export const KeyStats = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  border-top: 1px solid var(--line);
`;

export const KeyStatRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 1.1rem 0;
  border-bottom: 1px solid var(--line);

  > :first-child {
    font-size: 1.4rem;
    color: var(--text-muted);
  }

  > :nth-child(2) {
    margin-left: auto;
  }
`;

export const KeyStatValue = styled.span`
  font-size: 1.8rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
`;

export const AlternativeSwap = styled.div`
  width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 1.2rem;
  padding-top: 1.6rem;
  border-top: 1px solid var(--line);

  &:first-of-type {
    padding-top: 0;
    border-top: none;
  }
`;

export const SwapSide = styled.div<{ $out: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  min-width: 0;
  max-width: 28rem;

  img {
    width: 100%;
    height: auto;
    aspect-ratio: 63 / 88;
    display: block;
    opacity: ${(props) => (props.$out ? 0.55 : 1)};
    filter: ${(props) => (props.$out ? "grayscale(0.6)" : "none")};
  }
`;

export const SwapLabel = styled.span`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.2rem 0.6rem;
  font-size: 1.3rem;
  line-height: 1.3;
  min-width: 0;
`;

export const SwapCaveat = styled.p`
  margin-bottom: 0.8rem;
  font-size: 1.3rem;
  line-height: 1.4;
  color: var(--text-muted);
`;

export const SwapCount = styled.span<{ $out: boolean }>`
  flex-shrink: 0;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: ${(props) => (props.$out ? "var(--status-down)" : "var(--status-up-text)")};
`;

export const SwapName = styled.span`
  /* the name wraps instead of truncating: at 320px a long name like
   * "Serena's Choice" stays fully readable next to a warning label */
  flex: 1 1 auto;
  min-width: 8rem;
  color: var(--white-85);
`;

export const SwapArrow = styled.span`
  color: var(--white-60);
`;

export const DeckSkeleton = styled.div`
  width: 100%;
`;

export const SkeletonHero = styled.div`
  width: 100%;
  display: flex;
  align-items: center;
  gap: 2.4rem;
  padding: 3.2rem 3rem 0;

  @media (max-width: 900px) {
    align-items: flex-start;
    gap: 1.6rem;
    padding: 2rem 2.4rem 0;
  }
`;

export const SkeletonArt = styled.span`
  display: block;
  flex-shrink: 0;
  width: 7.2rem;
  height: 7.2rem;
  border-radius: 1.4rem;
  background: var(--line);

  & + & {
    margin-left: -2.4rem;
    box-shadow: 0 0 0 3px var(--bg);
  }

  @media (max-width: 900px) {
    width: 5.6rem;
    height: 5.6rem;

    & + & {
      margin-left: -1.6rem;
    }
  }
`;

export const SkeletonBody = styled.div`
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1.4rem;
`;

export const SkeletonTitle = styled.span`
  display: block;
  width: min(32rem, 80%);
  height: 4.4rem;
  border-radius: 0.8rem;
  background: var(--line);

  @media (max-width: 900px) {
    width: 70%;
    height: 2.9rem;
  }
`;

export const SkeletonMeta = styled.span`
  display: block;
  width: min(28rem, 100%);
  height: 4rem;
  border-radius: 1rem;
  background: var(--line);
`;

export const SkeletonCard = styled.span`
  display: block;
  width: 100%;
  aspect-ratio: 63 / 88;
  border-radius: 1rem;
  background: var(--line);
`;

export const SkeletonLine = styled.span`
  display: block;
  width: 60%;
  height: 2.4rem;
  border-radius: 0.6rem;
  background: var(--line);
`;
