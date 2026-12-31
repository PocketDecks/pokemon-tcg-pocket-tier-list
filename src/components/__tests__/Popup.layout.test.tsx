import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import Popup from "../Popup";
import { requireHtmlElement } from "../../test-utils/dom";
import { isStyleRule } from "../../test-utils/css-rules";

interface Copy {
  [key: string]: string;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) =>
      (
        {
          "a11y.closePopup": "Close panel",
          "panel.title": "Panel title",
        } as Copy
      )[key] ?? key,
  }),
}));

type StyleRuleInfo = {
  mediaText: string | null;
  selectorText: string;
  declarations: string;
};

const isMediaRule = (rule: CSSRule): rule is CSSMediaRule => "media" in rule;

const collectStyleRules = (): StyleRuleInfo[] => {
  const rules: StyleRuleInfo[] = [];
  const visit = (cssRules: CSSRuleList, mediaText: string | null) => {
    for (const rule of Array.from(cssRules)) {
      if (isMediaRule(rule)) {
        visit(rule.cssRules, rule.media.mediaText);
      } else if (isStyleRule(rule)) {
        rules.push({
          mediaText,
          selectorText: rule.selectorText,
          declarations: rule.style.cssText,
        });
      }
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    visit(sheet.cssRules, null);
  }
  return rules;
};

const consentPendingRules = () =>
  collectStyleRules().filter((rule) => rule.selectorText.includes(":root[data-consent-pending]"));

const isPhoneQuery = (mediaText: string | null) =>
  mediaText !== null && /\(\s*max-width:\s*900px\s*\)/.test(mediaText);

const matchesPhoneRule = (element: Element, declaration: string) =>
  consentPendingRules().some(
    (rule) =>
      isPhoneQuery(rule.mediaText) &&
      rule.declarations.includes(declaration) &&
      element.matches(rule.selectorText)
  );

describe("Popup layout beside the consent banner", () => {
  it("reserves room for the banner on phones only while consent is pending", () => {
    render(
      <Popup isOpen header="Title" close={() => undefined}>
        <button type="button">Inside</button>
      </Popup>
    );
    const dialog = screen.getByRole("dialog");
    const overlay = requireHtmlElement(dialog.parentElement);

    expect(matchesPhoneRule(overlay, "padding-bottom: 50vh")).toBe(false);
    expect(matchesPhoneRule(dialog, "max-height: calc(50dvh - 2.4rem)")).toBe(false);

    document.documentElement.setAttribute("data-consent-pending", "");
    try {
      expect(matchesPhoneRule(overlay, "padding-bottom: 50vh")).toBe(true);
      expect(matchesPhoneRule(dialog, "max-height: calc(50dvh - 2.4rem)")).toBe(true);
      expect(consentPendingRules().filter((rule) => rule.mediaText === null)).toEqual([]);
    } finally {
      document.documentElement.removeAttribute("data-consent-pending");
    }
  });
});
