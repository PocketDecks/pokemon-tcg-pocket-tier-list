// scripts/prerender-routes.js
//
// Renders the SPA's static routes in headless Chromium and writes each result
// as <route>/index.html inside the build output, mirroring what Firebase
// Hosting's rewrite rule serves to crawlers. Replaces react-snap, which is
// unmaintained and cannot parse Vite's <script type="module"> markup.
// Deck detail pages are stamped separately by prerender-decks.js.
const fs = require("node:fs");
const path = require("node:path");
const { stampHead, escapeXml } = require("./meta-stamp");
const {
  captureDocument,
  createPrerenderPage,
  launchBrowser,
  mapWithConcurrency,
  openDocument,
  readTemplate,
  resetPrerenderAppState,
  resetPrerenderTheme,
  startServer,
  waitForRouteReady,
} = require("./prerender-shared");

const ROOT = path.join(__dirname, "..");
// BUILD_DIR allows an alternative Vite output directory for this script.
const DIST_DIR = process.env.BUILD_DIR
  ? path.resolve(process.env.BUILD_DIR)
  : path.join(ROOT, "dist");
const { localeRoute, localizedUrl, ROUTE_LOCALES } = require("./locale-route.mjs");
const { SITE_URL } = require("./meta-stamp");
const { JA_HOME_LABEL } = require("./deck-friendly-name.mjs");
const { pageRouteFor, PRERENDER_ROUTES } = require("./routes.mjs");
const { newestCoveredExpansion } = require("../src/app/expansion-feed.mjs");
const { expansionCode, isListedExpansion } = require("../src/app/expansion-policy.mjs");
const { expansionIndexPolicy } = require("../src/app/expansion-index-policy.mjs");
const EXPANSIONS = require("pokemon-tcg-pocket-cards-core/expansions");
const BEST_DECKS = require("../public/data/best-decks.json");
const { LAST_UPDATED } = require("../src/app/last-updated.ts");
const LATEST_EXPANSION = newestCoveredExpansion(EXPANSIONS, BEST_DECKS);
const EXPANSION_ROUTES = EXPANSIONS
  .filter((expansion) => isListedExpansion(expansion))
  .map((expansion) => `/expansion-list/${expansion.id}`);
const ROUTES = [...PRERENDER_ROUTES, ...EXPANSION_ROUTES];

const DEFAULT_LOCALE = "en";

// Titles/descriptions are build-time constants: unique per route, keyword-led,
// en-UK. Canonicals always carry the trailing slash the server 301s to.
const TITLE_LIMIT = 75;

const tierListTitle = (latest) => {
  if (!latest) return "Pokemon TCG Pocket Tier List: Best Decks | Top Pocket Decks";
  return [
    `Pokemon TCG Pocket Tier List: Best ${latest.name} Decks | Top Pocket Decks`,
    `Pokemon TCG Pocket Tier List: ${latest.name} | Top Pocket Decks`,
    `${latest.name} Tier List | Top Pocket Decks`,
  ].find((title) => title.length <= TITLE_LIMIT) ?? `${latest.name} Tier List | Top Pocket Decks`;
};

