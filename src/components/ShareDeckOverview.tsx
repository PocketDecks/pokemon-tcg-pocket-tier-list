import { useCallback, useEffect, useRef, useState } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { QRCodeCanvas } from "qrcode.react";
import { isHtmlElement } from "./dom-guards";
import { focusFirst, trackPresses, trapFocus } from "./popup-focus";
import { makeOutsideInert } from "./popup-inert";
import { acquirePopup } from "./popup-state";
import { deckSlug } from "../app/deck-slug";
import { deckHref } from "../app/deck-window-link";
import { useMetaWindow } from "../app/use-meta-window";
import { drawCard, loadCardImage, loadCardRowImage } from "./share-deck-renderer";
import { buildShareAltText, buildShareText, BLUESKY_IMAGE_MAX_BYTES, shareOverviewLines } from "../app/share-overview";
import { canvasToCappedPngBlob } from "./share-deck-renderer";
import type { ShareOverviewCard } from "../app/share-overview";
import type { ShareOverviewModel } from "../app/share-overview";
import { brandTokens, shareCardTokens, themeTokens } from "../styles/theme-tokens";
import logo from "../assets/logo.webp";


const ShareButton = styled.button`
  display: inline-flex;
  align-items: center;
  min-height: 4.4rem;
  padding: 0 2rem;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  background: transparent;
  color: var(--main);
  font: inherit;
  font-size: 1.5rem;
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

const HiddenQr = styled.div`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  pointer-events: none;
`;

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 2.4rem;
  background: ${shareCardTokens.scrim};
  backdrop-filter: blur(3px);
`;

const Dialog = styled.div`
  display: grid;
  gap: 0.8rem;
  width: min(46rem, 100%);
  max-height: 100%;
  overflow: auto;
  padding: 1.2rem;
  border: 1px solid var(--line-strong);
  border-radius: 1.2rem;
  background: var(--bg);
`;

const DialogHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.6rem;
`;

const DialogTitle = styled.h2`
  font-size: 1.8rem;
`;

const Preview = styled.img`
  display: block;
  width: 100%;
  height: auto;
  max-height: 44vh;
  object-fit: contain;
  border-radius: 0.8rem;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--main);
    outline-offset: 3px;
  }
`;

const DialogActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
`;

const ReviewText = styled.textarea`
  width: 100%;
  min-height: 4rem;
  padding: 0.8rem 1.2rem;
  border: 1px solid var(--line-strong);
  border-radius: 0.8rem;
  background: var(--bg);
  color: var(--main);
  font: inherit;
  font-size: 1.4rem;
  resize: vertical;

  &:focus-visible {
    outline: 2px solid var(--main);
    outline-offset: 2px;
  }
`;

const ReviewLabel = styled.label`
  display: block;
  margin-bottom: 0.6rem;
  font-size: 1.3rem;
  font-weight: 600;
  color: var(--main);
`;

const ConnectRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
`;

const HandleInput = styled.input`
  flex: 1 1 18rem;
  min-height: 4.4rem;
  padding: 0 1.2rem;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  background: var(--bg);
  color: var(--main);
  font: inherit;
  font-size: 1.4rem;

  &:focus-visible {
    outline: 2px solid var(--main);
    outline-offset: 2px;
  }
`;

const DialogButton = styled.button<{ $primary?: boolean }>`
  min-height: 4.4rem;
  padding: 0 1.8rem;
  border-radius: 999px;
  border: 1px solid ${(props) => (props.$primary ? "transparent" : "var(--line-strong)")};
  background: ${(props) => (props.$primary ? "var(--main)" : "transparent")};
  color: ${(props) => (props.$primary ? "var(--bg)" : "var(--main)")};
  font: inherit;
  font-size: 1.4rem;
  font-weight: 600;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--main);
    outline-offset: 3px;
  }

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;


const IconButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 4.4rem;
  height: 4.4rem;
  padding: 0;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: transparent;
  color: var(--main);
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid var(--main);
    outline-offset: 3px;
  }

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

const BrandIcon = styled.svg`
  width: 2rem;
  height: 2rem;
  fill: currentColor;

  &[data-brand="bluesky"] {
    fill: ${brandTokens.blueskyBlue};
  }
`;

const TWITTER_PATH =
  "M16 3.038c-.59.26-1.22.437-1.885.517.677-.407 1.198-1.05 1.443-1.816-.634.375-1.337.648-2.085.795-.598-.638-1.45-1.036-2.396-1.036-1.812 0-3.282 1.468-3.282 3.28 0 .258.03.51.085.75C5.152 5.39 2.733 4.182 1.114 2.1.83 2.583.665 3.147.665 3.75c0 1.14.58 2.143 1.46 2.732-.538-.017-1.045-.165-1.487-.41v.04c0 1.59 1.13 2.918 2.633 3.22-.276.074-.566.114-.865.114-.21 0-.416-.02-.617-.058.418 1.304 1.63 2.253 3.067 2.28-1.124.88-2.54 1.404-4.077 1.404-.265 0-.526-.015-.783-.045 1.453.93 3.178 1.474 5.032 1.474 6.038 0 9.34-5 9.34-9.338 0-.143-.004-.284-.01-.425.64-.463 1.198-1.04 1.638-1.7z";

const BLUESKY_PATH =
  "M123.121 33.6637C188.241 82.5526 258.281 181.681 284 234.873C309.719 181.681 379.759 82.5526 444.879 33.6637C491.866 -1.61183 568 -28.9064 568 57.9464C568 75.2916 558.055 203.659 552.222 224.501C531.947 296.954 458.067 315.434 392.347 304.249C507.222 323.8 536.444 388.56 473.333 453.32C353.473 576.312 301.061 422.461 287.631 383.039C285.169 375.812 284.017 372.431 284 375.306C283.983 372.431 282.831 375.812 280.369 383.039C266.939 422.461 214.527 576.312 94.6667 453.32C31.5556 388.56 60.7778 323.8 175.653 304.249C109.933 315.434 36.0535 296.954 15.7778 224.501C9.94525 203.659 0 75.2916 0 57.9464C0 -28.9064 76.1345 -1.61183 123.121 33.6637Z";

interface Props {
  model: ShareOverviewModel;
  deckName: string;
  deckCode: string | null;
}

