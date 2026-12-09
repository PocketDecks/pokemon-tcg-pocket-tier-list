export const PRERENDERED_HEAD_ATTRIBUTE = "data-prerendered-head";

export const SOCIAL_HEAD_SELECTORS = [
  'meta[property="og:type"]',
  'meta[property="og:title"]',
  'meta[property="og:description"]',
  'meta[property="og:image"]',
  'meta[property="og:url"]',
  'meta[name="twitter:card"]',
  'meta[name="twitter:title"]',
  'meta[name="twitter:description"]',
  'meta[name="twitter:image"]',
  'meta[name="description"]',
] as const;

export const markPrerenderedSocialTags = (root: ParentNode = document.head): void => {
  for (const selector of SOCIAL_HEAD_SELECTORS) {
    for (const tag of root.querySelectorAll(selector)) {
      tag.setAttribute(PRERENDERED_HEAD_ATTRIBUTE, "");
    }
  }
};

export const dropPrerenderedSocialTags = (): void => {
  for (const selector of SOCIAL_HEAD_SELECTORS) {
    for (const tag of document.head.querySelectorAll(selector)) {
      if (tag.hasAttribute(PRERENDERED_HEAD_ATTRIBUTE)) tag.remove();
    }
  }
};