const buildRouteMeta = (latest) => ({
  "/": {
    title: "Pokemon TCG Pocket Best Decks & Tier List | Top Pocket Decks",
    description: latest
      ? `Pokemon TCG Pocket best decks and tier list for ${latest.name}, ranked from tournament results. See win rates and matchups.`
      : "Pokemon TCG Pocket best decks and tier list, ranked from tournament results. See win rates and matchups.",
    canonical: "https://pocketdecks.top/",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Top Pocket Decks",
      url: "https://pocketdecks.top/",
      dateModified: LAST_UPDATED.toISOString(),
    },
  },
  "/tier-list": {
    title: tierListTitle(latest),
    description: latest
      ? `Pokemon TCG Pocket tier list for ${latest.name}, ranked by power score from tournament data, updated four times a week. Tiers, win rates, matchups.`
      : "Pokemon TCG Pocket tier list, ranked by power score from tournament data, updated four times a week. Tiers, win rates, matchups.",
    canonical: "https://pocketdecks.top/tier-list/",
  },
  "/cards-list": {
    title: "Pokemon TCG Pocket Card Tier List: Best Cards | Top Pocket Decks",
    description: "Which Pokemon TCG Pocket cards actually win games. Card rankings scored from tournament deck lists, refreshed with every pipeline run.",
    canonical: "https://pocketdecks.top/cards-list/",
  },
  "/expansion-list": {
    title: "Pokemon TCG Pocket Expansions & Set List | Top Pocket Decks",
    description: "All Pokemon TCG Pocket expansions with card counts and meta impact, tracked since Genetic Apex.",
    canonical: "https://pocketdecks.top/expansion-list/",
  },
  "/statistics": {
    title: "Pokemon TCG Pocket Meta Statistics & Trends | Top Pocket Decks",
    description: "Pokemon TCG Pocket meta share, weekly deck movement and matchup statistics computed from tournament results. See which decks are rising or falling.",
    canonical: "https://pocketdecks.top/statistics/",
  },
  "/deck": {
    title: "Browse Pokemon TCG Pocket Deck Profiles | Top Pocket Decks",
    description: "Every ranked Pokemon TCG Pocket deck with card lists, matchups and win rates. Pick an archetype to see its full profile.",
    canonical: "https://pocketdecks.top/deck/",
  },
  "/compare": {
    title: "Compare Pokemon TCG Pocket Decks Side by Side | Top Pocket Decks",
    description: "Compare two Pokemon TCG Pocket decks side by side: power score, tier, meta share, head-to-head win rate and the cards each list runs.",
    canonical: "https://pocketdecks.top/compare/",
  },
  "/about": {
    title: "About Top Pocket Decks: Methodology & Data Sources",
    description: "How Top Pocket Decks ranks Pokemon TCG Pocket decks from Limitless tournament data, and who maintains the project.",
    canonical: "https://pocketdecks.top/about/",
  },
  "/premium": {
    title: "Become a Supporter | Top Pocket Decks",
    description: "Support Top Pocket Decks with a £1 monthly Ko-fi tip. Supporters get no ads, the 10-day and since-expansion windows, deck filters and up to 100 decks.",
    canonical: "https://pocketdecks.top/premium/",
  },
  "/privacy": {
    title: "Privacy Policy | Top Pocket Decks",
    description: "How Top Pocket Decks handles analytics, advertising and your account data.",
    canonical: "https://pocketdecks.top/privacy/",
  },
});

const expansionTitle = (name, id) => {
  const full = `Pokemon TCG Pocket ${name} (${id}): Cards & Decks | Top Pocket Decks`;
  return full.length <= TITLE_LIMIT ? full : `${name} (${id}) Cards & Decks | Top Pocket Decks`;
};

const expansionRouteMeta = Object.fromEntries(
  EXPANSIONS.filter((expansion) => isListedExpansion(expansion)).map((expansion) => {
    const id = expansionCode(expansion.id);
    return [`/expansion-list/${expansion.id}`, {
      title: expansionTitle(expansion.name, id),
      description: `Pokemon TCG Pocket ${expansion.name} (${id}) cards used in live decks and the current deck meta.`,
      canonical: `https://pocketdecks.top/expansion-list/${expansion.id}/`,
    }];
  })
);
const ROUTE_META = { ...buildRouteMeta(LATEST_EXPANSION), ...expansionRouteMeta };


const ROUTE_READY_ROUTES = new Set(PRERENDER_ROUTES.filter((route) => pageRouteFor(route).ready));

const buildJaRouteMeta = (latest) => ({
  "/": {
    title: "ポケポケ 最強デッキ＆ティアリスト | Top Pocket Decks",
    description: latest
      ? `${latest.name}の最強デッキとティアリストを大会結果から集計しています。デッキランキング、勝率、相性を確認できます。`
      : "大会結果から集計したポケモンカードゲーム ポケットの最強デッキとティアリストです。デッキランキング、勝率、相性を確認できます。",
  },
  "/tier-list": {
    title: latest
      ? `ポケポケ ティアリスト ${latest.name} 最強デッキ | Top Pocket Decks`
      : "ポケポケ ティアリスト 最強デッキ一覧 | Top Pocket Decks",
    description: latest
      ? `${latest.name}のデッキを大会データをもとにパワースコア順にランク付けし、週4回更新しています。各デッキのティア、勝率、相性を確認できます。`
      : "大会データをもとに全アーキタイプをパワースコア順にランク付けし、週4回更新しています。各デッキのティア、勝率、相性を確認できます。",
  },
  "/cards-list": {
    title: "ポケポケ カード ティアリスト 最強カード | Top Pocket Decks",
    description: "実際に勝てるポケモンカードゲーム ポケットのカードをランキング形式で紹介します。大会のデッキリストからスコアを算出しています。",
  },
  "/expansion-list": {
    title: "ポケポケ 拡張パック一覧と収録カード | Top Pocket Decks",
    description: "ポケモンカードゲーム ポケットの全拡張パックをカード枚数と環境への影響つきでまとめています。最強の遺伝子から収録しています。",
  },
  "/statistics": {
    title: "ポケポケ 環境統計とメタ推移 | Top Pocket Decks",
    description: "大会結果から集計したポケモンカードゲーム ポケットのメタシェア、週ごとのデッキ順位変動、相性データを掲載しています。",
  },
  "/deck": {
    title: "ポケポケ デッキ一覧とデッキレシピ | Top Pocket Decks",
    description: "ランク付けされたポケモンカードゲーム ポケットのデッキを一覧で紹介します。デッキリスト、相性、勝率をデッキごとに確認できます。",
  },
  "/compare": {
    title: "ポケポケ デッキ比較 勝率とデッキリスト | Top Pocket Decks",
    description: "2つのポケモンカードゲーム ポケットのデッキを並べて、パワースコア、ティア、メタシェア、相性、デッキリストの違いを比較できます。",
  },
  "/about": {
    title: "Top Pocket Decksについて 集計方法とデータ | Top Pocket Decks",
    description: "Top Pocket DecksがLimitlessの大会データからポケモンカードゲーム ポケットのデッキをどうランク付けしているかを説明します。",
  },
  "/premium": {
    title: "サポーターになる | Top Pocket Decks",
    description: "月1ポンドのKo-fiチップでTop Pocket Decksを支援できます。サポーターは広告なし、10日間とC1以降の集計、デッキフィルター、最大100デッキを利用できます。",
  },
  "/privacy": {
    title: "プライバシーポリシー | Top Pocket Decks",
    description: "Top Pocket Decksにおけるアクセス解析、広告、アカウントデータの取り扱いについて説明します。",
  },
});

