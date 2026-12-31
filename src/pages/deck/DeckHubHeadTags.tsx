import { useMemo } from "react";
import { useLocale } from "../../app/locale-link";
import { hubHead } from "../../app/deck-friendly-name";
import { localizedUrl } from "../../app/locale-route";
import { useSocialHead } from "../../app/use-social-head";
import type { SocialHeadTag } from "../../app/use-social-head";

export type HubHeadStatus = "live" | "retired" | "unknown";

const SITE_URL = "https://pocketdecks.top";
const OG_IMAGE = `${SITE_URL}/og-image.webp`;

const DeckHubHeadTags = ({
  name,
  slug,
  status,
}: {
  name: string;
  slug: string;
  status: HubHeadStatus;
}) => {
  const locale = useLocale();
  const { title, description } = hubHead(name, status, locale !== "en");

  const tags = useMemo<SocialHeadTag[]>(
    () => [
      { attribute: "name", key: "description", content: description },
      { attribute: "property", key: "og:title", content: title },
      { attribute: "property", key: "og:description", content: description },
      { attribute: "property", key: "og:image", content: OG_IMAGE },
      { attribute: "property", key: "og:url", content: localizedUrl(SITE_URL, locale, `/deck/${slug}`) },
      { attribute: "name", key: "twitter:card", content: "summary_large_image" },
      { attribute: "name", key: "twitter:title", content: title },
      { attribute: "name", key: "twitter:description", content: description },
      { attribute: "name", key: "twitter:image", content: OG_IMAGE },
    ],
    [title, description, locale, slug]
  );

  useSocialHead(tags);

  return <title>{title}</title>;
};

export default DeckHubHeadTags;
