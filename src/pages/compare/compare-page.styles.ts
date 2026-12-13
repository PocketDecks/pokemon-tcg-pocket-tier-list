import styled from "styled-components";
import { LocaleLink } from "../../app/locale-link";

export const ComparePageBody = styled.div`
  width: 100%;
  max-width: 110rem;
  margin: 0 auto;
  padding: 3.2rem 2.4rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 3.2rem;

  @media (max-width: 900px) {
    padding: 2rem 1.6rem 1rem;
    gap: 2.4rem;
  }
`;

export const PageHead = styled.header`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
`;

export const CompareHeading = styled.h1`
  font-size: 3.4rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--main);
  text-wrap: balance;

  @media (max-width: 900px) {
    font-size: 2.6rem;
  }
`;

export const CompareHint = styled.p`
  font-size: 1.5rem;
  line-height: 1.5;
  color: var(--text-muted);
`;

export const DeckBar = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: stretch;
  gap: 1.2rem;

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const DeckSlot = styled.article`
  display: flex;
  flex-direction: column;
  gap: 1.4rem;
  padding: 2rem;
  border: 1px solid var(--line-strong);
  border-radius: 1.4rem;
  background: var(--surface);
  min-width: 0;

  @media (max-width: 900px) {
    padding: 1.6rem;
  }
`;

export const SlotTop = styled.div`
  display: flex;
  align-items: center;
  gap: 1.6rem;
  min-width: 0;
`;

export const ArtPair = styled.span`
  display: flex;
  flex-shrink: 0;

  & > * + * {
    margin-left: -1.4rem;
    border-radius: 0.6rem;
    box-shadow: 0 0 0 3px var(--surface);
  }
`;

export const SlotBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  min-width: 0;
`;

export const SlotLabel = styled.label`
  display: block;
  font-size: 1.3rem;
  color: var(--text-muted);
  margin-bottom: 0.6rem;
`;

export const SlotName = styled.span`
  font-size: 2rem;
  font-weight: 600;
  line-height: 1.25;
  color: var(--main);
  overflow-wrap: anywhere;
  text-wrap: balance;
`;

export const SlotMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 1.2rem;
  font-size: 1.3rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
`;

export const TierChip = styled.span<{ $color: string }>`
  display: inline-grid;
  place-items: center;
  min-width: 3rem;
  height: 3rem;
  padding: 0 0.8rem;
  border-radius: 0.8rem;
  background: ${(props) => props.$color};
  color: var(--black-78);
  font-size: 1.5rem;
  font-weight: 700;
`;

export const SlotLink = styled(LocaleLink)`
  display: inline-flex;
  align-items: center;
  min-height: 4.4rem;
  font-size: 1.4rem;
  color: var(--link);
  text-decoration: underline;
  text-underline-offset: 0.2rem;
`;

export const SlotSelect = styled.div`
  margin-top: auto;
  width: 100%;

  & > div {
    display: flex;
    width: 100%;
  }

  select {
    width: 100%;
  }
`;

export const SwapButton = styled.button`
  align-self: center;
  min-height: 4.4rem;
  padding: 0 1.6rem;
  border-radius: 2.2rem;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--main);
  font-size: 1.4rem;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 160ms ease-out, color 160ms ease-out;

  &:hover {
    border-color: var(--a);
    color: var(--a);
  }

  &:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  @media (max-width: 900px) {
    align-self: flex-start;
  }
`;

export const Section = styled.section`
  display: flex;
  flex-direction: column;
`;

export const Dot = styled.span<{ $color: string }>`
  display: inline-block;
  width: 0.9rem;
  height: 0.9rem;
  margin-right: 0.6rem;
  border-radius: 50%;
  background: ${(props) => props.$color};
  vertical-align: baseline;
`;

export const RowIndex = styled.span`
  display: inline-block;
  min-width: 1.6rem;
  color: var(--text-subtle);
  font-variant-numeric: tabular-nums;
`;

export const ProfileHint = styled.p`
  font-size: 1.4rem;
  color: var(--text-muted);
  margin: -0.4rem 0 1.2rem;
`;

export const SectionHead = styled.h2`
  font-size: 1.4rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-muted);
  margin-bottom: 1rem;
`;

export const TableFrame = styled.div`
  width: 100%;
  max-width: 88rem;
`;

export const StatsTable = styled.table`
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 1.6rem;
  color: var(--main);
  font-variant-numeric: tabular-nums;

  caption {
    text-align: left;
    font-size: 1.3rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-muted);
    padding-bottom: 0.8rem;
  }

  th,
  td {
    padding: 1.2rem 1rem;
    text-align: right;
    border-bottom: 1px solid var(--line);
  }

  th:first-child,
  td:first-child {
    width: 46%;
    text-align: left;
    padding-left: 0;
  }

  th:last-child,
  td:last-child {
    padding-right: 0;
  }

  thead th {
    font-size: 1.3rem;
    font-weight: 600;
    color: var(--white-82);
    border-bottom-color: var(--line-strong);
  }

  tbody th[scope="row"] {
    font-weight: 500;
    color: var(--text-muted);
  }

  tbody td {
    font-size: 1.8rem;
    font-weight: 600;
  }

  tbody tr:last-child th,
  tbody tr:last-child td {
    border-bottom: none;
  }
`;

