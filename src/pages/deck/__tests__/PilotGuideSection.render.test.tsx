import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import i18n from "../../../i18n";
import { PilotGuideProvider } from "../../../app/pilot-guide-store";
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
});
