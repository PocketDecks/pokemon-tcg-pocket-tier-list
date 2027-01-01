import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ConsentBanner,
  ConsentDialog,
  ConsentProvider as C15tProvider,
  ConsentTheme,
  local,
  useActiveUI,
  usePolicyResolution,
} from "@c15t/react";
import type { ConsentProviderOptions } from "@c15t/react";
import { gtag } from "@c15t/integrations/google-tag";
import { isPrerender } from "../app/prerender";
import { useAppVisible } from "../app/use-app-visible";
import { useTheme } from "../contexts/ThemeContext";
import "../styles/layers.css";
import "@c15t/react/styles.css";
import "./consent-overrides.css";
import { GOOGLE_GTAG } from "../app/constants";
import { consentTheme } from "./consent-theme";
import { toConsentLanguage } from "./consent-language";
import { consentMessages } from "./consent-messages";
import { useClearConsentPending } from "./use-clear-consent-pending";
import { resolveVisitorRegion } from "./visitor-region.mjs";
import type { VisitorRegion } from "./visitor-region.mjs";
import { policyRules } from "./policy-rules.mjs";

// c15t injects gtag, sets Consent Mode v2 to denied by default and pushes the
// update when a visitor chooses. Registering both categories lets one gtag
// cover analytics (measurement) and the ad signals (marketing), so accepting
// marketing grants ad_storage and ads can personalise. The loader is injected
// once; the second entry only adds the marketing consent mapping. AdSense loads
// on its own path so the premium and content-ready gates still apply.
const scripts = [
  gtag({ id: GOOGLE_GTAG, category: "measurement" }),
  gtag({ id: GOOGLE_GTAG, category: "marketing" }),
];

const readTimeZone = (): string | null => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
};

const readVisitorRegion = (): VisitorRegion | null => {
  try {
    return resolveVisitorRegion({ cookie: document.cookie, timeZone: readTimeZone() });
  } catch {
    return null;
  }
};

const ConsentPendingSync = (): null => {
  const resolution = usePolicyResolution();
  const activeUI = useActiveUI() ?? "none";
  useClearConsentPending(resolution.status === "matched" && activeUI === "none");

  return null;
};

const consentOptions: ConsentProviderOptions = {
  mode: local({ policyRules, acknowledgeNoRecords: true }),
  scripts,
  legalLinks: { privacyPolicy: { href: "/privacy/", target: "_self" } },
  i18n: { locale: "en", messages: consentMessages },
  styles: false,
};

const ConsentProvider = ({ children }: { children: ReactNode }) => {
  const appVisible = useAppVisible();
  const { i18n } = useTranslation();
  const { theme } = useTheme();
  const [visitorRegion] = useState<VisitorRegion | null>(readVisitorRegion);
  const options = useMemo<ConsentProviderOptions>(
    () => ({
      ...consentOptions,
      ...consentTheme(theme),
      overrides: { ...visitorRegion, language: toConsentLanguage(i18n.language) },
    }),
    [i18n.language, theme, visitorRegion]
  );

  return (
    <C15tProvider options={options}>
      <ConsentTheme theme={options.theme} colorScheme={options.colorScheme} />
      {children}
      <ConsentPendingSync />
      {appVisible && !isPrerender ? (
        <>
          <ConsentBanner
            hideBranding={!import.meta.env.DEV}
            legalLinks={["privacyPolicy"]}
          />
          {/* "Customize" only flips the store's activeUI to "dialog", which
              hides the banner. Without this mounted the banner simply
              disappears and the visitor has no way back to the categories. */}
          <ConsentDialog
            hideBranding={!import.meta.env.DEV}
            legalLinks={["privacyPolicy"]}
            models={["opt-in", "opt-out", "none"]}
          />
        </>
      ) : null}
    </C15tProvider>
  );
};

export default ConsentProvider;
