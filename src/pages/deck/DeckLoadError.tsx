import { useTranslation } from "react-i18next";
import { WindowToggleBar } from "../../components/WindowToggle";
import { Overlay } from "./deck-page.styles";
import { useMetaWindow } from "../../app/use-meta-window";
import useWindowSearchParam from "../../app/use-window-search-param";

const DeckLoadError = () => {
  const { t } = useTranslation();
  const { window: metaWindow } = useMetaWindow();
  useWindowSearchParam();
  return (
    <>
      <WindowToggleBar />
      <Overlay>{t("deckPage.loadUnavailable", { window: t(`window.${metaWindow}`) })}</Overlay>
    </>
  );
};

export default DeckLoadError;
