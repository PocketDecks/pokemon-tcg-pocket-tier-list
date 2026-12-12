import styled from "styled-components";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { archiveForHub, DECK_ARCHIVE } from "../../app/deck-archive";
import { hubDisplayName } from "../../app/deck-archetype";
import { useLocaleHref } from "../../app/locale-link";

const HubAnchor = styled(Link)`
  display: inline-flex;
  align-items: center;
  min-height: 4.4rem;
  padding: 0 2rem;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  color: var(--main);
  font-size: 1.5rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    border-color: var(--main);
  }

  &:focus-visible {
    outline: 2px solid var(--main);
    outline-offset: 3px;
  }
`;

const DeckHubLink = ({ variant }: { variant: string }) => {
  const entry = DECK_ARCHIVE.find((candidate) => candidate.variant === variant);
  const hubEntries = entry ? archiveForHub(entry.hub) : [];
  const hubHref = useLocaleHref(`/deck/${entry?.hub ?? ""}`);
  const { t } = useTranslation();
  if (!entry) return null;
  return (
    <HubAnchor to={hubHref} title={t("deckHub.allVariants", { name: hubDisplayName(hubEntries) })}>
      {t("deckHub.allVariantsShort")}
    </HubAnchor>
  );
};

export default DeckHubLink;
