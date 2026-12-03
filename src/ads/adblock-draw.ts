/**
 * The adblocker notice draws one message and one CTA per page visit. The
 * probabilities are exact rationals over a 204800-wide integer range:
 * 1/4096 shiny, 1/25 for each placeholder, and the remaining probability
 * split equally between share and Ko-fi. Rejection sampling keeps every
 * boundary exact instead of relying on floating point.
 */

export const RANGE = 204800;
const SHINY = RANGE / 4096; // 50
const EACH_PLACEHOLDER = RANGE / 25; // 8192
const EACH_SHARE = 94183; // the equal remainder, (204800 - 50 - 2*8192) / 2
const PLACEHOLDER_1_END = SHINY + EACH_PLACEHOLDER;
const PLACEHOLDER_2_END = PLACEHOLDER_1_END + EACH_PLACEHOLDER;
const SHARE_END = PLACEHOLDER_2_END + EACH_SHARE;

export const DRAW_BOUNDS = {
  shiny: [0, SHINY],
  placeholder1: [SHINY, PLACEHOLDER_1_END],
  placeholder2: [PLACEHOLDER_1_END, PLACEHOLDER_2_END],
  share: [PLACEHOLDER_2_END, SHARE_END],
  kofi: [SHARE_END, RANGE],
} as const;

export const MESSAGE_COUNT = 4;

export type CtaKind = "share" | "kofi" | "placeholder1" | "placeholder2" | "shiny";

export type Random32 = () => number;

export const cryptoRandom: Random32 = () => crypto.getRandomValues(new Uint32Array(1))[0];

/** Uniform integer in [0, bound) without modulo bias. */
export const drawIn = (bound: number, random: Random32 = cryptoRandom): number => {
  const limit = Math.floor(4294967296 / bound) * bound;
  for (;;) {
    const value = random();
    if (value < limit) return value % bound;
  }
};

export const drawMessage = (random: Random32 = cryptoRandom): number => drawIn(MESSAGE_COUNT, random);

export const drawCta = (random: Random32 = cryptoRandom): CtaKind => {
  const value = drawIn(RANGE, random);
  if (value < PLACEHOLDER_1_END) {
    return value < SHINY ? "shiny" : "placeholder1";
  }
  if (value < PLACEHOLDER_2_END) return "placeholder2";
  if (value < SHARE_END) return "share";
  return "kofi";
};

export interface PageDraw {
  message: number;
  cta: CtaKind;
}

interface VisitDraw {
  route: string;
  draw: PageDraw;
}

/** The whole-visit key: one draw whatever route the visit starts on. */
const WHOLE_VISIT = "\u0000visit";

let visit: VisitDraw | undefined;

const shareVisit = (route: string, random: Random32): PageDraw => {
  if (visit?.route !== route) {
    visit = { route, draw: { message: drawMessage(random), cta: drawCta(random) } };
  }
  return visit.draw;
};

/** One draw per page visit or refresh; stable across ordinary rerenders.
 * RUN refreshes the page, which draws again naturally. Never persisted. */
export const drawForThisPageVisit = (random: Random32 = cryptoRandom): PageDraw =>
  shareVisit(WHOLE_VISIT, random);

/** One draw per route in a visiting session: the first route keeps its draw
 * while the visit stays, and a new route draws once. The cache is keyed by the
 * route rather than held in component state, so a render React discards cannot
 * consume a draw that the committed render never shows. */
export const drawForRouteVisit = (route: string, random: Random32 = cryptoRandom): PageDraw =>
  shareVisit(route, random);

export const resetPageDraw = (): void => {
  visit = undefined;
};
