import { describe, expect, it } from "vitest";
import en from "../en_translation.json";
import ja from "../ja_translation.json";

describe("pilot guide preview copy", () => {
  it("labels the eye as showing and hiding the card image in English", () => {
    expect(en.pilotGuide.previewOpen).toBe("Show card image");
    expect(en.pilotGuide.previewClose).toBe("Hide card image");
    expect(en.pilotGuide.previewError).toBe("Card image could not be loaded.");
  });

  it("mirrors the eye labels in Japanese", () => {
    expect(ja.pilotGuide.previewOpen).toBe("カード画像を表示");
    expect(ja.pilotGuide.previewClose).toBe("カード画像を隠す");
    expect(ja.pilotGuide.previewError).toBe("カード画像を読み込めませんでした。");
  });
});
