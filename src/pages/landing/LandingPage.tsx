import styled from "styled-components";
import Hero from "./Hero";
import Features from "./Features";
import StatsPreview from "./StatsPreview";
import BestDeckFinder from "./BestDeckFinder";
import AdInContent from "../../ads/AdInContent";
import { useMarkContentReady } from "../../ads/ContentReadyContext";
import { useDecks } from "../../app/use-decks";
import useWindowSearchParam from "../../app/use-window-search-param";

const StyledLandingPage = styled.div`
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 150rem;
  margin: 0 auto;
  background-color: var(--bg);
`;

const LandingPage = () => {
  const { status } = useDecks();
  useWindowSearchParam();
  useMarkContentReady(status === "ready");

  return (
    <StyledLandingPage>
      <Hero />
      <StatsPreview />
      <Features />
      <AdInContent placement="landing" />
      <BestDeckFinder />
    </StyledLandingPage>
  );
};

export default LandingPage;
