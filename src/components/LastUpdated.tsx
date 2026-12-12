import { useState } from "react";
import styled, { keyframes } from "styled-components";
import { LAST_UPDATED } from "../app/last-updated";
import { freshnessColor } from "../app/ranking-freshness";
import { useTranslation } from "react-i18next";
import { formatRankingsTimestamp } from "../app/format-rankings-date";

const pulse = keyframes`
  0% {
    transform: scale(1);
    opacity: 1;
  }
  100% {
    transform: scale(2.5);
    opacity: 0;
  }
`;

const StyledLastUpdated = styled.div`
  position: fixed;
  bottom: 2rem;
  right: 2rem;
  z-index: 9;
  padding: 0.7rem 1.1rem;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  box-shadow: 0 0.4rem 1.2rem var(--shadow-soft);
  font-size: 1.4rem;
  color: var(--main);
  display: flex;
  align-items: center;
  gap: 0.8rem;
  pointer-events: none;

  @media (max-width: 900px) {
    position: static;
    width: 100%;
    box-sizing: border-box;
    margin: 0 0 1.2rem;
    justify-content: center;
    box-shadow: none;
    white-space: nowrap;
    font-size: 1.3rem;
    padding: 0.7rem 0.8rem;
  }
`;

const StatusDotContainer = styled.div`
  position: relative;
  width: 0.8rem;
  height: 0.8rem;
`;

const StatusDot = styled.div<{ color: string }>`
  position: absolute;
  width: 0.8rem;
  height: 0.8rem;
  border-radius: 50%;
  background-color: ${(props) => props.color};
`;

const PulseRing = styled.div<{ color: string }>`
  position: absolute;
  width: 0.8rem;
  height: 0.8rem;
  border-radius: 50%;
  background-color: ${(props) => props.color};
  animation: ${pulse} 2s infinite;
`;

const LastUpdated = () => {
  const { t, i18n } = useTranslation();

  const [mountedAt] = useState(() => Date.now());
  const dotColor = freshnessColor(LAST_UPDATED, mountedAt);

  return (
    <StyledLastUpdated>
      <StatusDotContainer>
        <StatusDot color={dotColor} />
        <PulseRing color={dotColor} />
      </StatusDotContainer>
      {t("lastUpdated")} {formatRankingsTimestamp(LAST_UPDATED, i18n.language)}
    </StyledLastUpdated>
  );
};

export default LastUpdated;
