import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { fireEvent } from "@testing-library/react";
import i18n from "../../../i18n";
import { hasPublishedGuide, PilotGuideProvider, publishedGuideFor } from "../../../app/pilot-guide-store";
import { publishedPilotGuides } from "../../../content/pilot-guides";
import { cardImageFromHref } from "../../../app/card-preview";
import type { PilotGuideRecord } from "../../../app/pilot-guide-contract";
import PilotGuideSection from "../PilotGuideSection";

const hoopaCards = [
  "2:b4-103", "1:a1-087", "2:c1-041", "2:a1-089", "1:b1-151", "2:pa-007",
  "2:a2-150", "1:b1-223", "1:b1-225", "1:c1-127", "2:pa-005", "1:pa-002",
  "1:b3-147", "1:c1-123",
].map((entry) => {
  const [count, id] = entry.split(":");
  return { id, count: Number(count) };
});

const approved = (locale: "en" | "ja", text: string): PilotGuideRecord => ({
  deckId: "hoopa-ex-b4-103&mega-absol-ex-b1-151",
  locale,
  approved: true,
  reviewer: "project owner",
  reviewedAt: "2026-11-30",
  window: "20d",
  dataVersion: "bed50f687105a416",
  gamePlan: [{ text, source: "gameplay v5.5.2" }],
  substitutions: [{
    sourceCards: hoopaCards, addCardId: "b1-151", addCount: 1,
    removeCardId: "b3-147", removeCount: 1, source: "official deck-building guide",
  }],
  matchupNotes: [{ text: "Observed rate for the selected window", source: "matchup-data.json" }],
});

const DECK = "hoopa-ex-b4-103&mega-absol-ex-b1-151";

const renderWith = async (records: Record<string, PilotGuideRecord>, locale: string) => {
  await i18n.changeLanguage(locale);
  return render(
    <PilotGuideProvider records={records}>
      <PilotGuideSection deckId={DECK} />
    </PilotGuideProvider>
  );
};

const key = (locale: string) => `${DECK}::${locale}`;

const hrefOf = (element: Element): string => {
  const href = element.getAttribute("href");
  if (!href) throw new Error("missing href");
  return href;
};

const eyeAfter = (anchor: Element): HTMLElement => {
  const eye = anchor.nextElementSibling?.querySelector<HTMLElement>("[data-testid='card-preview-eye']");
  if (!eye) throw new Error("missing card preview eye");
  return eye;
};

afterEach(() => cleanup());

