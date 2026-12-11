import styled from "styled-components";
import { LocaleLink } from "../../app/locale-link";

export const ComparePageBody = styled.div`
  width: 100%;
  max-width: 110rem;
  margin: 0 auto;
  padding: 3.2rem 2.4rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 2.4rem;
`;

export const CompareHeading = styled.h1`
  font-size: 3rem;
  font-weight: 600;
  color: var(--main);
  text-wrap: balance;

  @media (max-width: 900px) {
    font-size: 2.4rem;
  }
`;

export const CompareHint = styled.p`
  font-size: 1.5rem;
  color: var(--white-82);
`;

export const PickerRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: end;
  gap: 1.2rem;

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const PickerCell = styled.label`
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  font-size: 1.4rem;
  color: var(--main);
  min-width: 0;
`;

export const SwapButton = styled.button`
  min-height: 4.4rem;
  padding: 0.8rem 1.4rem;
  border-radius: 0.4rem;
  border: 1px solid var(--main);
  background: var(--bg);
  color: var(--main);
  font-size: 1.6rem;
  cursor: pointer;

  &:hover {
    border-color: var(--a);
    color: var(--a);
  }

  &:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  @media (max-width: 900px) {
    justify-self: start;
  }
`;

export const DeckPanels = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.6rem;

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const DeckPanel = styled.article`
  display: flex;
  align-items: center;
  gap: 1.4rem;
  padding: 1.6rem;
  border-radius: 1rem;
  background: var(--fill-hover);
  min-width: 0;
`;

export const ArtPair = styled.span`
  display: flex;
  flex-shrink: 0;

  & > * + * {
    margin-left: -1.2rem;
    border-radius: 0.6rem;
    box-shadow: 0 0 0 2px var(--fill-hover);
  }
`;

export const DeckPanelBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  min-width: 0;
`;

export const DeckPanelName = styled.span`
  font-size: 1.9rem;
  font-weight: 600;
  color: var(--main);
  overflow-wrap: anywhere;
`;

export const DeckPanelTier = styled.span<{ $color: string }>`
  display: inline-grid;
  place-items: center;
  align-self: flex-start;
  min-width: 3rem;
  height: 3rem;
  padding: 0 0.8rem;
  border-radius: 0.8rem;
  background: ${(props) => props.$color};
  color: var(--black-78);
  font-size: 1.6rem;
  font-weight: 700;
`;

export const DeckPanelLink = styled(LocaleLink)`
  font-size: 1.4rem;
  color: var(--link);
  text-decoration: underline;
`;

export const StatsTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 1.6rem;
  color: var(--main);

  caption {
    text-align: left;
    font-size: 2rem;
    font-weight: 500;
    padding-bottom: 1rem;
    color: var(--main);
  }

  th,
  td {
    padding: 1rem 1.2rem;
    text-align: left;
    border-bottom: 1px solid var(--fill-hover);
  }

  th[scope="col"],
  th[scope="row"] {
    font-weight: 500;
    color: var(--white-82);
  }

  td {
    font-variant-numeric: tabular-nums;
  }
`;

export const SectionHeading = styled.h3`
  font-size: 2rem;
  font-weight: 500;
  color: var(--main);
  margin-bottom: 1rem;
`;

export const Section = styled.section`
  display: flex;
  flex-direction: column;
`;

export const HeadToHeadLines = styled.ul`
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  font-size: 1.6rem;
  color: var(--main);
`;

export const HeadToHeadMissing = styled.p`
  font-size: 1.6rem;
  color: var(--white-82);
`;

export const DiffColumns = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.6rem;

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const DiffColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  min-width: 0;
`;

export const DiffColumnTitle = styled.h4`
  font-size: 1.5rem;
  font-weight: 500;
  color: var(--main);
`;

export const DiffList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  font-size: 1.5rem;
  color: var(--white-82);
`;

export const DiffCount = styled.span`
  color: var(--main);
  font-weight: 600;
  margin-right: 0.6rem;
  font-variant-numeric: tabular-nums;
`;

export const EmptyNote = styled.p`
  font-size: 1.6rem;
  color: var(--white-82);
`;
