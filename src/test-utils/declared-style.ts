import { isStyleRule } from "./css-rules";

const selectsElement = (rule: CSSRule, element: Element): rule is CSSStyleRule => {
  if (!isStyleRule(rule)) return false;
  try {
    return element.matches(rule.selectorText);
  } catch {
    return false;
  }
};

export const declaredStyle = (element: Element, property: "height"): string =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => selectsElement(rule, element))
    .map((rule) => rule.style[property])
    .filter(Boolean)
    .pop() ?? "";
