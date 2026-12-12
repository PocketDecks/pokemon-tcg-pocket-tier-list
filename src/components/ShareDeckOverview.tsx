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
import { shareOverviewLines } from "../app/share-overview";
import type { ShareOverviewCard } from "../app/share-overview";
import type { ShareOverviewModel } from "../app/share-overview";
import { shareCardTokens, themeTokens } from "../styles/theme-tokens";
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
  gap: 1.6rem;
  width: min(46rem, 100%);
  max-height: 100%;
  overflow: auto;
  padding: 2rem;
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
  border-radius: 0.8rem;
`;

const DialogActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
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
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setImage(null);
    setImageUrl(null);
    setBuildState("loading");
    setShareError(false);
    build()
      .then(async (canvas) => {
        if (cancelled || canvas === null) return;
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
  }, [open, build]);

  const download = () => {
    if (imageUrl === null) return;
    const link = document.createElement("a");
    link.download = `${deckSlug(deckName)}-overview.png`;
    link.href = imageUrl;
    link.click();
  };

  const { window: metaWindow } = useMetaWindow();
  const shareText = (): string => {
    const page = `${window.location.origin}${deckHref(deckSlug(deckName), metaWindow)}/`;
    return `${model.deckName}\n${page}`;
  };

  const downloadThen = (url: string) => {
    download();
    window.open(url, "_blank", "noopener");
  };

  const postToTwitter = () => {
    if (imageUrl === null || buildState !== "ready") return;
    downloadThen(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText())}`);
  };

  const postToBluesky = () => {
    if (imageUrl === null || buildState !== "ready") return;
    downloadThen(`https://bsky.app/intent/compose?text=${encodeURIComponent(shareText())}`);
  };

  const share = async () => {
    if (imageUrl === null || buildState !== "ready") return;
    setShareError(false);
    try {
      const response = await fetch(imageUrl);
      const blob = await response.blob();
      const file = new File([blob], `${deckSlug(deckName)}-overview.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: deckName });
        return;
      }
      download();
    } catch (error) {
      const name =
        typeof error === "object" && error !== null && "name" in error && typeof error.name === "string"
          ? error.name
          : "";
      if (name === "AbortError") return;
      // The native sheet refused the file. A download still gives the user
      // the image, so fall back instead of dead-ending the press.
      try {
        download();
      } catch {
        setShareError(true);
      }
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
        {t("deckPage.shareOverview")}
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
            {image === null ? null : <Preview src={image} alt={t("deckPage.shareOverviewTitle")} />}
            <DialogActions>
              <DialogButton type="button" $primary disabled={buildState !== "ready"} onClick={() => { void share(); }}>
                {t("deckPage.shareOverviewShare")}
              </DialogButton>
              <DialogButton type="button" disabled={buildState !== "ready"} onClick={postToTwitter}>
                {t("deckPage.shareOnTwitter")}
              </DialogButton>
              <DialogButton type="button" disabled={buildState !== "ready"} onClick={postToBluesky}>
                {t("deckPage.shareOnBluesky")}
              </DialogButton>
              <DialogButton type="button" disabled={buildState !== "ready"} onClick={download}>
                {t("deckPage.shareOverviewDownload")}
              </DialogButton>
            </DialogActions>
          </Dialog>
        </Overlay>
      )}
    </>
  );
};

export type { ShareOverviewCard };

export default ShareDeckOverview;
