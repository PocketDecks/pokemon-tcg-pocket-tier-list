/** The rendered eye labels per locale: the data checks in
 * pilot-guide-preview-copy.test.ts verify the JSON literals; this file mounts
 * the real eye under an initialised i18n so a render-time translation-key
 * error (a missing namespace, a wrong key path, an untranslated fallback)
 * fails here instead of shipping. */
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { RefObject } from "react";
import CardPreviewEye from "../../components/CardPreviewEye";
import i18n from "../../i18n";
import en from "../en_translation.json";
import ja from "../ja_translation.json";

const mountEye = async (locale: string) => {
  await i18n.changeLanguage(locale);
  if (!i18n.isInitialized) await i18n.init();
  await i18n.loadNamespaces("translation");
  const linkRef: RefObject<HTMLElement | null> = { current: null };
  const view = render(<CardPreviewEye image="https://x/y.webp" alt="Charmander" linkRef={linkRef} />);
  return view;
};

afterEach(cleanup);

describe("rendered eye labels per locale", () => {
  it("renders the English eye label with the card identity", async () => {
    await mountEye("en");
    expect(
      screen.getByRole("button", { name: `${en.pilotGuide.previewOpen} (Charmander)` })
    ).toBeTruthy();
  });

  it("renders the Japanese eye label with the card identity", async () => {
    await mountEye("ja");
    expect(
      screen.getByRole("button", { name: `${ja.pilotGuide.previewOpen} (Charmander)` })
    ).toBeTruthy();
  });

  it("never renders a raw translation key as an accessible name", async () => {
    for (const locale of ["en", "ja"]) {
      cleanup();
      await mountEye(locale);
      const name = screen.getByTestId("card-preview-eye").getAttribute("aria-label") ?? "";
      expect(name).not.toMatch(/pilotGuide\.|previewOpen|previewClose/);
      expect(name.length).toBeGreaterThan(0);
    }
  });

  it("renders the translated loading message while the preview is pending", async () => {
    // the pending line is translated at render time; a component that printed
    // the key path instead of calling t would still pass the label checks
    for (const [locale, expected] of [
      ["en", en.pilotGuide.previewLoading],
      ["ja", ja.pilotGuide.previewLoading],
    ] as const) {
      cleanup();
      await mountEye(locale);
      await act(async () => {
        screen.getByTestId("card-preview-eye").click();
      });
      const pending = await screen.findByTestId("card-preview-loading");
      expect(pending.textContent).toBe(expected);
      // the state, not an action: the loading line must not read like a verb
      expect(pending.textContent).not.toMatch(/pilotGuide\.|previewLoading/);
    }
  });
});
