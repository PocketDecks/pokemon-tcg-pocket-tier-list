import styled from "styled-components";
import { cardThumbHeight, cardThumbSrcSet, cardThumbUrl, onDeckThumbError } from "../../app/deck-thumb";

const THUMB_WIDTH = 240;

const CoreGrid = styled.ul`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.8rem 1.4rem;
  max-width: 76rem;
  margin: 0;
  padding: 0;
  list-style: none;

  @media (min-width: 600px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  @media (min-width: 900px) {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
`;

const CoreItem = styled.li`
  display: grid;
  gap: 0.6rem;
  container-type: inline-size;
`;

const CoreFrame = styled.div`
  position: relative;
  border-radius: 0.5rem;
  overflow: hidden;
`;

const CoreImage = styled.img`
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 63 / 88;
`;

const CoreCount = styled.span`
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.8em;
  height: 1.8em;
  padding: 0 0.4em;
  border-radius: 0.4rem;
  background: var(--bg);
  color: var(--main);
  font-size: 1.1rem;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  box-shadow: 0 0 0 1px var(--line-strong);
`;

const CoreName = styled.span`
  min-height: 3.6rem;
  color: var(--text-muted);
  font-size: 1.3rem;
  line-height: 1.35;
`;

export interface CoreCardRecord {
  id: string;
  name: string;
  count: number;
  image: string;
}

const CoreCardSection = ({ cards, empty }: { cards: CoreCardRecord[]; empty: React.ReactNode }) => {
  if (cards.length === 0) return <>{empty}</>;
  return (
    <CoreGrid>
      {cards.map((card, index) => (
        <CoreItem key={card.id}>
          <CoreFrame>
            <CoreImage
              src={cardThumbUrl(card.id, THUMB_WIDTH)}
              srcSet={cardThumbSrcSet(card.id)}
              sizes="(max-width: 600px) calc((100vw - 7.2rem) / 3), (max-width: 900px) calc((100vw - 9rem) / 4), min(126px, calc((100vw - 12rem) / 6))"
              width={THUMB_WIDTH}
              height={cardThumbHeight(THUMB_WIDTH)}
              alt={card.name}
              loading={index < 4 ? undefined : "lazy"}
              onError={onDeckThumbError(card.image)}
            />
            <CoreCount>{card.count}</CoreCount>
          </CoreFrame>
          <CoreName>{card.name}</CoreName>
        </CoreItem>
      ))}
    </CoreGrid>
  );
};

export default CoreCardSection;
