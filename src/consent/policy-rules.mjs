import { policyRulePresets } from "c15t";
import { EUROPE_OPT_IN_EXTRA_COUNTRIES } from "./policy-countries.mjs";

const europeOptIn = policyRulePresets.europeOptIn();
const europe = {
  ...europeOptIn,
  match: {
    ...europeOptIn.match,
    countries: [...(europeOptIn.match.countries ?? []), ...EUROPE_OPT_IN_EXTRA_COUNTRIES],
  },
  categories: ["necessary", "measurement", "marketing"],
  scopeMode: "strict",
};

const canada = {
  ...policyRulePresets.quebecOptIn(),
  id: "canada_opt_in",
  match: { countries: ["CA"] },
};

export const policyRules = [
  europe,
  policyRulePresets.quebecOptIn(),
  canada,
  policyRulePresets.californiaOptOut(),
  {
    ...policyRulePresets.worldOptOutNoPrompt(),
    id: "world_no_banner",
    match: { isDefault: true, regionFallbacks: ["US"] },
    privacySignals: { gpc: { denyCategories: ["marketing", "measurement"] } },
  },
];