const ShareDeckOverview = ({ model, deckName, deckCode }: Props) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [buildState, setBuildState] = useState<"loading" | "ready" | "failed">("loading");
  const [shareError, setShareError] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<() => void>(() => {});
  const closeDialog = useCallback(() => setOpen(false), []);
  closeRef.current = closeDialog;

  const [reviewText, setReviewText] = useState("");
  const [blueskyDid, setBlueskyDid] = useState<string | null>(null);
  const [blueskyHandle, setBlueskyHandle] = useState("");
  const [posting, setPosting] = useState(false);
  const [postedUri, setPostedUri] = useState<string | null>(null);
  const [postError, setPostError] = useState(false);
  const [publishedHash, setPublishedHash] = useState<string | null>(null);
  const { window: metaWindow } = useMetaWindow();
  const labels = useCallback(
    () => ({
      winRate: t("compare.winRate"),
      metaShare: t("deckPage.metaShare"),
      games: t("deckPage.shareOverviewGames"),
      alternatives: t("deckPage.alternatives"),
      strong: t("deckPage.strongAgainst"),
      weak: t("deckPage.weakAgainst"),
      cards: t("deckPage.cards"),
    }),
    [t]
  );

  const site = "pocketdecks.top";

  const build = useCallback(async (): Promise<HTMLCanvasElement | null> => {
    const canvas = canvasRef.current;
    if (canvas === null) return null;

    const cardRows = shareOverviewLines(model, {
      winRate: t("compare.winRate"),
      metaShare: t("deckPage.metaShare"),
      games: t("deckPage.shareOverviewGames"),
      alternatives: t("deckPage.alternatives"),
      strong: t("deckPage.strongAgainst"),
      weak: t("deckPage.weakAgainst"),
      cards: t("deckPage.cards"),
    }).cards;

    const images = await Promise.all(cardRows.map((card) => loadCardRowImage(card)));
    const cardImages = new Map<string, HTMLImageElement | null>(
      cardRows.map((card, index) => [card.image, images[index] ?? null])
    );

    const qr = qrRef.current?.querySelector("canvas") ?? null;
    drawCard({
      canvas,
      model,
      labels: {
        winRate: t("compare.winRate"),
        metaShare: t("deckPage.metaShare"),
        games: t("deckPage.shareOverviewGames"),
        alternatives: t("deckPage.alternatives"),
        strong: t("deckPage.strongAgainst"),
        weak: t("deckPage.weakAgainst"),
        cards: t("deckPage.cards"),
      },
      sectionLabels: {
        cards: t("deckPage.cards"),
        alternatives: t("deckPage.alternatives"),
        strong: t("deckPage.strongAgainst"),
        weak: t("deckPage.weakAgainst"),
      },
      qr,
      site,
      scanLabel: t("deckPage.shareQrHeading"),
      cardImages,
      logoImage: await loadCardImage(logo),
    });
    return canvas;
  }, [model, t]);

  useEffect(() => {
    if (!open) {
      setImage(null);
      setImageUrl(null);
      setBuildState("loading");
      setShareError(false);
      setPostedUri(null);
      setPostError(false);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setImage(null);
    setImageUrl(null);
    setBuildState("loading");
    setShareError(false);
    setPostedUri(null);
    setPostError(false);
    import("../app/bluesky-client")
      .then((module) => module.restoreBlueskySession())
      .then((restored: { did: string } | null) => {
        if (!cancelled && restored !== null) setBlueskyDid(restored.did);
      })
      .catch(() => {});
    build()
      .then(async (canvas) => {
        if (cancelled || canvas === null) return;
        setReviewText(
          buildShareText(model.deckName, window.location.origin, deckHref(deckSlug(deckName), metaWindow))
        );
        const blob = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob(resolve, "image/png");
        });
        if (cancelled || blob === null) {
          if (!cancelled) setBuildState("failed");
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setImageUrl(objectUrl);
        setImage(objectUrl);
        setBuildState("ready");
      })
      .catch(() => {
        if (!cancelled) {
          setImage(null);
          setImageUrl(null);
          setBuildState("failed");
        }
      });
    return () => {
      cancelled = true;
      if (objectUrl !== null) URL.revokeObjectURL(objectUrl);
    };
  }, [open, build, metaWindow, model.deckName, deckName]);

  const download = () => {
    if (imageUrl === null) return;
    const link = document.createElement("a");
    link.download = `${deckSlug(deckName)}-overview.png`;
    link.href = imageUrl;
    link.click();
  };

  const shareText = (): string =>
    buildShareText(model.deckName, window.location.origin, deckHref(deckSlug(deckName), metaWindow));

  const overviewFile = async (): Promise<File | null> => {
    if (imageUrl === null) return null;
    const response = await fetch(imageUrl);
    const blob = await response.blob();
    return new File([blob], `${deckSlug(deckName)}-overview.png`, { type: "image/png" });
  };

  const postWithFile = async (url: string): Promise<void> => {
    if (imageUrl === null || buildState !== "ready") return;
    setShareError(false);
    try {
      const file = await overviewFile();
      if (file !== null && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: deckName, text: shareText() });
        return;
      }
      download();
      window.open(url, "_blank", "noopener");
    } catch (error) {
      const name =
        typeof error === "object" && error !== null && "name" in error && typeof error.name === "string"
          ? error.name
          : "";
      if (name !== "AbortError") setShareError(true);
    }
  };

  const postToTwitter = (): void => {
    void postWithFile(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText())}`
    );
  };

  const postToBluesky = (): void => {
    void postWithFile(
      `https://bsky.app/intent/compose?text=${encodeURIComponent(reviewText || shareText())}`
    );
  };

  const loadBluesky = async (): Promise<typeof import("../app/bluesky-client")> =>
    import("../app/bluesky-client");

  const connectBluesky = async (): Promise<void> => {
    if (blueskyHandle.trim() === "") return;
    try {
      await (await loadBluesky()).signInToBluesky(blueskyHandle);
    } catch {
      setPostError(true);
    }
  };

  const disconnectCurrentBluesky = async (): Promise<void> => {
    if (blueskyDid === null) return;
    try {
      await (await loadBluesky()).disconnectBluesky(blueskyDid);
    } catch {
      // Local state clears either way so the visitor can reconnect cleanly.
    }
    setBlueskyDid(null);
    setPostedUri(null);
  };

  const publishHash = (): string => {
    const source = `${blueskyDid ?? ""}\n${reviewText}\n${model.deckName}`;
    let hash = 5381;
    for (let i = 0; i < source.length; i += 1) {
      hash = ((hash << 5) + hash + source.charCodeAt(i)) >>> 0;
    }
    return hash.toString(36);
  };

  const publishToBluesky = async (): Promise<void> => {
    if (posting || buildState !== "ready" || blueskyDid === null) return;
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const nextHash = publishHash();
    if (publishedHash === nextHash && !window.confirm(t("deckPage.alreadyPosted"))) return;
    setPosting(true);
    setPostError(false);
    try {
      const blob = await canvasToCappedPngBlob(canvas, BLUESKY_IMAGE_MAX_BYTES);
      if (blob === null) throw new Error("export failed");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const text = reviewText.trim() === "" ? shareText() : reviewText;
      const result = await (await loadBluesky()).postToBlueskyAccount({
        did: blueskyDid,
        text,
        imageBytes: bytes,
        altText: buildShareAltText(model, labels()),
        aspectRatio: { width: canvas.width, height: canvas.height },
      });
      setPublishedHash(nextHash);
      setPostedUri(result.uri);
    } catch {
      setPostError(true);
    } finally {
      setPosting(false);
    }
  };

  useEffect(trackPresses, []);

  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const overlay = overlayRef.current;
    const dialog = dialogRef.current;
    if (!overlay || !dialog) return;
    const active = isHtmlElement(document.activeElement) ? document.activeElement : null;
    if (active !== null && active !== document.body) triggerRef.current = active;
    focusFirst(dialog);
    const releaseOutside = makeOutsideInert(overlay);
    const releasePopup = acquirePopup();
    const releaseTrap = trapFocus(dialog, () => closeRef.current());
    return () => {
      releaseTrap();
      releaseOutside();
      releasePopup();
      const trigger = triggerRef.current;
      if (trigger?.isConnected) trigger.focus();
    };
  }, [open]);

  return (
    <>
      <ShareButton type="button" onClick={() => setOpen(true)}>
        {t("deckPage.shareOverviewAction")}
      </ShareButton>
      <canvas ref={canvasRef} width={0} height={0} style={{ display: "none" }} aria-hidden="true" />
      {deckCode !== null && (
        <HiddenQr ref={qrRef} aria-hidden="true">
          <QRCodeCanvas
            value={deckCode}
            size={440}
            level="H"
            marginSize={0}
            bgColor={themeTokens.dark["qr-background"]}
            fgColor={themeTokens.dark["qr-foreground"]}
            imageSettings={{ src: logo, width: 88, height: 88, excavate: true }}
          />
        </HiddenQr>
      )}
      {open && (
        <Overlay ref={overlayRef} role="dialog" aria-modal="true" aria-label={t("deckPage.shareOverviewTitle")}>
          <Dialog ref={dialogRef} tabIndex={-1}>
            <DialogHead>
              <DialogTitle>{t("deckPage.shareOverviewTitle")}</DialogTitle>
              <DialogButton type="button" onClick={closeDialog}>
                {t("deckPage.shareOverviewClose")}
              </DialogButton>
            </DialogHead>
            {buildState === "loading" && <p role="status">{t("common.loading")}</p>}
            {buildState === "failed" && <p role="alert">{t("common.loadError", { message: t("deckPage.shareOverviewTitle") })}</p>}
            {shareError && <p role="alert">{t("deckPage.shareOverviewFailed")}</p>}
            {postError && <p role="alert">{t("deckPage.postFailed")}</p>}
            {postedUri !== null && (
              <p role="status">
                {t("deckPage.posted")}: <a href={postedUri}>{postedUri}</a>
              </p>
            )}
            {image === null ? null : (
              <Preview
                src={image}
                alt={t("deckPage.shareOverviewTitle")}
                role="button"
                tabIndex={0}
                aria-label={t("deckPage.shareOverviewDownload")}
                onClick={download}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    download();
                  }
                }}
              />
            )}
            <div>
              <ReviewLabel htmlFor="share-review-text">{t("deckPage.reviewText")}</ReviewLabel>
              <ReviewText
                id="share-review-text"
                value={reviewText}
                onChange={(event) => setReviewText(event.target.value)}
                disabled={posting}
              />
            </div>
            {blueskyDid === null ? (
              <ConnectRow>
                <HandleInput
                  aria-label={t("deckPage.connectBluesky")}
                  placeholder="you.bsky.social"
                  value={blueskyHandle}
                  onChange={(event) => setBlueskyHandle(event.target.value)}
                  disabled={posting}
                />
                <DialogButton
                  type="button"
                  disabled={buildState !== "ready" || posting || blueskyHandle.trim() === ""}
                  onClick={() => void connectBluesky()}
                >
                  {t("deckPage.connectBluesky")}
                </DialogButton>
                <span aria-hidden="true">{t("deckPage.notConnected")}</span>
              </ConnectRow>
            ) : (
              <ConnectRow>
                <span>{t("deckPage.connectedBluesky")}</span>
                <DialogButton type="button" disabled={posting} onClick={() => void disconnectCurrentBluesky()}>
                  {t("deckPage.disconnectBluesky")}
                </DialogButton>
                <DialogButton
                  type="button"
                  $primary
                  disabled={buildState !== "ready" || posting}
                  onClick={() => void publishToBluesky()}
                >
                  {posting ? t("deckPage.posting") : t("deckPage.publish")}
                </DialogButton>
              </ConnectRow>
            )}
            <DialogActions>
              <DialogButton type="button" $primary disabled={buildState !== "ready"} onClick={download}>
                {t("deckPage.shareOverviewDownload")}
              </DialogButton>
              <IconButton
                type="button"
                disabled={buildState !== "ready"}
                onClick={postToTwitter}
                aria-label={t("deckPage.shareOnTwitter")}
                title={t("deckPage.shareOnTwitter")}
              >
                <BrandIcon viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                  <path d={TWITTER_PATH} />
                </BrandIcon>
              </IconButton>
              <IconButton
                type="button"
                disabled={buildState !== "ready"}
                onClick={postToBluesky}
                aria-label={t("deckPage.shareOnBluesky")}
                title={t("deckPage.shareOnBluesky")}
              >
                <BrandIcon data-brand="bluesky" viewBox="0 0 568 501" aria-hidden="true" focusable="false">
                  <path d={BLUESKY_PATH} />
                </BrandIcon>
              </IconButton>
            </DialogActions>
          </Dialog>
        </Overlay>
      )}
    </>
  );
};

export type { ShareOverviewCard };

export default ShareDeckOverview;
