import { useEffect } from "react";

export type SocialHeadTag = {
  attribute: "name" | "property";
  key: string;
  content: string;
};

const selectorFor = (tag: SocialHeadTag): string => `meta[${tag.attribute}="${tag.key}"]`;

export const applySocialHead = (tags: readonly SocialHeadTag[]): void => {
  for (const tag of tags) {
    const [existing, ...extras] = [
      ...document.head.querySelectorAll<HTMLMetaElement>(selectorFor(tag)),
    ];
    for (const extra of extras) extra.remove();
    if (existing) {
      existing.setAttribute(tag.attribute, tag.key);
      existing.setAttribute("content", tag.content);
    } else {
      const meta = document.createElement("meta");
      meta.setAttribute(tag.attribute, tag.key);
      meta.setAttribute("content", tag.content);
      document.head.append(meta);
    }
  }
};

export const useSocialHead = (tags: readonly SocialHeadTag[]): void => {
  useEffect(() => {
    applySocialHead(tags);
  }, [tags]);
};
