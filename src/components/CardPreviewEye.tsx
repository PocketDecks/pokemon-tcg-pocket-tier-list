/**
 * A quiet eye that opens the exact card image in a floating non-modal panel.
 * Hovering or keyboard-focusing the card link opens the panel as a transient
 * preview, Escape dismisses it without moving focus, and the eye itself pins
 * and unpins the panel. Only one preview is open at a time: pressing another
 * eye closes the one that was showing. The panel is portaled to the body in
 * document coordinates, so it never reflows the article, stays inside the
 * viewport around its trigger, and scrolls away and back with the article.
 */

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { RefObject } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import {
  resolvePlacement,
} from "./preview-position";
import type { PlacementDecision, PlacementGrowth } from "./preview-position";
import {
  activePreview,
  claimPreview,
  releasePreview,
  subscribeToActivePreview,
} from "./card-preview-store";

import { isNode } from "./dom-guards";

interface Props {
  image: string;
  alt: string;
  linkRef: RefObject<HTMLElement | null>;
}

const PANEL_WIDTH = 336; // 21rem at the 16px root
const CARD_RATIO = 0.7159; // printed card width over height
const FRAME_CHROME = 12; // the frame's padding, border and status line
const IMAGE_CAP = 200; // the image's own max-width, 20rem at the 10px root
const GAP = 6;
const HOVER_CLOSE_DELAY = 250;
const POINTER_FOCUS_WINDOW = 600;

// A real deliberate hover always carries pointer movement, while a browser can
// synthesize an enter for a stationary pointer when the layout under it
// changes. A move counter separates the two without reading any clock.
let pointerMoveCount = 0;
if (typeof window !== "undefined") {
  window.addEventListener(
    "mousemove",
    () => {
      pointerMoveCount += 1;
    },
    { passive: true }
  );
}

const EyeWrapper = styled.span`
  position: relative;
  display: inline-flex;
  align-items: center;
`;

const EyeButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-inline-start: 0.4rem;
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

  /* a touch surface has no hover to fall back on: the eye is the only way to
     open a preview there. The overlay is a fixed 24px square, the WCAG 2.5.8
     AA minimum, centred on the glyph; it is positioned, so it never changes
     the line box, and the one 0.4rem start margin above keeps the same gap
     between the eye and the preceding word on every pointer type. Rows hold
     eyes 27.2px apart, so two overlays cannot overlap. */
  @media (pointer: coarse) {
    position: relative;
    z-index: 1;

    &::after {
      content: "";
      position: absolute;
      top: 50%;
      left: 50%;
      width: 24px;
      height: 24px;
      transform: translate(-50%, -50%);
    }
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
  position: absolute;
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
  margin-inline: auto;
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
  width: min(100%, calc(min(72vh, 28.8rem) * ${CARD_RATIO}));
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
  max-width: 20rem;
  padding: 0.8rem;
  border: 1px dashed var(--line-strong);
  border-radius: 0.5rem;
  font-size: 1.3rem;
  color: var(--text-muted);
`;

/** A plain eye while nothing is showing and a crossed eye while the preview
 * is showing, so the glyph always agrees with the expanded state. */
const EyeIcon = ({ shown }: { shown: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z"
    />
    {shown ? (
      <path d="M4 3.5 20 20.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    ) : (
      <circle cx="12" cy="12" r="2.6" fill="currentColor" />
    )}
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
  const settleRef = useRef(0);
  const anchorDocRef = useRef<number | null>(null);
  const stickyWidth = useRef<{ vw: number; vh: number; width: number; cap: number | null } | null>(null);
  const placementRef = useRef<PlacementDecision | null>(null);
  const placedSize = useRef({ w: 0, h: 0 });
  const suppressHover = useRef(false);
  const suppressAtMoveCount = useRef(0);
  const pointerInside = useRef(false);
  const pointerOnPanel = useRef(false);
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

  // Every opening is its own attempt, and so is every distinct image: a reused
  // open preview that inherits the previous image's failure would never try
  // the new card. Its failure state starts clean and a late error from an
  // earlier, detached image cannot fail it.
  useEffect(() => {
    if (!open) return;
    attemptRef.current += 1;
    setAttempt(attemptRef.current);
    setFailed(false);
    setLoaded(false);
  }, [open, image]);

  const place = useCallback(() => {
    const wrap = wrapRef.current;
    const panel = panelRef.current;
    if (!wrap || !panel) return;
    // only the position is written: the width cap stays the stylesheet's
    // viewport bound, so a width measured under that bound is never written
    // back as the next bound and the panel regrows when room returns
    const wrapRect = wrap.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    // A panel placed above the eye must clear whatever sits above it inside
    // the same card: on an expansion page the hub link carries the card image
    // and name in the row above the eye, so an anchor that stops at the eye
    // opens the panel over that link and swallows its clicks. A link that ends
    // above the eye is that block; a link on the eye's own line ends beside or
    // below it and leaves the anchor exactly where it was.
    const linkRect = linkRef.current?.getBoundingClientRect();
    const anchorTop =
      linkRect && linkRect.bottom <= wrapRect.top + 1 ? linkRect.top : wrapRect.top;
    // the panel's natural width is deterministic: the image at its own caps
    // plus the frame's padding and border. A measured width here would feed a
    // transient mid-relayout box back into the placement.
    const heightLimit = Math.min(window.innerHeight * 0.72, PANEL_WIDTH / CARD_RATIO);
    // the image states show the card at its own caps (20rem wide, the height
    // limit tall); the failed state shows an error box capped at the same 20rem
    const failedBox = panel.querySelector('[data-testid="card-preview-failed"]');
    const naturalWidth = failedBox
      ? Math.min(IMAGE_CAP, window.innerWidth - 16 - FRAME_CHROME) + FRAME_CHROME
      : Math.min(IMAGE_CAP, heightLimit * CARD_RATIO) + FRAME_CHROME;
    const sticky = stickyWidth.current;
    const viewportChanged = !sticky || sticky.vw !== window.innerWidth || sticky.vh !== window.innerHeight;
    const size = !viewportChanged && sticky
      ? { width: sticky.width, height: panelRect.height > 4 ? panelRect.height : heightLimit }
      : { width: naturalWidth, height: panelRect.height > 4 ? panelRect.height : heightLimit };
    // a capped, loaded panel grows once the cap clears: the image renders at
    // its natural width and the frame gets taller. The placement must know
    // that box before it chooses, so the growth is measured directly — the
    // cap is lifted, the real layout is read and the cap is restored without
    // a paint in between
    let growth: PlacementGrowth | undefined;
    const image = failedBox ? null : panel.querySelector("img");
    const cappedNow = /px/.test(panel.style.maxWidth || "");
    if (image && cappedNow && panelRect.height > 4) {
      const previousMaxWidth = panel.style.maxWidth;
      panel.style.maxWidth = "";
      const uncapped = panel.getBoundingClientRect();
      panel.style.maxWidth = previousMaxWidth;
      if (uncapped.height > panelRect.height + 0.01) {
        growth = { width: uncapped.width, height: uncapped.height };
      }
    }
    // the previously placed frame: its written document top and its placed
    // height define the box a scroll rode in with — the content may already
    // have grown inside the unrewritten style, so the live rect cannot tell
    // a scroll-borne poke from one this write is about to introduce
    const prevDecision = placementRef.current;
    const placedDocTop = Number.parseFloat(panel.style.top || "0") || 0;
    const placedHeight = prevDecision?.sh ?? panelRect.height;
    const placedTop = placedDocTop - window.scrollY;
    const placedBottom = placedTop + placedHeight;
    const resolved = resolvePlacement(
      placementRef.current,
      { top: anchorTop, bottom: wrapRect.bottom, left: wrapRect.left, right: wrapRect.right },
      { width: window.innerWidth, height: window.innerHeight, scrollY: window.scrollY },
      size,
      GAP,
      growth
    );
    const { placement, unchanged: geometryUnchanged } = resolved;
    placementRef.current = resolved.decision;
    let top = placement.top;
    // a shifted placement narrows the panel to the side room so the trigger
    // stays clear; the cap is the placement's own decision and is dropped
    // again on every re-place, so no measured width is ever fed back
    const cap = placement.maxWidthCap ?? (viewportChanged ? null : (sticky?.cap ?? null));
    panel.style.maxWidth = cap ? `${cap}px` : "";
    stickyWidth.current = { vw: window.innerWidth, vh: window.innerHeight, width: placement.width, cap };
    // the panel is absolute in the body, so it carries document coordinates:
    // scrolling moves it with the article and back to the same reference
    // an anchor that left the viewport parks the panel beside itself instead
    // of clamping it back onto the screen — but only on an opening, where no
    // stored decision exists yet: a re-place honours the stored mode's
    // document target so the frame rides with the article
    if (!prevDecision && (wrapRect.bottom < 0 || wrapRect.top > window.innerHeight)) {
      if (wrapRect.bottom < 0) {
        top = wrapRect.bottom + GAP;
      } else {
        top = wrapRect.top - GAP - size.height;
      }
      // the parked write is a document-coordinate placement of its own side:
      // the stored decision must match it, or a later re-place would resolve
      // against the fresh choice's viewport-frame guess
      const parkedMode: PlacementDecision["mode"] = wrapRect.bottom < 0 ? "below" : "above";
      const parkedDocTop = top + window.scrollY;
      placementRef.current = {
        mode: parkedMode,
        vw: window.innerWidth,
        vh: window.innerHeight,
        anchorDocTop: wrapRect.top + window.scrollY,
        besideDocTop: parkedDocTop,
        sw: size.width,
        sh: size.height,
      };
    }
    panel.style.left = `${placement.left + window.scrollX}px`;
    panel.style.top = `${top + window.scrollY}px`;
    // the inside-inset bounds are written from the final laid-out box: a size
    // measured before the content settles cannot leave the panel poking past
    // the viewport edge around a visible trigger
    if (wrapRect.bottom >= 0 && wrapRect.top <= window.innerHeight) {
      const written = panel.getBoundingClientRect();
      let left = placement.left;
      let top = placement.top;
      if (!geometryUnchanged) {
        if (written.bottom > window.innerHeight - 8) top = window.innerHeight - 8 - written.height;
        if (top < 8) top = 8;
      } else {
        // a poke this write introduced is corrected while the box fits the
        // viewport; a poke the box already rode in with belongs to the scroll,
        // and the panel fits again when the scroll returns to its trigger
        const fitsVertically = written.height <= window.innerHeight - 16;
        if (
          written.bottom > window.innerHeight - 8 &&
          !(placedBottom > window.innerHeight - 8) &&
          fitsVertically
        ) {
          top = window.innerHeight - 8 - written.height;
        }
        if (top < 8 && !(placedTop < 8) && fitsVertically) top = 8;
        // a correction that would cover the trigger cannot hold the stored
        // decision: the placement resolves fresh against the current viewport
        if (top !== placement.top && top < wrapRect.bottom && top + written.height > wrapRect.top) {
          const fresh = resolvePlacement(
            null,
            { top: anchorTop, bottom: wrapRect.bottom, left: wrapRect.left, right: wrapRect.right },
            { width: window.innerWidth, height: window.innerHeight, scrollY: window.scrollY },
            size,
            GAP,
            growth
          );
          placementRef.current = fresh.decision;
          top = fresh.placement.top;
          left = fresh.placement.left;
          panel.style.maxWidth = fresh.placement.maxWidthCap ? `${fresh.placement.maxWidthCap}px` : "";
          stickyWidth.current = {
            vw: window.innerWidth,
            vh: window.innerHeight,
            width: fresh.placement.width,
            cap: fresh.placement.maxWidthCap ?? null,
          };
        }
      }
      if (written.right > window.innerWidth - 8) left = window.innerWidth - 8 - written.width;
      if (left < 8) left = 8;
      if (left !== placement.left) panel.style.left = `${left + window.scrollX}px`;
      if (top !== placement.top) panel.style.top = `${top + window.scrollY}px`;
      placedSize.current = { w: written.width, h: written.height };
    }
    anchorDocRef.current = wrapRect.top + window.scrollY;
  }, [linkRef]);

  const placeAndSettle = useCallback(() => {
    place();
    // a box measured before the content settles, a just-loaded image or a
    // font swap, can grow after the write: the settled box is re-placed until
    // its measure stops changing
    window.cancelAnimationFrame(settleRef.current);
    const settle = () => {
      const panel = panelRef.current;
      if (!panel) return;
      const before = panel.getBoundingClientRect();
      const decision = placementRef.current;
      // a placement judged on a transient mid-relayout box understates the
      // frame it placed: the realized box differing from the size the decision
      // was made for re-places against the settled geometry
      const sizeDrift =
        !!decision &&
        (Math.abs(before.width - decision.sw) > 0.01 ||
          Math.abs(before.height - decision.sh) > 0.01);
      // a box already at its placed size is settled: re-placing it again would
      // rewrite document coordinates against the current scroll offset and
      // drag the panel relative to its article
      if (
        !sizeDrift &&
        Math.abs(before.width - placedSize.current.w) <= 0.01 &&
        Math.abs(before.height - placedSize.current.h) <= 0.01
      ) {
        return;
      }
      place();
      const after = panel.getBoundingClientRect();
      if (
        panel.isConnected &&
        (Math.abs(after.width - before.width) > 0.01 || Math.abs(after.height - before.height) > 0.01)
      ) {
        settleRef.current = window.requestAnimationFrame(settle);
      }
    };
    settleRef.current = window.requestAnimationFrame(settle);
  }, [place]);

  useLayoutEffect(() => {
    if (!open) {
      stickyWidth.current = null;
      placementRef.current = null;
      return;
    }
    // a pending-to-loaded or pending-to-error flip changes the box the cap was
    // sized for: the next placement re-judges whether a cap is still needed
    stickyWidth.current = null;
    placeAndSettle();
    window.addEventListener("resize", placeAndSettle);
    return () => {
      window.cancelAnimationFrame(settleRef.current);
      window.removeEventListener("resize", placeAndSettle);
    };
  }, [open, loaded, failed, placeAndSettle]);

  // Plain scrolling moves the trigger and the panel through the viewport
  // together and never re-places them. A shift of the content above the
  // trigger, from scroll anchoring or a late image, moves the trigger's
  // document position without a scroll event, so a light interval keeps the
  // panel translated by the same amount to keep sitting beside it.
  useEffect(() => {
    if (!open) return;
    const drift = () => {
      const wrap = wrapRef.current;
      const panel = panelRef.current;
      if (!wrap || !panel || anchorDocRef.current === null) return;
      const docTop = wrap.getBoundingClientRect().top + window.scrollY;
      const delta = docTop - anchorDocRef.current;
      if (Math.abs(delta) > 1) {
        anchorDocRef.current = docTop;
        panel.style.top = `${Number.parseFloat(panel.style.top || "0") + delta}px`;
        // the beside mode pins its placed document top: without the same
        // translation a later re-place resolves the stored top against the
        // moved anchor and snaps the panel back to where the drift began
        const decision = placementRef.current;
        if (decision) {
          placementRef.current = { ...decision, besideDocTop: decision.besideDocTop + delta };
        }
      }
      // The catch-up answers one thing: a box that grew after the placement
      // that sized it (a late image or font settle). Ordinary scroll moves the
      // whole page, the panel rides with the article and may cross a viewport
      // edge with its trigger, and a box riding at its placed size never
      // re-places — that is what keeps the document anchor stable.
      const rect = panel.getBoundingClientRect();
      const wrapRect = wrap.getBoundingClientRect();
      const grew =
        Math.abs(rect.width - placedSize.current.w) > 0.01 ||
        Math.abs(rect.height - placedSize.current.h) > 0.01;
      const clipped =
        rect.top < 8 ||
        rect.bottom > window.innerHeight - 8 ||
        rect.right > window.innerWidth - 8 ||
        rect.left < 8;
      // A content shift can carry an unchanged box below the fold: the
      // translated panel follows its eye down and the card it holds no longer
      // fits, while the box itself kept its placed size. Only the lower and
      // right edges earn a re-place here: a shift that also moves the scroll
      // position can leave the frame above the viewport, and chasing that would
      // turn a scroll into a re-place. Plain scrolling moves both together,
      // leaves delta at zero and never re-places, so the document anchor stays
      // where it was.
      const pushedOut = rect.bottom > window.innerHeight - 8 || rect.right > window.innerWidth - 8;
      if (
        ((grew && clipped) || (Math.abs(delta) > 1 && pushedOut)) &&
        wrapRect.bottom >= 0 &&
        wrapRect.top <= window.innerHeight
      ) {
        placeAndSettle();
      }
    };
    const timer = window.setInterval(drift, 250);
    return () => window.clearInterval(timer);
  }, [open, placeAndSettle]);

  // The guard-free opener. Keyboard focus is a fresh intent even while the
  // pointer rests on the trigger, so it must not pass the pointer suppression.
  const showTransient = useCallback(() => {
    claimPreview(previewId);
    setTransient(true);
  }, [previewId]);

  const openTransient = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    if (suppressHover.current) {
      // the suppression lifts only once the pointer has really moved since it
      // was set: a synthesized enter under a stationary pointer stays closed
      if (pointerMoveCount <= suppressAtMoveCount.current) return;
      suppressHover.current = false;
    }
    showTransient();
  }, [showTransient]);

  const scheduleClose = useCallback(() => {
    // Leaving the link, eye or panel lifts the unpin/Escape suppression: the
    // next deliberate hover opens the preview again.
    suppressHover.current = false;
    if (pinned) return;
    // The preview stays while the pointer is still over its trigger surfaces
    // (the link, the eye wrapper or the panel), even when focus has moved on.
    if (pointerInside.current || pointerOnPanel.current) return;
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
    // arriving on the eye itself is not a deliberate hover: the eye is a
    // control, so the pointer only holds here and the press opens
    const enterWrap = () => {
      pointerInside.current = true;
      window.clearTimeout(closeTimer.current);
    };
    const pointerDown = () => {
      pointerDownAt.current = Date.now();
    };
    const focus = () => {
      if (Date.now() - pointerDownAt.current < POINTER_FOCUS_WINDOW) return;
      // a keyboard arrival after Escape is a deliberate new intent: the
      // stationary-pointer suppression governs pointer entry only, so focus
      // lifts it instead of being rejected by it
      suppressHover.current = false;
      window.clearTimeout(closeTimer.current);
      showTransient();
    };
    // focusout bubbles from the link and from the eye, so a keyboard move
    // inside the wrapper keeps the preview and a move out of it closes later
    const focusIn = () => {
      window.clearTimeout(closeTimer.current);
    };
    const focusOut = (event: FocusEvent) => {
      const next = isNode(event.relatedTarget) ? event.relatedTarget : null;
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
    wrap.addEventListener("mouseenter", enterWrap);
    wrap.addEventListener("mouseleave", leaveWrap);
    return () => {
      link.removeEventListener("mouseenter", enter);
      link.removeEventListener("mouseleave", leaveLink);
      link.removeEventListener("pointerdown", pointerDown);
      link.removeEventListener("focus", focus);
      link.removeEventListener("blur", scheduleClose);
      wrap.removeEventListener("focusin", focusIn);
      wrap.removeEventListener("focusout", focusOut);
      wrap.removeEventListener("mouseenter", enterWrap);
      wrap.removeEventListener("mouseleave", leaveWrap);
    };
  }, [linkRef, openTransient, scheduleClose, showTransient]);

  // Escape dismisses the preview wherever it stands, whether a hover opened it
  // or the eye pinned it, and focus never moves: the reader stays on the
  // control that opened it. The reopen suppression only applies while the
  // pointer is being held on the trigger surfaces, so a fresh deliberate hover
  // from elsewhere reopens on its first enter; a pointer resting on the panel
  // is not held on a trigger.
  useEffect(() => {
    if (!open) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      window.clearTimeout(closeTimer.current);
      if (pointerInside.current) {
        suppressHover.current = true;
        suppressAtMoveCount.current = pointerMoveCount;
      }
      // the panel hold dies with the panel Escape removes: the pointer was over
      // a surface that no longer exists. A hold on the link or the eye is a
      // fact about where the pointer still is, so it survives the dismissal and
      // a later focus-opened panel is not closed under a resting pointer.
      pointerOnPanel.current = false;
      setTransient(false);
      // a pinned preview closes too: leaving it up strands a keyboard reader
      // with the eye as the only exit
      setPinned(false);
      releasePreview(previewId);
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [open, previewId]);

  // A pointer press or tap outside the preview's surfaces dismisses the
  // transient preview and leaves the pressed control's own action untouched:
  // the event is only observed, never stopped. A pinned preview keeps waiting
  // for its own eye, and a press inside the panel never dismisses.
  useEffect(() => {
    if (!open || pinned) return;
    const outside = (event: PointerEvent) => {
      const target = isNode(event.target) ? event.target : null;
      if (panelRef.current?.contains(target) || wrapRef.current?.contains(target)) return;
      window.clearTimeout(closeTimer.current);
      setTransient(false);
      releasePreview(previewId);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open, pinned, previewId]);

  // The panel's pointer hold is tracked with native listeners: a portal
  // mounts the panel outside the root container, where React's synthetic
  // enter and leave are unreliable in a real browser.
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;
    const enter = () => {
      pointerOnPanel.current = true;
      openTransient();
    };
    const leave = () => {
      pointerOnPanel.current = false;
      scheduleClose();
    };
    panel.addEventListener("mouseenter", enter);
    panel.addEventListener("mouseleave", leave);
    return () => {
      panel.removeEventListener("mouseenter", enter);
      panel.removeEventListener("mouseleave", leave);
      // the panel unmounts without a leave when Escape or a press closes it
      pointerOnPanel.current = false;
    };
  }, [open, openTransient, scheduleClose]);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const togglePinned = () => {
    if (open) {
      // the eye reads "Hide card image" while anything is showing, so the
      // press closes it, whatever opened it; the pointer is being held on the
      // eye, so a fresh pointer enter reopens only after a real departure
      suppressHover.current = true;
      suppressAtMoveCount.current = pointerMoveCount;
      setTransient(false);
      setPinned(false);
      releasePreview(previewId);
      return;
    }
    claimPreview(previewId);
    if (!hoverCapable()) {
      // the touch equivalent of a hover opening: the tap shows the panel as a
      // transient preview that an outside tap dismisses
      setTransient(true);
      return;
    }
    setPinned(true);
  };

  const eye = (
    <EyeWrapper ref={wrapRef} data-testid="card-preview-toggle">
      <EyeButton
        type="button"
        onClick={togglePinned}
        aria-expanded={open}
        aria-controls={open ? previewId : undefined}
        aria-label={`${t(open ? "pilotGuide.previewClose" : "pilotGuide.previewOpen")} (${alt})`}
        data-testid="card-preview-eye"
        data-open={open ? "true" : "false"}
      >
        <EyeIcon shown={open} />
      </EyeButton>
    </EyeWrapper>
  );

  return (
    <>
      {eye}
      {open &&
        createPortal(
          <Panel
            id={previewId}
            ref={panelRef}
            data-testid="card-preview"
            data-attempt={attempt}
            role="figure"
            aria-label={alt}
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
                  key={`${image}:${attempt}`}
                  src={image}
                  alt={alt}
                  decoding="async"
                  $visible={loaded}
                  data-testid="card-preview-image"
                  data-visible={loaded ? "true" : "false"}
                  onLoad={() => {
                    setLoaded(true);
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
