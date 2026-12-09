export const isStyleRule = (rule: CSSRule): rule is CSSStyleRule => "selectorText" in rule;

export const styleRulesOf = (sheet: CSSStyleSheet): CSSStyleRule[] =>
  Array.from(sheet.cssRules).filter(isStyleRule);
