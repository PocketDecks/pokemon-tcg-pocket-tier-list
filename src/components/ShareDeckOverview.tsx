import { useCallback, useEffect, useRef, useState } from "react";
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { QRCodeCanvas } from "qrcode.react";
import { deckSlug } from "../app/deck-slug";
import {
  shareOverviewLines,
  type ShareOverviewModel,
} from "../app/share-overview";
import { shareCardTokens, themeTokens } from "../styles/theme-tokens";
import logo from "../assets/logo.webp";

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1350;
const PAD = 76;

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
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current === "" ? word : `${current} ${word}`;
    if (ctx.measureText(next).width > maxWidth && current !== "") {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    } else {
      current = next;
    }
  }
  if (current !== "" && lines.length < maxLines) lines.push(current);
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

const drawCard = (
  canvas: HTMLCanvasElement,
  model: ShareOverviewModel,
  labels: Parameters<typeof shareOverviewLines>[1],
  sectionLabels: { alternatives: string; strong: string; weak: string },
  qr: HTMLCanvasElement | null,
  site: string,
  scanLabel: string
): void => {
  const scale = 2;
  canvas.width = CARD_WIDTH * scale;
  canvas.height = CARD_HEIGHT * scale;
  const ctx = canvas.getContext("2d");
  if (ctx === null) return;
  ctx.scale(scale, scale);

  const ink = shareCardTokens.ink;
  const faint = shareCardTokens.faint;
  const line = shareCardTokens.line;
  const fontStack = '"Inter", "Segoe UI", system-ui, sans-serif';

  ctx.fillStyle = shareCardTokens.background;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  if (model.tierColour !== null) {
    ctx.fillStyle = model.tierColour;
    ctx.fillRect(0, 0, CARD_WIDTH, 8);
  }

  let y = PAD + 26;

  ctx.font = `600 19px ${fontStack}`;
  ctx.fillStyle = faint;
  ctx.letterSpacing = "3px";
  ctx.fillText("POCKETDECKS.TOP", PAD, y);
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

  y += 96;
  ctx.font = `700 64px ${fontStack}`;
  ctx.fillStyle = ink;
  const nameLines = wrapText(ctx, model.deckName, CARD_WIDTH - PAD * 2, 2);
  for (const lineText of nameLines) {
    ctx.fillText(lineText, PAD, y);
    y += 74;
  }

  const lines = shareOverviewLines(model, labels);
  const rule = (at: number) => {
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD, at);
    ctx.lineTo(CARD_WIDTH - PAD, at);
    ctx.stroke();
  };

  const statsY = y + 96;
  rule(statsY - 40);
  const columnWidth = (CARD_WIDTH - PAD * 2) / Math.max(lines.stats.length, 1);
  lines.stats.forEach((stat, index) => {
    const x = PAD + columnWidth * index;
    ctx.font = `600 16px ${fontStack}`;
    ctx.fillStyle = faint;
    ctx.fillText(stat.label.toUpperCase(), x, statsY);
    ctx.font = `700 46px ${fontStack}`;
    ctx.fillStyle = ink;
    ctx.fillText(stat.value, x, statsY + 54);
  });

  const rubric = (label: string, left: number, at: number) => {
    ctx.font = `600 16px ${fontStack}`;
    ctx.fillStyle = faint;
    ctx.letterSpacing = "2px";
    ctx.fillText(label.toUpperCase(), left, at);
    ctx.letterSpacing = "0px";
  };

  const bodyLine = (text: string, left: number, at: number, colour = ink) => {
    ctx.font = `500 25px ${fontStack}`;
    ctx.fillStyle = colour;
    ctx.fillText(truncate(ctx, text, CARD_WIDTH - PAD * 2 - 60), left, at);
  };

  let blockY = statsY + 128;
  if (lines.alternatives.length > 0) {
    rubric(sectionLabels.alternatives, PAD, blockY);
    blockY += 42;
    for (const lineText of lines.alternatives) {
      bodyLine(lineText, PAD, blockY);
      blockY += 42;
    }
  }

  if (lines.strong.length > 0 || lines.weak.length > 0) {
    const matchupY = blockY + 46;
    const columnX = PAD + (CARD_WIDTH - PAD * 2) / 2;
    rubric(sectionLabels.strong, PAD, matchupY);
    rubric(sectionLabels.weak, columnX, matchupY);
    const rows = Math.max(lines.strong.length, lines.weak.length);
    for (let index = 0; index < rows; index += 1) {
      const rowY = matchupY + 44 + index * 42;
      if (lines.strong[index] !== undefined) {
        bodyLine(lines.strong[index], PAD, rowY);
      }
      if (lines.weak[index] !== undefined) {
        bodyLine(lines.weak[index], columnX, rowY);
      }
    }
  }

  if (qr !== null) {
    const plate = 232;
    const qrX = CARD_WIDTH - PAD - plate;
    const qrY = CARD_HEIGHT - PAD - plate - 40;
    ctx.fillStyle = shareCardTokens.plate;
    roundRect(ctx, qrX, qrY, plate, plate, 12);
    ctx.fill();
    ctx.drawImage(qr, qrX + 16, qrY + 16, plate - 32, plate - 32);

    ctx.font = `600 19px ${fontStack}`;
    ctx.fillStyle = faint;
    ctx.fillText(scanLabel, qrX, qrY + plate + 34);
  }

  ctx.font = `500 18px ${fontStack}`;
  ctx.fillStyle = faint;
  ctx.fillText(site, PAD, CARD_HEIGHT - PAD);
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrRef = useRef<HTMLDivElement>(null);

  const site = "pocketdecks.top";

  const build = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return null;
    const qr = qrRef.current?.querySelector("canvas") ?? null;
    drawCard(
      canvas,
      model,
      {
        winRate: t("compare.winRate"),
        metaShare: t("deckPage.metaShare"),
        games: t("deckPage.shareOverviewGames"),
        alternatives: t("deckPage.alternatives"),
        strong: t("deckPage.strongAgainst"),
        weak: t("deckPage.weakAgainst"),
      },
      {
        alternatives: t("deckPage.alternatives"),
        strong: t("deckPage.strongAgainst"),
        weak: t("deckPage.weakAgainst"),
      },
      qr,
      site,
      t("deckPage.shareQrHeading")
    );
    return canvas;
  }, [model, t]);

  useEffect(() => {
    if (!open) return;
    const canvas = build();
    setImage(canvas === null ? null : canvas.toDataURL("image/png"));
  }, [open, build]);

  const download = () => {
    if (image === null) return;
    const link = document.createElement("a");
    link.download = `${deckSlug(deckName)}-overview.png`;
    link.href = image;
    link.click();
  };

  const share = async () => {
    if (image === null) return;
    const response = await fetch(image);
    const blob = await response.blob();
    const file = new File([blob], `${deckSlug(deckName)}-overview.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: deckName });
      return;
    }
    download();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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
        <Overlay role="dialog" aria-modal="true" aria-label={t("deckPage.shareOverviewTitle")}>
          <Dialog>
            <DialogHead>
              <DialogTitle>{t("deckPage.shareOverviewTitle")}</DialogTitle>
              <DialogButton type="button" onClick={() => setOpen(false)}>
                {t("deckPage.shareOverviewClose")}
              </DialogButton>
            </DialogHead>
            {image === null ? null : <Preview src={image} alt={t("deckPage.shareOverviewTitle")} />}
            <DialogActions>
              <DialogButton type="button" $primary onClick={() => { void share(); }}>
                {t("deckPage.shareOverviewShare")}
              </DialogButton>
              <DialogButton type="button" onClick={download}>
                {t("deckPage.shareOverviewDownload")}
              </DialogButton>
            </DialogActions>
          </Dialog>
        </Overlay>
      )}
    </>
  );
};

export default ShareDeckOverview;
