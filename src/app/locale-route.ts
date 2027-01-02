export { LOCALE_PREFIXES, ROUTE_LOCALES, localeRoute, localizedUrl, prefixedLocale, routePath, splitLocale } from "../../scripts/locale-route.mjs";

// The locale-stripped route of the privacy page, with or without its slash.
export const isPrivacyRoute = (rest: string) => rest === "/privacy" || rest === "/privacy/";