export const H2HRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 1rem 1.4rem;

  @media (max-width: 900px) {
    flex-direction: column;
    align-items: stretch;
    gap: 0.8rem;
  }
`;

export const H2HSide = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.8rem;
  min-width: 0;

  @media (max-width: 900px) {
    justify-content: space-between;
    width: 100%;

    &:last-child {
      flex-direction: row-reverse;
    }
  }
`;

export const H2HName = styled.span`
  font-size: 1.5rem;
  color: var(--text-muted);
  max-width: 30rem;
  overflow-wrap: anywhere;
`;

export const H2HScores = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
`;

export const RateChip = styled.span<{ $bg: string; $ink: string }>`
  display: inline-flex;
  align-items: baseline;
  gap: 0.4rem;
  min-width: 8.4rem;
  max-width: 100%;
  box-sizing: border-box;
  justify-content: center;
  padding: 0.6rem 1rem;
  border-radius: 0.8rem;
  background: ${(props) => props.$bg};
  color: ${(props) => props.$ink};
  font-size: 1.8rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;

  @media (max-width: 600px) {
    flex-direction: column;
    align-items: center;
    gap: 0;
    min-width: 0;
    padding: 0.4rem 0.3rem;
    font-size: 1.4rem;
    line-height: 1.25;
  }
`;

export const RateGames = styled.span`
  font-size: 1.2rem;
  font-weight: 500;
  opacity: 0.75;

  @media (max-width: 600px) {
    font-size: 1.05rem;
  }
`;

export const VsLabel = styled.span`
  font-size: 1.3rem;
  font-weight: 600;
  color: var(--text-subtle);
  padding: 0 0.4rem;

  @media (max-width: 900px) {
    display: none;
  }
`;

export const Notice = styled.p`
  font-size: 1.6rem;
  color: var(--text-muted);
`;

export const MatchupTable = styled.table`
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 1.5rem;
  color: var(--main);
  font-variant-numeric: tabular-nums;

  th,
  td {
    padding: 0.8rem 1rem;
    text-align: right;
    border-bottom: 1px solid var(--line);
  }

  th:first-child,
  td:first-child {
    text-align: left;
    padding-left: 0;
  }

  th:last-child,
  td:last-child {
    padding-right: 0;
  }

  thead th {
    font-size: 1.2rem;
    font-weight: 600;
    color: var(--white-82);
    border-bottom-color: var(--line-strong);
  }

  tbody th[scope="row"] {
    width: 40%;
    font-weight: 500;
    color: var(--white-82);
    white-space: normal;
    text-wrap: balance;
  }

  tbody tr:hover th,
  tbody tr:hover td {
    background: var(--fill-hover);
  }

  thead th:nth-child(2),
  tbody td.share {
    width: 14%;
    color: var(--text-muted);
    font-size: 1.3rem;
    font-weight: 500;
  }

  tbody tr:last-child th,
  tbody tr:last-child td {
    border-bottom: none;
  }

  @media (max-width: 900px) {
    font-size: 1.4rem;

    th,
    td {
      padding: 0.7rem 0.6rem;
    }

    tbody th[scope="row"] {
      width: 42%;
    }
  }

  @media (max-width: 600px) {
    th,
    td {
      padding: 0.6rem 0.4rem;
    }

    tbody th[scope="row"] {
      width: 36%;
    }

    thead th:nth-child(2),
    tbody td.share {
      width: 16%;
      font-size: 1.2rem;
    }
  }
`;

export const DiffColumns = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 2rem;

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.6rem;
  }
`;

export const DiffColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  min-width: 0;
`;

export const DiffColumnTitle = styled.h3`
  font-size: 1.4rem;
  font-weight: 500;
  color: var(--text-muted);
`;

export const DiffList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 1.5rem;
  color: var(--white-82);
`;

export const CardRow = styled.li`
  display: flex;
  align-items: center;
  gap: 0.8rem;
  min-height: 3.6rem;
`;

export const CardThumb = styled.img`
  width: 2.4rem;
  height: 3.36rem;
  object-fit: cover;
  border-radius: 0.4rem;
  background: var(--fill-hover);
  flex-shrink: 0;
`;

export const CountBadge = styled.span`
  min-width: 2.8rem;
  text-align: right;
  color: var(--main);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
`;

export const EmptyNote = styled.p`
  font-size: 1.6rem;
  color: var(--text-muted);
`;

export const RetryButton = styled.button`
  margin-top: 1.6rem;
  min-height: 4.4rem;
  padding: 0 2.4rem;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  background: transparent;
  color: var(--main);
  font: inherit;
  font-size: 1.6rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    border-color: var(--main);
  }

  &:focus-visible {
    outline: 2px solid var(--main);
    outline-offset: 3px;
  }
`;

export const VisuallyHidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
`;
