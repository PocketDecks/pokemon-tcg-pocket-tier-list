import { useCallback, useEffect, useRef, useState } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { QRCodeCanvas } from "qrcode.react";
import { isHtmlElement } from "./dom-guards";
import { focusFirst, trackPresses, trapFocus } from "./popup-focus";
import { makeOutsideInert } from "./popup-inert";
import { acquirePopup } from "./popup-state";
import { deckSlug } from "../app/deck-slug";
import { cardIdFromImage, cardThumbUrl } from "../app/deck-thumb";
import {
  shareOverviewLines,
  type ShareOverviewCard,
  type ShareOverviewModel,
} from "../app/share-overview";
import { shareCardTokens, themeTokens } from "../styles/theme-tokens";
import logo from "../assets/logo.webp";

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1755;
const PAD = 76;
const CONTENT_WIDTH = CARD_WIDTH - PAD * 2;
const CARD_GRID_COLUMNS = 7;
const CARD_TILE_WIDTH = (CONTENT_WIDTH - CARD_GRID_COLUMNS * 10) / CARD_GRID_COLUMNS;
const CARD_TILE_HEIGHT = (CARD_TILE_WIDTH * 512) / 366;
const CARD_GRID_STEP = 12 + 24;
const CARD_THUMB_WIDTH = 240;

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

const roundRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void => {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
};

const wrapText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] => {
  const words = text.split(" ");
  const truncateWords = (remaining: string[]): string => {
    let cut = remaining.join(" ");
    while (cut.length > 4 && ctx.measureText(`${cut}…`).width > maxWidth) {
      cut = cut.slice(0, -1);
    }
    return `${cut.trimEnd()}…`;
  };
  const lines: string[] = [];
  let start = 0;
  for (let lineIndex = 0; lineIndex < maxLines && start < words.length; lineIndex += 1) {
    const lastLine = lineIndex === maxLines - 1;
    let end = start;
    let current = "";
    while (end < words.length) {
      const next = current === "" ? words[end] : `${current} ${words[end]}`;
      if (ctx.measureText(next).width > maxWidth && current !== "") break;
      current = next;
      end += 1;
    }
    if (current === "") {
      const word = words[start] ?? "";
      lines.push(word.length > 4 && ctx.measureText(`${word}…`).width <= maxWidth ? `${word}…` : word);
      start += 1;
      continue;
    }
    if (lastLine && end < words.length) {
      lines.push(truncateWords(words.slice(start)));
      return lines;
    }
    lines.push(current);
    start = end;
  }
  return lines;
};

