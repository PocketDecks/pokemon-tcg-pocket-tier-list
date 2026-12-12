import { cardIdFromImage, cardThumbUrl } from "../app/deck-thumb";
import {
  shareOverviewLines,
  type ShareOverviewCard,
  type ShareOverviewModel,
} from "../app/share-overview";
import { shareCardTokens, themeTokens } from "../styles/theme-tokens";

const TIER_HEX: Record<string, string> = {
  "var(--s)": themeTokens.dark.s,
  "var(--a)": themeTokens.dark.a,
  "var(--b)": themeTokens.dark.b,
  "var(--c)": themeTokens.dark.c,
  "var(--d)": themeTokens.dark.d,
  "var(--f)": themeTokens.dark.f,
};

export const tierHex = (colour: string | null): string | null => {
  if (colour === null) return null;
  if (colour.startsWith("#")) return colour;
  return TIER_HEX[colour] ?? colour;
};

const CARD_WIDTH = 1080;
const PAD = 76;
const CONTENT_WIDTH = CARD_WIDTH - PAD * 2;
const CARD_GRID_COLUMNS = 7;
const CARD_TILE_WIDTH = (CONTENT_WIDTH - CARD_GRID_COLUMNS * 10) / CARD_GRID_COLUMNS;
const CARD_TILE_HEIGHT = (CARD_TILE_WIDTH * 512) / 366;
const CARD_GRID_STEP = 12 + 24;
const CARD_THUMB_WIDTH = 240;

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

export const wrapText = (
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
  const takeToken = (word: string, available: number): { text: string; taken: string; rest: string } => {
    if (ctx.measureText(word).width <= available) return { text: word, taken: word, rest: "" };
    let cut = word;
    while (cut.length > 1 && ctx.measureText(cut).width > available) cut = cut.slice(0, -1);
    return { text: cut, taken: cut, rest: word.slice(cut.length) };
  };
  const lines: string[] = [];
  const start = 0;
  for (let lineIndex = 0; lineIndex < maxLines; lineIndex += 1) {
    const remaining = words.slice(start).join(" ");
    if (remaining === "") break;
    const lastLine = lineIndex === maxLines - 1;
    if (ctx.measureText(remaining).width <= maxWidth) {
      lines.push(remaining);
      break;
    }
    if (lastLine) {
      lines.push(truncateWords(words.slice(start)));
      return lines;
    }
    const first = takeToken(remaining, maxWidth);
    lines.push(first.text);
    if (first.rest === "") break;
    words.splice(start, words.length - start, first.rest);
  }
  return lines;
};

export const truncate = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string => {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 4 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}…`;
};

export const loadCardImage = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });

export const loadCardRowImage = async (card: ShareOverviewCard): Promise<HTMLImageElement | null> => {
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
  logoImage: HTMLImageElement | null;
}

const fitTitleSize = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  floorSize: number,
  fontStack: string
): number => {
  let size = startSize;
  while (size > floorSize) {
    ctx.font = `700 ${size}px ${fontStack}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  return floorSize;
};