const JA_ROUTE_META = buildJaRouteMeta(LATEST_EXPANSION);

const jaExpansionMeta = Object.fromEntries(
  EXPANSIONS.filter((expansion) => isListedExpansion(expansion)).map((expansion) => [
    `/expansion-list/${expansion.id}`,
    {
      title: `ポケポケ ${expansion.name} (${expansionCode(expansion.id)}) カードとデッキ | Top Pocket Decks`,
      description: `${expansion.name} (${expansionCode(expansion.id)})のカードと、現在の大会デッキでの採用状況を確認できます。`,
    },
  ])
);
const JA_ROUTE_META_WITH_EXPANSIONS = { ...JA_ROUTE_META, ...jaExpansionMeta };

const urlFor = (locale, route) => localizedUrl(SITE_URL, locale, route);

const EXPANSION_INDEX = expansionIndexPolicy(EXPANSIONS, BEST_DECKS);

const alternatesFor = (route) => [
  ...ROUTE_LOCALES.map((locale) => ({ hreflang: locale, href: urlFor(locale, route) })),
  { hreflang: "x-default", href: urlFor(DEFAULT_LOCALE, route) },
];

const EN_EXPANSION_COPY = require("../src/locales/en_translation.json").expansionPage;
const JA_EXPANSION_COPY = require("../src/locales/ja_translation.json").expansionPage;

const expansionBreadcrumb = (locale, route, expansion) => {
  const translated = locale !== DEFAULT_LOCALE;
  const copy = translated ? JA_EXPANSION_COPY : EN_EXPANSION_COPY;
  const homeLabel = translated ? JA_EXPANSION_COPY.home ?? JA_HOME_LABEL : EN_EXPANSION_COPY.home;
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: homeLabel, item: localizedUrl(SITE_URL, locale, "/") },
      { "@type": "ListItem", position: 2, name: copy.expansions, item: localizedUrl(SITE_URL, locale, "/expansion-list") },
      { "@type": "ListItem", position: 3, name: expansion.name, item: urlFor(locale, route) },
    ],
  };
};

const localeJsonLd = (locale, route) => {
  const expansionMatch = route.match(/^\/expansion-list\/([^/]+)$/);
  if (expansionMatch) {
    const expansion = EXPANSIONS.find((entry) => entry.id === expansionMatch[1]);
    return expansionBreadcrumb(locale, route, expansion);
  }
  const base = ROUTE_META[route].jsonLd;
  if (locale === DEFAULT_LOCALE) return base;
  return route === "/"
    ? { ...base, url: urlFor(locale, route), inLanguage: locale }
    : undefined;
};