const truncate = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string => {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 4 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}…`;
};

const loadCardImage = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });

const loadCardRowImage = async (card: ShareOverviewCard): Promise<HTMLImageElement | null> => {
  const cardId = cardIdFromImage(card.image);
  const thumb = await loadCardImage(cardId === null ? card.image : cardThumbUrl(cardId, CARD_THUMB_WIDTH));
  if (thumb !== null) return thumb;
  if (cardId !== null && card.image !== cardThumbUrl(cardId, CARD_THUMB_WIDTH)) {
    return loadCardImage(card.image);
  }
  return null;
};

const drawCardTile = (
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | null,
  left: number,
  top: number,
  count: number
): void => {
  ctx.save();
  roundRect(ctx, left, top, CARD_TILE_WIDTH, CARD_TILE_HEIGHT, 10);
  ctx.clip();
  if (image === null) {
    ctx.fillStyle = shareCardTokens.plate;
    ctx.fillRect(left, top, CARD_TILE_WIDTH, CARD_TILE_HEIGHT);
  } else {
    ctx.drawImage(image, left, top, CARD_TILE_WIDTH, CARD_TILE_HEIGHT);
  }
  ctx.restore();

  ctx.strokeStyle = shareCardTokens.line;
  ctx.lineWidth = 2;
  roundRect(ctx, left + 1, top + 1, CARD_TILE_WIDTH - 2, CARD_TILE_HEIGHT - 2, 10);
  ctx.stroke();

  const badge = `×${count}`;
  ctx.font = `700 21px "Inter", "Segoe UI", system-ui, sans-serif`;
  const width = ctx.measureText(badge).width + 16;
  ctx.fillStyle = shareCardTokens.background;
  roundRect(ctx, left + CARD_TILE_WIDTH - width - 6, top + 6, width, 28, 7);
  ctx.fill();
  ctx.fillStyle = shareCardTokens.ink;
  ctx.fillText(badge, left + CARD_TILE_WIDTH - width + 2, top + 27);
};

interface DrawCardArgs {
  canvas: HTMLCanvasElement;
  model: ShareOverviewModel;
  labels: Parameters<typeof shareOverviewLines>[1];
  sectionLabels: { cards: string; alternatives: string; strong: string; weak: string };
  qr: HTMLCanvasElement | null;
  site: string;
  scanLabel: string;
  cardImages: Map<string, HTMLImageElement | null>;
}

const drawCard = ({
  canvas,
  model,
  labels,
  sectionLabels,
  qr,
  site,
  scanLabel,
  cardImages,
}: DrawCardArgs): void => {
  const scale = 2;
  canvas.width = CARD_WIDTH * scale;
  canvas.height = CARD_HEIGHT * scale;
  const ctx = canvas.getContext("2d");
  if (ctx === null) return;
  ctx.scale(scale, scale);

  const ink = shareCardTokens.ink;
  const muted = shareCardTokens.muted;
  const faint = shareCardTokens.faint;
  const line = shareCardTokens.line;
  const fontStack = '"Inter", "Segoe UI", system-ui, sans-serif';

  ctx.fillStyle = shareCardTokens.background;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  if (model.tierColour !== null) {
    ctx.fillStyle = model.tierColour;
    ctx.fillRect(0, 0, CARD_WIDTH, 10);
  }

  let y = PAD + 30;

  ctx.font = `600 19px ${fontStack}`;
  ctx.fillStyle = faint;
  ctx.letterSpacing = "3px";
  ctx.fillText(site.toUpperCase(), PAD, y);
  ctx.letterSpacing = "0px";

  if (model.tierLabel !== null) {
    ctx.font = `700 22px ${fontStack}`;
    const text = model.tierLabel;
    const width = ctx.measureText(text).width + 34;
    ctx.fillStyle = model.tierColour ?? line;
    roundRect(ctx, CARD_WIDTH - PAD - width, y - 22, width, 40, 8);
    ctx.fill();
    ctx.fillStyle = shareCardTokens.background;
    ctx.fillText(text, CARD_WIDTH - PAD - width + 17, y + 6);
  }

  y += 92;
  ctx.font = `700 62px ${fontStack}`;
  ctx.fillStyle = ink;
  const nameLines = wrapText(ctx, model.deckName, CONTENT_WIDTH, 2);
  const nameTop = y;
  for (const lineText of nameLines) {
    ctx.fillText(lineText, PAD, y);
    y += 72;
  }

  const lines = shareOverviewLines(model, labels);
  if (nameLines.length === 2 || lines.stats.length === 0) {
    y -= 12;
  } else if (nameTop !== y - 72) {
    y += 14;
  }

  const rule = (at: number) => {
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD, at);
    ctx.lineTo(CARD_WIDTH - PAD, at);
    ctx.stroke();
  };

  const rubric = (label: string, left: number, at: number) => {
    ctx.font = `600 16px ${fontStack}`;
    ctx.fillStyle = faint;
    ctx.letterSpacing = "2px";
    ctx.fillText(label.toUpperCase(), left, at);
    ctx.letterSpacing = "0px";
  };

  if (lines.stats.length > 0) {
    rule(y);
    y += 38;
    const columnWidth = CONTENT_WIDTH / lines.stats.length;
    lines.stats.forEach((stat, index) => {
      const x = PAD + columnWidth * index;
      ctx.font = `600 16px ${fontStack}`;
      ctx.fillStyle = faint;
      ctx.fillText(stat.label.toUpperCase(), x, y);
      ctx.font = `700 44px ${fontStack}`;
      ctx.fillStyle = ink;
      ctx.fillText(stat.value, x, y + 50);
    });
    y += 86;
  }

  if (lines.cards.length > 0) {
    y += 18;
    rubric(sectionLabels.cards, PAD, y);
    y += 32;
    const gridTop = y;
    lines.cards.forEach((card, index) => {
      const image = cardImages.get(card.image) ?? null;
      const column = index % CARD_GRID_COLUMNS;
      const row = Math.floor(index / CARD_GRID_COLUMNS);
      const left = PAD + column * (CARD_TILE_WIDTH + 10);
      const top = gridTop + row * (CARD_TILE_HEIGHT + CARD_GRID_STEP - 24);
      drawCardTile(ctx, image, left, top, card.count);
    });
    const rows = Math.ceil(lines.cards.length / CARD_GRID_COLUMNS);
    const lastRowTop = gridTop + (rows - 1) * (CARD_TILE_HEIGHT + CARD_GRID_STEP - 24);
    y = lastRowTop + CARD_TILE_HEIGHT + 20;
  }

  const bodyLine = (text: string, left: number, at: number, maxWidth: number) => {
    ctx.font = `500 25px ${fontStack}`;
    ctx.fillStyle = ink;
    ctx.fillText(truncate(ctx, text, maxWidth), left, at);
  };

  rule(y + 30);
  y += 52;

  const showAlternatives = lines.alternatives.length > 0;
  const showMatchups = lines.strong.length > 0 || lines.weak.length > 0;
  const blockRowHeight = 38;

  const matchupRow = (text: string, left: number, at: number, maxWidth: number) => {
    const split = text.indexOf("  ");
    const pctText = split > 0 ? text.slice(0, split) : "";
    const nameText = split > 0 ? text.slice(split + 2) : text;
    ctx.font = `700 25px ${fontStack}`;
    ctx.fillStyle = ink;
    ctx.fillText(pctText, left, at);
    const pctWidth = ctx.measureText(pctText).width;
    const nameWidth = maxWidth - pctWidth - 12;
    if (nameText !== "" && nameWidth > 0) {
      ctx.font = `500 25px ${fontStack}`;
      ctx.fillStyle = ink;
      ctx.fillText(truncate(ctx, nameText, nameWidth), left + pctWidth + 12, at);
    }
  };

  const matchupRowsCount = Math.max(lines.strong.length, lines.weak.length);
  const blockHeightTotal =
    (showAlternatives ? 42 + lines.alternatives.length * blockRowHeight : 0) +
    (showMatchups && showAlternatives ? 26 : 0) +
    (showMatchups ? 42 + matchupRowsCount * blockRowHeight : 0);
  const blockTopY = y;
  const qrPlate = 162;

  if (showAlternatives) {
    rubric(sectionLabels.alternatives, PAD, blockTopY);
    lines.alternatives.forEach((text, index) => {
      bodyLine(text, PAD, blockTopY + 42 + index * blockRowHeight, CONTENT_WIDTH);
    });
  }

  let matchupTopY = blockTopY;
  if (showMatchups) {
    if (showAlternatives) {
      matchupTopY = blockTopY + 42 + lines.alternatives.length * blockRowHeight + 26;
    }
    const matchupLeft = PAD;
    const matchupRight = CARD_WIDTH - PAD;
    const weakLeft = matchupLeft + (matchupRight - matchupLeft) / 2;
    rubric(sectionLabels.strong, matchupLeft, matchupTopY);
    lines.strong.forEach((text, index) => {
      matchupRow(text, matchupLeft, matchupTopY + 42 + index * blockRowHeight, (matchupRight - matchupLeft) / 2 - 16);
    });
    rubric(sectionLabels.weak, weakLeft, matchupTopY);
    lines.weak.forEach((text, index) => {
      matchupRow(text, weakLeft, matchupTopY + 42 + index * blockRowHeight, (matchupRight - matchupLeft) / 2 - 16);
    });
  }


  if (qr !== null) {
    const qrX = CARD_WIDTH - PAD - qrPlate;
    const qrY = blockTopY + blockHeightTotal + 44;
    rule(qrY - 34);
    ctx.fillStyle = shareCardTokens.plate;
    roundRect(ctx, qrX, qrY, qrPlate, qrPlate, 12);
    ctx.fill();
    ctx.drawImage(qr, qrX + 12, qrY + 12, qrPlate - 24, qrPlate - 24);

    ctx.font = `600 18px ${fontStack}`;
    ctx.fillStyle = muted;
    ctx.fillText(scanLabel, qrX, qrY + qrPlate + 28);
  }

  ctx.font = `500 18px ${fontStack}`;
  ctx.fillStyle = muted;
  const footerY = qr !== null ? Math.max(CARD_HEIGHT - PAD - 8, blockTopY + blockHeightTotal + 44 + qrPlate + 28 + 36) : CARD_HEIGHT - PAD - 8;
  ctx.fillText(site, PAD, footerY);
};

interface Props {
  model: ShareOverviewModel;
  deckName: string;
  deckCode: string | null;
}

const ShareDeckOverview = ({ model, deckName, deckCode }: Props) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [buildState, setBuildState] = useState<"loading" | "ready" | "failed">("loading");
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
    });
    return canvas;
  }, [model, t]);

  useEffect(() => {
    if (!open) {
      setImage(null);
      setBuildState("loading");
      return;
    }
    let cancelled = false;
    setImage(null);
    setBuildState("loading");
    build()
      .then((canvas) => {
        if (cancelled || canvas === null) return;
        setImage(canvas.toDataURL("image/png"));
        setBuildState("ready");
      })
      .catch(() => {
        if (!cancelled) {
          setImage(null);
          setBuildState("failed");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, build]);

  const download = () => {
    if (image === null) return;
    const link = document.createElement("a");
    link.download = `${deckSlug(deckName)}-overview.png`;
    link.href = image;
    link.click();
  };

  const share = async () => {
    if (image === null || buildState !== "ready") return;
    try {
      const response = await fetch(image);
      const blob = await response.blob();
      const file = new File([blob], `${deckSlug(deckName)}-overview.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: deckName });
        return;
      }
      download();
    } catch {
      // A cancelled or rejected native share sheet leaves the dialog open.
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
      // Focus was moved into the dialog on open, so restore the control that
      // opened it when it is still on the page.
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
            {buildState === "loading" && (
              <DialogButton type="button" disabled>
                {t("common.loading")}
              </DialogButton>
            )}
            {buildState === "failed" && (
              <DialogButton type="button" disabled>
                {t("common.loadError", { message: t("deckPage.shareOverviewTitle") })}
              </DialogButton>
            )}
            {image === null ? null : <Preview src={image} alt={t("deckPage.shareOverviewTitle")} />}
            <DialogActions>
              <DialogButton type="button" $primary disabled={buildState !== "ready"} onClick={() => { void share(); }}>
                {t("deckPage.shareOverviewShare")}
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