describe("pilot guide renderer approval gate", () => {
  beforeAll(async () => {
    if (!i18n.isInitialized) await i18n.init();
    await i18n.loadNamespaces("translation");
  });
  it("renders an approved EN record with translated labels and card names", async () => {
    await renderWith({ [key("en")]: approved("en", "English cited plan") }, "en");
    const guide = screen.getByTestId("pilot-guide");
    expect(guide).toHaveAttribute("data-locale", "en");
    expect(guide).toHaveAttribute("data-deck", DECK);
    expect(screen.getByTestId("pilot-guide-heading").textContent).toBe("Hoopa ex & Mega Absol ex");
    const meta = screen.getByTestId("pilot-guide-meta").textContent ?? "";
    expect(meta).toContain("Reviewed 2026-11-30");
    expect(meta).toContain("Window 20d");
    expect(meta).toContain("Data bed50f687105a416");
    expect(screen.getByTestId("pilot-guide-gameplan").textContent).toContain("English cited plan");
    expect(screen.getByTestId("pilot-guide-substitutions").textContent).toContain("+1 Mega Absol ex / -1 Field Blower");
    expect(screen.getByTestId("pilot-guide-substitutions").textContent).not.toContain("b1-151");
    expect(screen.getByTestId("pilot-guide-matchups").textContent).toContain("Observed rate");
  });

  it("renders an approved JA record with Japanese labels, plan and card names", async () => {
    await renderWith({ [key("ja")]: approved("ja", "日本語の引用計画") }, "ja");
    expect(screen.getByTestId("pilot-guide")).toHaveAttribute("data-locale", "ja");
    expect(screen.getByTestId("pilot-guide-heading").textContent).toBe("Hoopa ex & Mega Absol ex");
    const meta = screen.getByTestId("pilot-guide-meta").textContent ?? "";
    expect(meta).toContain("レビュー済み 2026-11-30");
    expect(meta).toContain("集計期間 20d");
    expect(meta).toContain("データ bed50f687105a416");
    expect(meta).not.toContain("Reviewed");
    expect(meta).not.toContain("Window");
    expect(screen.getByTestId("pilot-guide-gameplan").textContent).toContain("日本語の引用計画");
    const subs = screen.getByTestId("pilot-guide-substitutions").textContent ?? "";
    expect(subs).toContain("入れ替え: +1 Mega Absol ex / -1 Field Blower");
    expect(subs).not.toContain("b1-151");
  });

  it("does not render an unsigned draft", async () => {
    const draft = { ...approved("en", "Unsigned draft"), approved: false };
    await renderWith({ [key("en")]: draft }, "en");
    expect(screen.queryByTestId("pilot-guide")).toBeNull();
  });

  it("does not render an approved record for the wrong locale", async () => {
    await renderWith({ [key("ja")]: approved("ja", "JA only") }, "en");
    expect(screen.queryByTestId("pilot-guide")).toBeNull();
  });

  it("does not render a record whose locale disagrees with its registry key", async () => {
    const mismatched = approved("ja", "Japanese plan");
    await renderWith({ [key("en")]: mismatched }, "en");
    expect(screen.queryByTestId("pilot-guide")).toBeNull();
  });

  it("does not render an approved record for a different deck", async () => {
    const other = { ...approved("en", "Other deck"), deckId: "other-deck" };
    await renderWith({ [key("en")]: other }, "en");
    expect(screen.queryByTestId("pilot-guide")).toBeNull();
  });

  it("serves the approved production record from the published registry", () => {
    const CHARIZARD_DECK = "mega-charizard-y-ex-b1a-014&charizard-c1-018";
    // the production payload loads lazily on the deck route: the registry
    // lookup itself only serves registry records, and the manifest-backed
    // existence decision covers the production record without its bytes
    expect(hasPublishedGuide({}, CHARIZARD_DECK, "en")).toBe(true);
    expect(hasPublishedGuide({}, CHARIZARD_DECK, "ja")).toBe(false);
    expect(hasPublishedGuide({ [`${CHARIZARD_DECK}::en`]: publishedPilotGuides[`${CHARIZARD_DECK}::en`] }, CHARIZARD_DECK, "en")).toBe(true);
    const record = publishedGuideFor({}, CHARIZARD_DECK, "en");
    expect(record).toBeNull();
    expect(publishedGuideFor({ [`${CHARIZARD_DECK}::en`]: publishedPilotGuides[`${CHARIZARD_DECK}::en`] }, CHARIZARD_DECK, "en")).toBe(
      publishedPilotGuides[`${CHARIZARD_DECK}::en`]
    );
  });
});

