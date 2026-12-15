import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { WINDOW_IDS } from "../types/meta-windows";
import { META_WINDOW_LABEL_KEYS } from "../app/meta-window";
import { useAccountState, windowAllowedForAccount } from "../app/use-is-premium";
import { useMetaWindow } from "../app/use-meta-window";
import NavIcon from "./NavIcon";
import SegmentedControl from "./SegmentedControl";

const Bar = styled.div`
  width: min(160rem, calc(100% - 6rem));
  margin: 1.6rem auto 0;
  display: flex;
  justify-content: flex-end;

  @media (max-width: 900px) {
    width: calc(100% - 4.8rem);
    margin-top: 1.2rem;
    justify-content: center;
  }
`;

/**
 * The meta window picker on the settled ladder: guests get 30d, signed-in
 * free accounts add 20d, Supporters add 10d and Since current expansion.
 */
const WindowToggle = () => {
  const { t } = useTranslation();
  const account = useAccountState();
  const { window, setWindow } = useMetaWindow();

  const loading = account === "loading";
  const options = WINDOW_IDS.map((option) => {
    const locked = !loading && !windowAllowedForAccount(account, option);
    const labelText = t(META_WINDOW_LABEL_KEYS[option]);
    const lockSuffix = locked && account === "guest" && option === "20d" ? "" : t("a11y.premiumOnly");
    return {
      value: option,
      locked,
      label: (
        <>
          <span>{labelText}</span>
          {locked && <NavIcon name="lock" size={14} />}
        </>
      ),
      lockLabel: locked ? (lockSuffix === "" ? labelText : `${labelText} ${lockSuffix}`.replaceAll(/\s+/g, " ").trim()) : undefined,
    };
  });

  return (
    <SegmentedControl
      label={t("window.label")}
      options={options}
      value={window}
      onChange={setWindow}
      disabled={loading}
      lockedHintKey={account === "guest" ? "a11y.lockedOptionFree" : "a11y.lockedOption"}
      compact
    />
  );
};

export const WindowToggleBar = () => (
  <Bar>
    <WindowToggle />
  </Bar>
);

export default WindowToggle;
