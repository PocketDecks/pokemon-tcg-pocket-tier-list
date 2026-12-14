import { useTranslation } from "react-i18next";
import { WINDOW_IDS } from "../types/meta-windows";
import { META_WINDOW_LABEL_KEYS } from "../app/meta-window";
import { useAccountState, windowAllowedForAccount } from "../app/use-is-premium";
import { useMetaWindow } from "../app/use-meta-window";
import NavIcon from "./NavIcon";
import SegmentedControl from "./SegmentedControl";

/**
 * The meta window picker on the settled ladder: guests get 30d, signed-in
 * free accounts add 20d, Supporters add 10d and Since current expansion.
 */
const WindowToggle = () => {
  const { t } = useTranslation();
  const account = useAccountState();
  const { window, setWindow } = useMetaWindow();

  const options = WINDOW_IDS.map((option) => {
    const locked = !windowAllowedForAccount(account, option);
    return {
      value: option,
      locked,
      label: (
        <>
          {t(META_WINDOW_LABEL_KEYS[option])}
          {locked && <NavIcon name="lock" size={14} />}
        </>
      ),
    };
  });

  return (
    <SegmentedControl
      label={t("window.label")}
      options={options}
      value={window}
      onChange={setWindow}
      lockedHintKey={account === "guest" || account === "loading" ? "a11y.lockedOptionFree" : "a11y.lockedOption"}
    />
  );
};

export default WindowToggle;