describe("published Mega Charizard Y article record", () => {
  const CHARIZARD_DECK = "mega-charizard-y-ex-b1a-014&charizard-c1-018";
  const publishedRecord = publishedPilotGuides[`${CHARIZARD_DECK}::en`];

  const renderCharizard = async (records: Record<string, PilotGuideRecord>, locale: string) => {
    await i18n.changeLanguage(locale);
    return render(
      <MemoryRouter initialEntries={["/"]}>
        <PilotGuideProvider records={records}>
          <PilotGuideSection deckId={CHARIZARD_DECK} />
        </PilotGuideProvider>
      </MemoryRouter>
    );
  };

  beforeAll(async () => {
    if (!i18n.isInitialized) await i18n.init();
    await i18n.loadNamespaces("translation");
  });

  it("renders the full article on the deck page", async () => {
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: publishedRecord }, "en");
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Mega Charizard Y ex, Entei and the two Charizards: knowing which one attacks",
      })
    ).toBeTruthy();
    expect(screen.getByTestId("pilot-guide-article")).toBeTruthy();
    expect(screen.getByTestId("pilot-guide-article-table")).toBeTruthy();
    expect(screen.getAllByText("Hypothetical scenario.")).toHaveLength(4);
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("keeps safe link shapes: internal deck route and https external references", async () => {
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: publishedRecord }, "en");
    const deckLink = screen.getByRole("link", { name: "Mega Charizard Y ex / Charizard" });
    expect(deckLink.getAttribute("href")).toBe(`/deck/${CHARIZARD_DECK}/`);
    const table = screen.getByTestId("pilot-guide-article-table");
    const enteiRow = [...table.querySelectorAll("tbody tr")].find((row) => row.textContent?.includes("(a4a-010)"));
    if (!enteiRow) throw new Error("missing Entei row");
    const external = enteiRow.querySelector("a");
    if (!external) throw new Error("missing Entei link");
    expect(external.getAttribute("href")).toBe("https://pocket.limitlesstcg.com/cards/A4a/10");
    expect(external.getAttribute("target")).toBe("_blank");
    // set mentions route to the existing expansion pages
    const expansionLink = screen
      .getAllByRole("link")
      .find((anchor) => anchor.getAttribute("href") === "/expansion-list/b1a/");
    expect(expansionLink?.textContent).toContain("Crimson Blaze");
    for (const anchor of screen.getAllByRole("link")) {
      const href = anchor.getAttribute("href") ?? "";
      expect(
        href.startsWith("https://") || href.startsWith("/deck/") || href.startsWith("/expansion-list/")
      ).toBe(true);
    }
  });

  it("stays hidden when the record points at a different deck", async () => {
    const otherDeck = { ...publishedRecord, deckId: "other-deck" };
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: otherDeck }, "en");
    expect(screen.queryByTestId("pilot-guide")).toBeNull();
  });

  it("does not serve the published English record to the ja locale", async () => {
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: publishedRecord }, "ja");
    expect(screen.queryByTestId("pilot-guide")).toBeNull();
  });

  it("carries the final owner text that the older version lacked", async () => {
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: publishedRecord }, "en");
    const body = screen.getByTestId("pilot-guide-article");
    // subsection headings dropped by the older conversion
    for (const heading of ["The three sources", "The recovery loop", "Supporter priority", "Which Charmander?", "Against Oricorio", "Blue's Provocation: the drag game"]) {
      expect(screen.getByRole("heading", { level: 4, name: heading })).toBeTruthy();
    }
    // the three Energy-source bullets as a real list, not a collapsed paragraph
    const bullets = body.querySelectorAll("ul li");
    expect(bullets.length).toBe(3);
    // scoped readable table typography: the cell must not sit at the bare root
    // default (10px on the built page, where the earlier defect measured 10px/12px)
    const cell = body.querySelector("td");
    expect(cell).toBeTruthy();
    if (!cell) throw new Error("missing table cell");
    const cellFont = getComputedStyle(cell).fontSize;
    const rootFont = getComputedStyle(document.documentElement).fontSize;
    expect(Number.parseFloat(cellFont)).toBeGreaterThan(Number.parseFloat(rootFont));
    // Flame Aura recipient wording from the final owner file
    expect(body.textContent).toContain("whether that Charizard is Active or Benched");
    // Serena's top-three qualification
    expect(body.textContent).toContain("shows the top three cards of your deck");
    expect(body.textContent).toContain("It is a better look at the top of the deck, never a guarantee");
    // the separately funded one-Patch fallback, two-Patch line intact
    expect(body.textContent).toContain("A distinct fallback needs two Fire already attached");
    expect(body.textContent).toContain("both Flame Patches pull them onto the Mega on the commit turn");
    // author note restored
    expect(screen.getByRole("heading", { level: 3, name: "About this write-up" })).toBeTruthy();
    expect(body.textContent).toContain("targets the ladder audience");
  });

  it("renders a Japanese article's scenario prefix through i18n", async () => {
    const article = publishedRecord.article;
    if (!article) throw new Error("missing published article");
    const jaArticle = {
      ...publishedRecord,
      locale: "ja" as const,
      article: { ...article, citations: ["Pinned gameplay export v5.5.2"] },
    };
    await renderCharizard({ [`${CHARIZARD_DECK}::ja`]: jaArticle }, "ja");
    expect(screen.getByTestId("pilot-guide")).toBeTruthy();
    const label = screen.getByTestId("pilot-guide-article").querySelector("p strong");
    expect(label?.textContent).toBe("仮説シナリオ。");
    expect(label?.textContent).not.toBe("Hypothetical scenario.");
  });

  it("hides an article record without citation metadata from the renderer", async () => {
    const article = publishedRecord.article;
    if (!article) throw new Error("missing published article");
    const uncited = { ...publishedRecord, article: { ...article, citations: [] } };
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: uncited }, "en");
    expect(screen.queryByTestId("pilot-guide")).toBeNull();
  });

  it("keeps an unapproved copy hidden", async () => {
    const draft = { ...publishedRecord, approved: false };
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: draft }, "en");
    expect(screen.queryByTestId("pilot-guide")).toBeNull();
  });
});

