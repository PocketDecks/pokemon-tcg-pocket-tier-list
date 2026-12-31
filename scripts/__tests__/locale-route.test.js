const test = require("node:test");
const assert = require("node:assert");

const {
  LOCALE_PREFIXES,
  ROUTE_LOCALES,
  localeRoute,
  localizedUrl,
  prefixedLocale,
  routePath,
  splitLocale,
} = require("../locale-route.mjs");

void test("the shipped locale set is en and ja", () => {
  assert.deepStrictEqual(ROUTE_LOCALES, ["en", "ja"]);
  assert.strictEqual(LOCALE_PREFIXES.en, "");
  assert.strictEqual(LOCALE_PREFIXES.ja, "/ja");
});

const JAPANESE_ONLY_COPY = [
  "src/pages/deck/DeckHeadTags.tsx",
  "scripts/prerender-decks.js",
  "scripts/prerender-routes.js",
];

void test("a locale beyond en and ja needs its own copy", () => {
  const extra = ROUTE_LOCALES.filter((locale) => locale !== "en" && locale !== "ja");
  assert.deepStrictEqual(
    extra,
    [],
    `Adding ${extra.join(", ")} needs locale-specific copy in ${JAPANESE_ONLY_COPY.join(", ")}, which assume Japanese for every non-English locale.`
  );
});

void test("localeRoute leaves English routes unprefixed and prefixes Japanese ones", () => {
  assert.strictEqual(localeRoute("en", "/tier-list"), "/tier-list");
  assert.strictEqual(localeRoute("ja", "/tier-list"), "/ja/tier-list");
  assert.strictEqual(localeRoute("en", "/"), "/");
  assert.strictEqual(localeRoute("ja", "/"), "/ja/");
});

void test("localeRoute handles a nested deck route", () => {
  assert.strictEqual(localeRoute("en", "/deck/x-a1-001"), "/deck/x-a1-001");
  assert.strictEqual(localeRoute("ja", "/deck/x-a1-001"), "/ja/deck/x-a1-001");
});

void test("splitLocale strips a locale prefix and defaults to en", () => {
  assert.deepStrictEqual(splitLocale("/ja/deck/x"), { locale: "ja", rest: "/deck/x" });
  assert.deepStrictEqual(splitLocale("/deck/x"), { locale: "en", rest: "/deck/x" });
  assert.deepStrictEqual(splitLocale("/ja/"), { locale: "ja", rest: "/" });
  assert.deepStrictEqual(splitLocale("/ja"), { locale: "ja", rest: "/" });
  assert.deepStrictEqual(splitLocale("/"), { locale: "en", rest: "/" });
});

void test("prefixedLocale reports only a genuine locale prefix", () => {
  assert.strictEqual(prefixedLocale("/ja/deck/x"), "ja");
  assert.strictEqual(prefixedLocale("/ja/"), "ja");
  assert.strictEqual(prefixedLocale("/deck/x"), null);
  assert.strictEqual(prefixedLocale("/tier-list"), null);
  assert.strictEqual(prefixedLocale("/"), null);
});

void test("prefixedLocale does not mistake a route for a locale", () => {
  assert.strictEqual(prefixedLocale("/japanese-cards"), null);
  assert.strictEqual(prefixedLocale("/decks"), null);
});

void test("splitLocale inverts localeRoute for every locale and route", () => {
  for (const locale of ROUTE_LOCALES) {
    for (const route of ["/", "/tier-list", "/deck/x-a1-001", "/about"]) {
      assert.strictEqual(splitLocale(localeRoute(locale, route)).locale, locale);
      assert.strictEqual(splitLocale(localeRoute(locale, route)).rest, route);
    }
  }
});

void test("routePath adds exactly one trailing slash", () => {
  assert.strictEqual(routePath("/"), "/");
  assert.strictEqual(routePath("/ja/"), "/ja/");
  assert.strictEqual(routePath("/tier-list"), "/tier-list/");
  assert.strictEqual(routePath("/ja/tier-list"), "/ja/tier-list/");
});

void test("localizedUrl never doubles a slash, including the locale home page", () => {
  const site = "https://pocketdecks.top";
  assert.strictEqual(localizedUrl(site, "en", "/"), "https://pocketdecks.top/");
  assert.strictEqual(localizedUrl(site, "ja", "/"), "https://pocketdecks.top/ja/");
  assert.strictEqual(localizedUrl(site, "en", "/tier-list"), "https://pocketdecks.top/tier-list/");
  assert.strictEqual(localizedUrl(site, "ja", "/tier-list"), "https://pocketdecks.top/ja/tier-list/");
  for (const locale of ROUTE_LOCALES) {
    for (const route of ["/", "/tier-list", "/deck/x"]) {
      assert.ok(!localizedUrl(site, locale, route).includes("//", 8), localizedUrl(site, locale, route));
    }
  }
});
