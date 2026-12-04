/**
 * A quiet eye that opens the exact card image in a floating non-modal panel.
 * Hovering or keyboard-focusing the card link opens the panel as a transient
 * preview, Escape dismisses it without moving focus, and the eye itself pins
 * and unpins the panel. Only one preview is open at a time: pressing another
 * eye closes the one that was showing. The panel is portaled to the body and
 * clamped inside the viewport, so it never reflows the article.
 */

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { panelPosition } from "./preview-position";
import {
  activePreview,
  claimPreview,
  releasePreview,
  subscribeToActivePreview,
} from "./card-preview-store";

interface Props {
  image: string;
  alt: string;
  linkRef: RefObject<HTMLElement | null>;
}

const PANEL_WIDTH = 336; // 21rem at the 16px root
const CARD_RATIO = 0.7159; // printed card width over height
const GAP = 6;
const HOVER_CLOSE_DELAY = 250;
const POINTER_FOCUS_WINDOW = 600;

const EyeWrapper = styled.span`
  position: relative;
  display: inline-flex;
  align-items: center;
`;

const EyeButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: 0.3rem;
  padding: 0.1rem;
  border: 0;
  background: none;
  color: var(--text-muted);
  cursor: pointer;
  vertical-align: baseline;

  svg {
    display: block;
    width: 1.1em;
    height: 1.1em;
  }

  &:hover,
  &:focus-visible {
    color: var(--link);
  }

  &:focus-visible {
    outline: 1px solid var(--link);
    outline-offset: 1px;
  }
`;

const Panel = styled.span`
  position: fixed;
  z-index: 40;
  display: block;
  width: fit-content;
  max-width: calc(100vw - 16px);
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: 0.6rem;
  padding: 2px;
  box-shadow: var(--shadow-medium);
`;

const PanelImage = styled.img<{ $visible: boolean }>`
  display: block;
  width: auto;
  height: auto;
  max-width: min(100%, 20rem);
  max-height: min(72vh, 28.8rem);
  border-radius: 0.5rem;
  visibility: ${(props) => (props.$visible ? "visible" : "hidden")};
`;

/** A stable ratio-preserving placeholder while the full card is in flight. It
 * carries the same height limit as the image, so the panel stays inside a
 * short viewport before the image arrives, and its width derives from that
 * height through the card's own ratio, so the frame keeps the size the loaded
 * image will have. */
const PanelPending = styled.span`
  display: grid;
  place-items: center;
  height: min(72vh, 28.8rem);
  max-width: 100%;
  aspect-ratio: ${CARD_RATIO};
  padding: 0.8rem;
  border-radius: 0.4rem;
  border: 1px dashed var(--line-strong);
  font-size: 1.3rem;
  color: var(--text-muted);
  text-align: center;
`;

/** The one live region for the panel's status text. It is mounted for the
 * panel's whole lifetime and holds only the text, so a change from loading to
 * failure is announced, and the image stays outside it. */
const PanelLive = styled.span`
  display: contents;
`;

const PanelFailed = styled.span`
  display: block;
  padding: 0.8rem;
  border: 1px dashed var(--line-strong);
  border-radius: 0.5rem;
  font-size: 1.3rem;
  color: var(--text-muted);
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

const hoverCapable = (): boolean => {
  try {
    return window.matchMedia("(hover: hover)").matches;
  } catch {
    return true;
  }
};

