import styled from "styled-components";
import { cardIdFromImage, cardThumbUrl, deckThumbUrl, onDeckThumbError } from "../app/deck-thumb";

const THUMB_SIZES = { small: 96, large: 183 };

const ArtFrame = styled.span<{ $size: number; $portrait: boolean }>`
    position: relative;
    display: inline-block;
    flex-shrink: 0;
    width: ${(props) => props.$size}rem;
    height: ${(props) => (props.$portrait ? props.$size * (512 / 366) : props.$size)}rem;
    border-radius: 0.6rem;
    overflow: hidden;
    background: var(--fill-hover);
`;

const Art = styled.img`
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;

    &[data-fallback="true"] {
        transform: scale(2.8);
        transform-origin: 50% 29.4%;
    }
`;

const DeckArt = ({ src, size, portrait = false }: { src?: string; size: number; portrait?: boolean }) => {
    const cardId = src ? cardIdFromImage(src) : null;
    const small = size <= 3.2;
    const thumbSize = small ? THUMB_SIZES.small : THUMB_SIZES.large;
    const srcSet = cardId
        ? `${deckThumbUrl(cardId, THUMB_SIZES.small)} ${THUMB_SIZES.small}w, ${deckThumbUrl(cardId, THUMB_SIZES.large)} ${THUMB_SIZES.large}w`
        : undefined;
    return (
        <ArtFrame $size={size} $portrait={portrait}>
            {src && (
                <Art
                    key={cardId ? (portrait ? cardThumbUrl(cardId, 240) : deckThumbUrl(cardId, thumbSize)) : src}
                    src={cardId ? (portrait ? cardThumbUrl(cardId, 240) : deckThumbUrl(cardId, thumbSize)) : src}
                    srcSet={portrait ? undefined : srcSet}
                    sizes={small ? "3.2rem" : "7.2rem"}
                    onError={onDeckThumbError(src)}
                    alt=""
                    width={thumbSize}
                    height={thumbSize}
                    loading="lazy"
                />
            )}
        </ArtFrame>
    );
};

export default DeckArt;
