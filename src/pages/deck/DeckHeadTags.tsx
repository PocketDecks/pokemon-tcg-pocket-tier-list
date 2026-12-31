import { useMemo } from "react";
import type { NamedDeck } from "../../app/deck-display";
import { englishDeckHead } from "../../app/deck-head-copy";
import {
  friendlyName,
  JA_DECK_DESCRIPTION_SUFFIX,
  JA_DECK_TITLE_SUFFIX,
} from "../../app/deck-friendly-name";
import { useLocale } from "../../app/locale-link";
import { localizedUrl } from "../../app/locale-route";
import { useSocialHead } from "../../app/use-social-head";
import type { SocialHeadTag } from "../../app/use-social-head";

const SITE_URL = "https://pocketdecks.top";

const DeckHeadTags = ({ deck }: { deck: NamedDeck & { id: string } }) => {
  const locale = useLocale();
  const englishHead = englishDeckHead(friendlyName(deck.id));
  // Client navigation must repeat the prerendered strings, not English defaults.
  const jaName = friendlyName(deck.id);
  const jaTitle = `${jaName} ${JA_DECK_TITLE_SUFFIX}`;
  const jaDescription = `${jaName}${JA_DECK_DESCRIPTION_SUFFIX}`;
  const title = locale === "en" ? englishHead.title : jaTitle;
  const description = locale === "en" ? englishHead.description : jaDescription;
  const image = `${SITE_URL}/og/deck/${deck.id}.png`;

  const tags = useMemo<SocialHeadTag[]>(
    () => [
      { attribute: "name", key: "description", content: description },
      { attribute: "property", key: "og:title", content: title },
      { attribute: "property", key: "og:description", content: description },
      { attribute: "property", key: "og:image", content: image },
      { attribute: "property", key: "og:url", content: localizedUrl(SITE_URL, locale, `/deck/${deck.id}`) },
      { attribute: "name", key: "twitter:card", content: "summary_large_image" },
      { attribute: "name", key: "twitter:title", content: title },
      { attribute: "name", key: "twitter:description", content: description },
      { attribute: "name", key: "twitter:image", content: image },
    ],
    [title, description, image, locale, deck.id]
  );

  useSocialHead(tags);

  return <title>{title}</title>;
};

export default DeckHeadTags;