const CardPreviewEye = ({ image, alt, linkRef }: Props) => {
  const { t } = useTranslation();
  const [pinned, setPinned] = useState(false);
  const [transient, setTransient] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const attemptRef = useRef(0);
  const closeTimer = useRef<number | undefined>(undefined);
  const suppressHover = useRef(false);
  const pointerInside = useRef(false);
  const pointerDownAt = useRef(0);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLSpanElement>(null);
  const previewId = useId();
  const ownerId = useSyncExternalStore(subscribeToActivePreview, activePreview);
  const open = (pinned || transient) && ownerId === previewId;

  // A preview that loses the screen to a newer one forgets its own state, so a
  // later press starts clean instead of reopening behind another panel.
  useEffect(() => {
    if (ownerId === null || ownerId === previewId) return;
    setPinned(false);
    setTransient(false);
  }, [ownerId, previewId]);

  useEffect(() => () => releasePreview(previewId), [previewId]);

  // Every opening is its own attempt: its failure state starts clean and a
  // late error from an earlier, detached image cannot fail it.
  useEffect(() => {
    if (!open) return;
    attemptRef.current += 1;
    setAttempt(attemptRef.current);
    setFailed(false);
    setLoaded(false);
  }, [open]);

  const place = useCallback(() => {
    const wrap = wrapRef.current;
    const panel = panelRef.current;
    if (!wrap || !panel) return;
    // only the position is written: the width cap stays the stylesheet's
    // viewport bound, so a width measured under that bound is never written
    // back as the next bound and the panel regrows when room returns
    const wrapRect = wrap.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const estimated = Math.min(window.innerHeight * 0.72, PANEL_WIDTH / CARD_RATIO);
    const size = {
      width: panelRect.width > 0 ? panelRect.width : PANEL_WIDTH,
      height: panelRect.height > 4 ? panelRect.height : estimated,
    };
    const placement = panelPosition(
      { top: wrapRect.top, bottom: wrapRect.bottom, left: wrapRect.left },
      { width: window.innerWidth, height: window.innerHeight },
      size,
      GAP
    );
    panel.style.left = `${placement.left}px`;
    panel.style.top = `${placement.top}px`;
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, loaded, failed, place]);

  const openTransient = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    if (suppressHover.current) {
      suppressHover.current = false;
      return;
    }
    claimPreview(previewId);
    setTransient(true);
  }, [previewId]);

  const scheduleClose = useCallback(() => {
    // Leaving the link, eye or panel lifts the unpin/Escape suppression: the
    // next deliberate hover opens the preview again.
    suppressHover.current = false;
    if (pinned) return;
    // The preview stays while the pointer is still over its trigger surfaces
    // (the link, the eye wrapper or the panel), even when focus has moved on.
    if (pointerInside.current) return;
    // A focus-opened preview stays while keyboard focus sits on the anchor or
    // anywhere in the eye's wrapper, even when the pointer departs.
    const active = document.activeElement;
    if (linkRef.current?.contains(active) || wrapRef.current?.contains(active)) return;
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setTransient(false);
      releasePreview(previewId);
    }, HOVER_CLOSE_DELAY);
  }, [pinned, linkRef, previewId]);

  // Hover and keyboard-focus intents on the link and on the eye share the same
  // transient preview; a close delay bridges the pointer path to the panel.
  // The eye's own focus deliberately opens nothing: Enter/Space activates it.
  useEffect(() => {
    const link = linkRef.current;
    const wrap = wrapRef.current;
    if (!link || !wrap) return;
    const enter = () => {
      pointerInside.current = true;
      if (hoverCapable()) openTransient();
    };
    const pointerDown = () => {
      pointerDownAt.current = Date.now();
    };
    const focus = () => {
      if (Date.now() - pointerDownAt.current < POINTER_FOCUS_WINDOW) return;
      openTransient();
    };
    // focusout bubbles from the link and from the eye, so a keyboard move
    // inside the wrapper keeps the preview and a move out of it closes later
    const focusIn = () => {
      window.clearTimeout(closeTimer.current);
    };
    const focusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null;
      if (next !== null && wrap.contains(next)) {
        window.clearTimeout(closeTimer.current);
        return;
      }
      scheduleClose();
    };
    const leaveLink = () => {
      // the eye wrapper sits beside the link, not around it, so a pointer
      // leaving the link for the page never passes the wrapper: the link's
      // own departure clears the pointer hold
      pointerInside.current = false;
      scheduleClose();
    };
    const leaveWrap = () => {
      pointerInside.current = false;
      scheduleClose();
    };
    link.addEventListener("mouseenter", enter);
    link.addEventListener("mouseleave", leaveLink);
    link.addEventListener("pointerdown", pointerDown);
    link.addEventListener("focus", focus);
    link.addEventListener("blur", scheduleClose);
    wrap.addEventListener("focusin", focusIn);
    wrap.addEventListener("focusout", focusOut);
    wrap.addEventListener("mouseenter", enter);
    wrap.addEventListener("mouseleave", leaveWrap);
    return () => {
      link.removeEventListener("mouseenter", enter);
      link.removeEventListener("mouseleave", leaveLink);
      link.removeEventListener("pointerdown", pointerDown);
      link.removeEventListener("focus", focus);
      link.removeEventListener("blur", scheduleClose);
      wrap.removeEventListener("focusin", focusIn);
      wrap.removeEventListener("focusout", focusOut);
      wrap.removeEventListener("mouseenter", enter);
      wrap.removeEventListener("mouseleave", leaveWrap);
    };
  }, [linkRef, openTransient, scheduleClose]);

  // Escape dismisses the transient preview where it stands: focus never moves.
  useEffect(() => {
    if (!open) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      window.clearTimeout(closeTimer.current);
      suppressHover.current = true;
      setTransient(false);
      if (!pinned) releasePreview(previewId);
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [open, pinned, previewId]);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const togglePinned = () => {
    if (pinned) {
      // Unpinning closes the panel outright, even when the pointer is still on
      // the eye; a fresh pointer enter reopens it.
      suppressHover.current = true;
      setTransient(false);
      setPinned(false);
      releasePreview(previewId);
      return;
    }
    claimPreview(previewId);
    setPinned(true);
  };

  const eye = (
    <EyeWrapper ref={wrapRef} data-testid="card-preview-toggle">
      <EyeButton
        type="button"
        onClick={togglePinned}
        aria-expanded={pinned}
        aria-controls={pinned ? previewId : undefined}
        aria-label={t(pinned ? "pilotGuide.previewClose" : "pilotGuide.previewOpen")}
        data-testid="card-preview-eye"
        data-open={open ? "true" : "false"}
      >
        <EyeIcon />
      </EyeButton>
    </EyeWrapper>
  );

  return (
    <>
      {eye}
      {open &&
        createPortal(
          <Panel
            id={pinned ? previewId : undefined}
            ref={panelRef}
            data-testid="card-preview"
            data-attempt={attempt}
            role="figure"
            aria-label={alt}
            onMouseEnter={() => {
              pointerInside.current = true;
              openTransient();
            }}
            onMouseLeave={() => {
              pointerInside.current = false;
              scheduleClose();
            }}
          >
            <PanelLive role="status" aria-live="polite" data-testid="card-preview-status">
              {failed ? (
                <PanelFailed data-testid="card-preview-failed">
                  {t("pilotGuide.previewError")}
                </PanelFailed>
              ) : (
                !loaded && (
                  <PanelPending data-testid="card-preview-loading">
                    {t("pilotGuide.previewLoading")}
                  </PanelPending>
                )
              )}
            </PanelLive>
            {!failed && (
              <PanelImage
                  src={image}
                  alt={alt}
                  decoding="async"
                  $visible={loaded}
                  data-testid="card-preview-image"
                  data-visible={loaded ? "true" : "false"}
                  onLoad={() => {
                    setLoaded(true);
                    place();
                  }}
                  onError={() => {
                    if (attempt > 0 && attempt === attemptRef.current) setFailed(true);
                  }}
                />
            )}
          </Panel>,
          document.body
        )}
    </>
  );
};

export default CardPreviewEye;