export const drawCard = ({
  canvas,
  model,
  labels,
  sectionLabels,
  qr,
  site,
  scanLabel,
  cardImages,
  logoImage,
}: DrawCardArgs): void => {
  const scale = 2;
  const previewLines = shareOverviewLines(model, labels);
  const previewRows = previewLines.cards.length > 0 ? Math.ceil(previewLines.cards.length / CARD_GRID_COLUMNS) : 0;
  const previewBlockHeight =
    (previewLines.alternatives.length > 0 ? 42 + previewLines.alternatives.length * 38 : 0) +
    (previewLines.strong.length > 0 || previewLines.weak.length > 0
      ? (previewLines.alternatives.length > 0 ? 26 : 0) +
        42 +
        Math.max(previewLines.strong.length, previewLines.weak.length) * 38
      : 0);
  const previewQrSpace = qr !== null ? 44 + 248 + 26 + 18 : 0;
  const previewGridHeight =
    previewRows > 0 ? 18 + 32 + (previewRows - 1) * (CARD_TILE_HEIGHT + CARD_GRID_STEP - 24) + CARD_TILE_HEIGHT + 20 : 0;
  const probeCtx = canvas.getContext("2d");
  const probeFont = probeCtx !== null ? probeCtx.font : "";
  let titleLines = 1;
  if (probeCtx !== null) {
    const fontStackProbe = '"Inter", "Segoe UI", system-ui, sans-serif';
    const size = fitTitleSize(probeCtx, model.deckName, CONTENT_WIDTH, 62, 40, fontStackProbe);
    probeCtx.font = `700 ${size}px ${fontStackProbe}`;
    titleLines = wrapText(probeCtx, model.deckName, CONTENT_WIDTH, 2).length;
    probeCtx.font = probeFont;
  }
  const titleAllowance = titleLines >= 2 ? 144 : 92;
  const contextAllowance = previewLines.contextLine !== null ? 34 : 0;
  const contentHeight = Math.ceil(
    PAD + 30 + 92 + titleAllowance + contextAllowance + 38 + 86 + previewGridHeight + 52 + previewBlockHeight + previewQrSpace + PAD
  );
  canvas.width = CARD_WIDTH * scale;
  canvas.height = contentHeight * scale;
  const ctx = canvas.getContext("2d");
  if (ctx === null) return;
  ctx.scale(scale, scale);

  const ink = shareCardTokens.ink;
  const muted = shareCardTokens.muted;
  const faint = shareCardTokens.faint;
  const line = shareCardTokens.line;
  const fontStack = '"Inter", "Segoe UI", system-ui, sans-serif';

  ctx.fillStyle = shareCardTokens.background;
  ctx.fillRect(0, 0, CARD_WIDTH, canvas.height / scale);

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
  ctx.fillStyle = ink;
  const nameFontSize = fitTitleSize(ctx, model.deckName, CONTENT_WIDTH, 62, 40, fontStack);
  ctx.font = `700 ${nameFontSize}px ${fontStack}`;
  const nameLines = wrapText(ctx, model.deckName, CONTENT_WIDTH, 2);
  const nameTop = y;
  for (const lineText of nameLines) {
    ctx.fillText(lineText, PAD, y);
    y += (nameFontSize * 72) / 62 + 6;
  }

  const lines = shareOverviewLines(model, labels);
  if (nameLines.length === 2 || lines.stats.length === 0) {
    y -= 12;
  } else if (nameTop !== y - Math.round((nameFontSize * 72) / 62 + 6)) {
    y += 14;
  }

  if (lines.contextLine !== null) {
    ctx.font = `500 20px ${fontStack}`;
    ctx.fillStyle = muted;
    ctx.fillText(truncate(ctx, lines.contextLine, CONTENT_WIDTH), PAD, y + 8);
    y += 34;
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
    if (nameText === "" || nameWidth <= 0) return;
    ctx.fillStyle = ink;
    for (const px of [25, 21]) {
      ctx.font = `500 ${px}px ${fontStack}`;
      if (ctx.measureText(nameText).width <= nameWidth) {
        ctx.fillText(nameText, left + pctWidth + 12, at);
        return;
      }
    }
    ctx.font = `500 21px ${fontStack}`;
    ctx.fillText(truncate(ctx, nameText, nameWidth), left + pctWidth + 12, at);
  };

  const matchupRowsCount = Math.max(lines.strong.length, lines.weak.length);
  const blockHeightTotal =
    (showAlternatives ? 42 + lines.alternatives.length * blockRowHeight : 0) +
    (showMatchups && showAlternatives ? 26 : 0) +
    (showMatchups ? 42 + matchupRowsCount * blockRowHeight : 0);
  const blockTopY = y;
  const qrPlate = 248;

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
    ctx.fillStyle = shareCardTokens.plate;
    roundRect(ctx, qrX, qrY, qrPlate, qrPlate, 12);
    ctx.fill();
    ctx.drawImage(qr, qrX + 12, qrY + 12, qrPlate - 24, qrPlate - 24);

    ctx.fillStyle = muted;
    const captionWidth = CARD_WIDTH - PAD - qrX;
    const captionPx = [18, 16, 14, 12, 11].find((px) => {
      ctx.font = `600 ${px}px ${fontStack}`;
      return ctx.measureText(scanLabel).width <= captionWidth;
    }) ?? 11;
    ctx.font = `600 ${captionPx}px ${fontStack}`;
    const captionText = truncate(ctx, scanLabel, captionWidth);
    ctx.textAlign = "center";
    ctx.fillText(captionText, qrX + captionWidth / 2, qrY + qrPlate + 26);
    ctx.textAlign = "left";
  }

  ctx.font = `500 18px ${fontStack}`;
  ctx.fillStyle = muted;
  const footerRuleY = blockTopY + blockHeightTotal + 10;
  rule(footerRuleY);
  const footerY =
    qr !== null
      ? blockTopY + blockHeightTotal + 44 + qrPlate + 26 - 6
      : blockTopY + blockHeightTotal + 52;
  if (logoImage !== null) {
    const logoSize = 30;
    ctx.drawImage(logoImage, PAD, footerY - logoSize + 6, logoSize, logoSize);
    ctx.fillText(site, PAD + logoSize + 10, footerY);
  } else {
    ctx.fillText(site, PAD, footerY);
  }
};

const PALETTE_COLOURS = 256;

const quantiseToPalette = (ctx: CanvasRenderingContext2D, width: number, height: number): void => {
  const imageData = ctx.getImageData(0, 0, width, height);
  const px = imageData.data;
  const counts = new Map<number, number>();
  for (let i = 0; i < px.length; i += 4) {
    const key = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const palette = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, PALETTE_COLOURS)
    .map(([key]) => [
      (((key >> 8) & 15) * 17 + 8),
      (((key >> 4) & 15) * 17 + 8),
      ((key & 15) * 17 + 8),
    ]);
  const lookup = new Map<number, number>();
  for (let i = 0; i < px.length; i += 4) {
    const key = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
    let index = lookup.get(key);
    if (index === undefined) {
      let best = 0;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (let j = 0; j < palette.length; j += 1) {
        const dr = px[i] - palette[j][0];
        const dg = px[i + 1] - palette[j][1];
        const db = px[i + 2] - palette[j][2];
        const distance = dr * dr + dg * dg + db * db;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = j;
        }
      }
      index = best;
      lookup.set(key, index);
    }
    px[i] = palette[index][0];
    px[i + 1] = palette[index][1];
    px[i + 2] = palette[index][2];
  }
  ctx.putImageData(imageData, 0, 0);
};

export const canvasToBlob = (canvas: HTMLCanvasElement): Promise<Blob | null> =>
  new Promise((resolve) => {
    canvas.toBlob(resolve, "image/png");
  });

export const canvasToCappedPngBlob = async (
  source: HTMLCanvasElement,
  maxBytes: number
): Promise<Blob | null> => {
  const plain = await canvasToBlob(source);
  if (plain !== null && plain.size <= maxBytes) return plain;
  const copy = document.createElement("canvas");
  copy.width = source.width;
  copy.height = source.height;
  const ctx = copy.getContext("2d", { willReadFrequently: true });
  if (ctx === null) return plain;
  ctx.drawImage(source, 0, 0);
  quantiseToPalette(ctx, copy.width, copy.height);
  const quantised = await canvasToBlob(copy);
  return quantised !== null && quantised.size <= maxBytes ? quantised : plain;
};
