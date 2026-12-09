import { useEffect } from "react";
import { useLocale } from "../../app/locale-link";
import { hubHead } from "../../app/deck-friendly-name";
import { dropPrerenderedSocialTags } from "../../app/head-dedupe";

export type HubHeadStatus = "live" | "retired" | "unknown";

const OG_IMAGE = "https://pocketdecks.top/og-image.webp";

const DeckHubHeadTags = ({ name, status }: { name: string; status: HubHeadStatus }) => {
  const locale = useLocale();
  const { title, description } = hubHead(name, status, locale !== "en");

  useEffect(() => {
    dropPrerenderedSocialTags();
  }, [title, description]);

  return (
    <>
      <title>{title}</title>
      <meta name="description" content={description} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={OG_IMAGE} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={OG_IMAGE} />
    </>
  );
};

export default DeckHubHeadTags;
