/** A quiet eye that opens the exact card image inline; pressing it again closes the preview. */

import { useId, useRef, useState } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";

interface Props {
  image: string;
  alt: string;
}

const EyeButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: 0.3rem;
  padding: 0.1rem;
  border: 0;
  background: none;
  color: var(--white-82);
  opacity: 0.5;
  cursor: pointer;
  vertical-align: baseline;

  svg {
    display: block;
    width: 1.1em;
    height: 1.1em;
  }

  &:hover,
  &:focus-visible {
    opacity: 1;
    color: var(--link);
  }

  &:focus-visible {
    outline: 1px solid var(--link);
    outline-offset: 1px;
  }
`;

const PreviewFigure = styled.span`
  display: block;
  margin: 0.4rem 0 0.8rem;
`;

const PreviewImage = styled.img`
  display: block;
  width: auto;
  height: auto;
  max-width: min(100%, 21rem);
  max-height: min(72vh, 29.4rem);
  border-radius: 0.8rem;
  border: 1px solid var(--white-82);
`;

const PreviewFailed = styled.span`
  display: block;
  padding: 0.8rem;
  border: 1px dashed var(--white-82);
  border-radius: 0.8rem;
  font-size: 1.3rem;
  color: var(--white-82);
`;

const EyeIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z"
    />
    <circle cx="12" cy="12" r="2.6" fill="currentColor" />
  </svg>
);

const CardPreviewToggle = ({ image, alt }: Props) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  // Each opening is its own attempt: a load error arriving after a close or a
  // reopen belongs to a detached image and must not fail the fresh preview.
  const attemptRef = useRef(0);
  const previewId = useId();

  const toggle = () => {
    attemptRef.current += 1;
    setFailed(false);
    setOpen((wasOpen) => !wasOpen);
  };

  return (
    <>
      <EyeButton
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={open ? previewId : undefined}
        aria-label={t(open ? "pilotGuide.previewClose" : "pilotGuide.previewOpen")}
        data-testid="card-preview-toggle"
        data-open={open ? "true" : "false"}
      >
        <EyeIcon />
      </EyeButton>
      {open && (
        <PreviewFigure id={previewId} data-testid="card-preview" role="figure" aria-label={alt}>
          {(() => {
            if (failed) {
              return (
                <PreviewFailed data-testid="card-preview-failed">
                  {t("pilotGuide.previewError")}
                </PreviewFailed>
              );
            }
            const openedAttempt = attemptRef.current;
            return (
              <PreviewImage
                src={image}
                alt={alt}
                loading="lazy"
                decoding="async"
                data-testid="card-preview-image"
                data-attempt={openedAttempt}
                onError={() => {
                  if (openedAttempt === attemptRef.current) setFailed(true);
                }}
              />
            );
          })()}
        </PreviewFigure>
      )}
    </>
  );
};

export default CardPreviewToggle;