const localeMetaFor = (locale, route) => {
  const base = ROUTE_META[route];
  const translated = locale === DEFAULT_LOCALE ? undefined : JA_ROUTE_META_WITH_EXPANSIONS[route];
  const expansionMatch = route.match(/^\/expansion-list\/([^/]+)$/);
  const robots = expansionMatch
    ? `${EXPANSION_INDEX.isIndexable(expansionMatch[1]) ? "index" : "noindex"}, follow`
    : undefined;
  const title = translated?.title ?? base.title;
  const description = translated?.description ?? base.description;
  const canonical = urlFor(locale, route);
  const image = `${SITE_URL}/og-image.webp`;
  return {
    title,
    description,
    canonical,
    robots,
    lang: locale,
    alternates: alternatesFor(route),
    jsonLd: localeJsonLd(locale, route),
    metas: [
      '<meta property="og:type" content="website" />',
      `<meta property="og:title" content="${escapeXml(title)}" />`,
      `<meta property="og:description" content="${escapeXml(description)}" />`,
      `<meta property="og:image" content="${escapeXml(image)}" />`,
      `<meta property="og:url" content="${escapeXml(canonical)}" />`,
      '<meta name="twitter:card" content="summary_large_image" />',
      `<meta name="twitter:title" content="${escapeXml(title)}" />`,
      `<meta name="twitter:description" content="${escapeXml(description)}" />`,
      `<meta name="twitter:image" content="${escapeXml(image)}" />`,
    ],
  };
};

const NOT_FOUND_ROUTE = "/404";
const NOT_FOUND_META = {
  title: "Page not found | Top Pocket Decks",
  description: "That page is not on Top Pocket Decks. Head back to the Pokemon TCG Pocket tier list for the current deck rankings.",
  robots: "noindex",
};

const captureAfterRouteReady = async (page, route, capture) => {
  if (pageRouteFor(route)?.ready) {
    await waitForRouteReady(page);
  }
  return capture();
};

const main = async () => {
  const indexPath = path.join(DIST_DIR, "index.html");
  if (!fs.existsSync(indexPath)) {
    console.error(`No index.html in ${DIST_DIR}; run \`yarn build\` first.`);
    process.exit(1);
  }
  const template = readTemplate(fs.readFileSync(indexPath, "utf8"));
  fs.writeFileSync(
    path.join(DIST_DIR, "app-shell.html"),
    stampHead(template.html, { robots: "noindex", lang: DEFAULT_LOCALE })
  );
  const server = await startServer(DIST_DIR, template.html);
  const browser = await launchBrowser();
  const pageErrors = [];
  const contexts = [];
  const jobs = ROUTE_LOCALES.flatMap((locale) =>
    ROUTES.map((route) => ({ locale, route, url: localeRoute(locale, route) }))
  );
  try {
    const lanes = await Promise.all(
      Array.from({ length: Math.min(4, jobs.length) }, async () => {
        const context = await browser.createBrowserContext();
        contexts.push(context);
        return createPrerenderPage(context, pageErrors);
      })
    );
    await mapWithConcurrency(jobs, lanes.length, async ({ locale, route, url }, lane) => {
      const page = lanes[lane];
      await page.setExtraHTTPHeaders({
        "Accept-Language": locale === DEFAULT_LOCALE ? "en-GB,en;q=0.9" : `${locale},${locale}-JP;q=0.9`,
      });
      await openDocument(page, url);
      const html = await captureAfterRouteReady(page, route, async () => {
        if (pageRouteFor(route)?.deckLinks) {
          await page.waitForFunction(
            () =>
              document.querySelectorAll('a[href^="/deck/"], a[href^="/ja/deck/"]')
                .length > 10,
            { timeout: 20_000 }
          );
        }
        return captureDocument(page, template);
      });
      const meta = localeMetaFor(locale, route);
      const outFile =
        url === "/"
          ? path.join(DIST_DIR, "index.html")
          : path.join(DIST_DIR, url.slice(1), "index.html");
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, stampHead(html, meta));
      console.log(`Prerendered ${url}`);
    });

    const page = lanes[0];
    await page.setExtraHTTPHeaders({ "Accept-Language": "en-GB,en;q=0.9" });
    await openDocument(page, NOT_FOUND_ROUTE);
    await waitForRouteReady(page);
    const notFoundHtml = await captureDocument(page, template);
    fs.writeFileSync(
      path.join(DIST_DIR, "404.html"),
      stampHead(notFoundHtml, { ...NOT_FOUND_META, lang: DEFAULT_LOCALE })
    );
  } finally {
    await Promise.allSettled(contexts.map((context) => context.close()));
    await browser.close().finally(() => server.close());
  }

  if (pageErrors.length > 0) {
    console.error(`Page errors during prerender:\n${pageErrors.join("\n")}`);
    process.exit(1);
  }
  console.log(`Prerendered ${ROUTES.length * ROUTE_LOCALES.length} routes into ${DIST_DIR}`);
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { alternatesFor, buildJaRouteMeta, buildRouteMeta, captureAfterRouteReady, DEFAULT_LOCALE, JA_ROUTE_META, localeMetaFor, NOT_FOUND_META, resetPrerenderAppState, resetPrerenderTheme, ROUTE_READY_ROUTES, ROUTE_META, ROUTES };