describe("card reference eye previews", () => {
  const CHARIZARD_DECK = "mega-charizard-y-ex-b1a-014&charizard-c1-018";
  const publishedRecord = publishedPilotGuides[`${CHARIZARD_DECK}::en`];

  const renderCharizard = async (records: Record<string, PilotGuideRecord>, locale: string) => {
    await i18n.changeLanguage(locale);
    return render(
      <MemoryRouter initialEntries={["/"]}>
        <PilotGuideProvider records={records}>
          <PilotGuideSection deckId={CHARIZARD_DECK} />
        </PilotGuideProvider>
      </MemoryRouter>
    );
  };

  const tableAnchor = (marker: string): HTMLAnchorElement => {
    const table = screen.getByTestId("pilot-guide-article-table");
    const row = [...table.querySelectorAll("tbody tr")].find((entry) =>
      entry.textContent?.includes(marker)
    );
    if (!row) throw new Error(`missing table row ${marker}`);
    const anchor = row.querySelector("a");
    if (!anchor) throw new Error(`missing table anchor ${marker}`);
    return anchor;
  };

  beforeAll(async () => {
    if (!i18n.isInitialized) await i18n.init();
    await i18n.loadNamespaces("translation");
  });

  it("renders one quiet eye per body card reference and plain links in the title and headings", async () => {
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: publishedRecord }, "en");
    // the 165 audited card references render as links; the 156 body ones get
    // eyes while the title, heading and deck-identity links stay plain. The
    // generic "the opposing Mega" phrase is deliberately unlinked, so it is
    // no longer among the audited card references and its body slot lost its
    // eye with the link
    const cardAnchors = screen
      .getAllByRole("link")
      .filter((anchor) => (anchor.getAttribute("href") ?? "").startsWith("https://pocket.limitlesstcg.com/cards/"));
    expect(cardAnchors).toHaveLength(165);
    const toggles = screen.getAllByTestId("card-preview-toggle");
    expect(toggles).toHaveLength(156);
    for (const anchor of cardAnchors) {
      const hasEye = anchor.nextElementSibling?.getAttribute("data-testid") === "card-preview-toggle";
      expect(hasEye, hrefOf(anchor)).toBe(!anchor.closest("h2, h3, h4"));
    }
    for (const toggle of toggles) {
      const button = toggle.querySelector('[data-testid="card-preview-eye"]');
      expect(button?.tagName).toBe("BUTTON");
      expect(button?.getAttribute("aria-expanded")).toBe("false");
      expect(toggle.textContent?.trim()).toBe("");
    }
    // every body reference exposes a named control, not just a button element
    const namedEyes = screen.getAllByRole("button", { name: /Show card image \(/ });
    expect(namedEyes).toHaveLength(156);
    for (const button of namedEyes) {
      expect(button.getAttribute("data-testid")).toBe("card-preview-eye");
    }
    // headings keep their links but carry no eyes, so their accessible names stay text
    const heading = screen.getByRole("heading", { level: 3, name: "When Entei stays in front" });
    const headingLink = heading.querySelector("a");
    expect(headingLink?.getAttribute("href")).toBe("https://pocket.limitlesstcg.com/cards/A4a/10");
    expect(headingLink?.nextElementSibling).toBeNull();
  });

  it("names the eye and the preview after the linked card, not the guide phrase", async () => {
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: publishedRecord }, "en");
    // the attack phrase "Crimson Dive" links to Mega Charizard Y ex: the eye
    // and the opened figure must carry the card identity, before and after
    // opening, while the visible phrase and the destination stay untouched
    const diveAnchor = screen.getAllByRole("link").find((anchor) => anchor.textContent === "Crimson Dive");
    if (!diveAnchor) throw new Error("missing Crimson Dive link");
    expect(diveAnchor.getAttribute("href")).toBe("https://pocket.limitlesstcg.com/cards/B1a/14");
    const diveEye = eyeAfter(diveAnchor);
    expect(diveEye.getAttribute("aria-label")).toBe("Show card image (Mega Charizard Y ex)");
    fireEvent.click(diveEye);
    const figure = screen.getByRole("figure");
    expect(figure.getAttribute("aria-label")).toBe("Mega Charizard Y ex");
    expect(screen.getByTestId("card-preview-image").getAttribute("alt")).toBe("Mega Charizard Y ex");
    expect(diveEye.getAttribute("aria-label")).toBe("Hide card image (Mega Charizard Y ex)");
    fireEvent.click(diveEye);
    expect(screen.queryByTestId("card-preview")).toBeNull();
    expect(diveEye.getAttribute("aria-label")).toBe("Show card image (Mega Charizard Y ex)");
  });

  it("opens the exact card image for the pressed eye and closes it from the same eye", async () => {
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: publishedRecord }, "en");
    const enteiAnchor = tableAnchor("(a4a-010)");
    const enteiEye = eyeAfter(enteiAnchor);
    // a keyboard-activated press carries no pointer move, so it opens the
    // pinned preview the way Enter does; a pointer approach would hover-open
    // first and make the same press a close
    fireEvent.click(enteiEye);
    const image = screen.getByTestId("card-preview-image");
    expect(image.getAttribute("src")).toBe(cardImageFromHref(hrefOf(enteiAnchor)));
    expect(enteiEye.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(enteiEye);
    expect(screen.queryByTestId("card-preview")).toBeNull();
    expect(enteiEye.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens the panel outside the article flow", async () => {
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: publishedRecord }, "en");
    const enteiAnchor = tableAnchor("(a4a-010)");
    const parent = enteiAnchor.parentElement;
    if (!parent) throw new Error("missing paragraph");
    const paragraph = parent;
    const rowBefore = [...paragraph.childNodes].map((node) => node.nodeName);
    const eye = eyeAfter(enteiAnchor);
    eye.focus(); // keyboard activation keeps focus on the eye
    fireEvent.click(eye);
    const rowAfter = [...paragraph.childNodes].map((node) => node.nodeName);
    expect(rowAfter).toEqual(rowBefore);
    expect(screen.getByTestId("card-preview").parentElement).toBe(document.body);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(eye);
  });

  it("opens on card-link hover and dismisses a hover preview with Escape without moving focus", async () => {
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: publishedRecord }, "en");
    const enteiAnchor = tableAnchor("(a4a-010)");
    fireEvent.mouseEnter(enteiAnchor);
    expect(screen.getByTestId("card-preview-image").getAttribute("src")).toBe(
      cardImageFromHref(hrefOf(enteiAnchor))
    );
    enteiAnchor.focus();
    expect(document.activeElement).toBe(enteiAnchor);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("card-preview")).toBeNull();
    expect(document.activeElement).toBe(enteiAnchor);
    fireEvent.click(eyeAfter(enteiAnchor));
    expect(screen.getByTestId("card-preview")).toBeTruthy();
  });

  it("keeps one preview open and shows the pressed card's own image", async () => {
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: publishedRecord }, "en");
    const enteiAnchor = tableAnchor("(a4a-010)");
    const charmanderAnchor = tableAnchor("(b2b-007)");
    fireEvent.click(eyeAfter(enteiAnchor));
    expect(screen.getAllByTestId("card-preview")).toHaveLength(1);
    expect(screen.getByTestId("card-preview-image").getAttribute("src")).toBe(
      cardImageFromHref(hrefOf(enteiAnchor))
    );
    // the new press takes the screen: the earlier panel closes rather than stacking
    fireEvent.click(eyeAfter(charmanderAnchor));
    expect(screen.getAllByTestId("card-preview")).toHaveLength(1);
    expect(screen.getByTestId("card-preview-image").getAttribute("src")).toBe(
      cardImageFromHref(hrefOf(charmanderAnchor))
    );
    expect(eyeAfter(enteiAnchor).getAttribute("aria-expanded")).toBe("false");
    expect(eyeAfter(charmanderAnchor).getAttribute("aria-expanded")).toBe("true");
  });

  it("shows the failure note when a card image cannot load", async () => {
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: publishedRecord }, "en");
    fireEvent.click(screen.getAllByTestId("card-preview-eye")[0]);
    fireEvent.error(screen.getByTestId("card-preview-image"));
    expect(screen.getByTestId("card-preview-failed").textContent).toBe(
      "Card image could not be loaded."
    );
  });

  it("renders no eyes for a list-only record", async () => {
    const listOnly: PilotGuideRecord = {
      deckId: CHARIZARD_DECK,
      locale: "en",
      approved: true,
      reviewer: "project owner",
      reviewedAt: "2026-11-30",
      window: "20d",
      dataVersion: "bed50f687105a416",
      gamePlan: [{ text: "Cited plan", source: "gameplay v5.5.2" }],
      substitutions: [{
        sourceCards: hoopaCards, addCardId: "b1-151", addCount: 1,
        removeCardId: "b3-147", removeCount: 1, source: "official deck-building guide",
      }],
      matchupNotes: [{ text: "Observed rate for the selected window", source: "matchup-data.json" }],
    };
    await renderCharizard({ [`${CHARIZARD_DECK}::en`]: listOnly }, "en");
    expect(screen.queryByTestId("card-preview-toggle")).toBeNull();
    expect(screen.getByTestId("pilot-guide-gameplan")).toBeTruthy();
  });
});
