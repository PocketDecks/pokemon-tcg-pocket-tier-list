const preload = (href) => `<head><link rel="preload" as="image" href="${href}" /></head>`;
const page2 = (title, robots, h1, canonical) => `<title>${title}</title><meta name="description" content="${title} cards"><meta name="robots" content="${robots}"><h1>${h1}</h1><link rel="canonical" href="${canonical}"><script type="application/ld+json">{"@type":"BreadcrumbList"}</script>`;
const page = (title, robots, h1, canonical) => `<title>${title}</title><meta name="description" content="${title} cards"><meta name="robots" content="${robots}"><h1>${h1}</h1><link rel="canonical" href="${canonical}">`;
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  findBakedAppState,
  findSlashlessInternalLinks,
  findOpenGraphIssues,
  findCanonicalIssues,
  findShellPageIssues,
  findTitleCountIssues,
  findDeckImagePreloadIssues,
  findEmptyDeckRoots,
  findEmptyStyledTags,
  findExpansionListIssues,
  findExpansionPageIssues,
  findExternalScripts,
  findLoopbackRefs,
  findMissingCardThumbs,
  findMissingDeckThumbs,
  findMissingLiveDeckPages,
  findUncapturedDeckStyles,
  loadDecks,
  findModulepreloadDrift,
} = require("../verify-dist-html");
const { archiveOnlyHubs } = require("../verify-dist-html/hubs");
const { localeMetaFor } = require("../prerender-routes");
const { stampHead } = require("../meta-stamp");
const { makeDist } = require("./verify-dist-html-fixtures");

void test("flags internal anchors without a trailing slash", () => {
  const dir = makeDist({
    "index.html": '<a href="/tier-list"><a href="/deck/x&amp;y?window=30d"><a href="https://pocketdecks.top/about"><a href="/tier-list/"><a href="/robots.txt"><a href="https://example.com/a"><a href="#main">',
  });
  assert.deepStrictEqual(findSlashlessInternalLinks(dir), [
    "index.html: /tier-list",
    "index.html: /deck/x&y?window=30d",
    "index.html: https://pocketdecks.top/about",
  ]);
});

void test("passes slashed internal anchors", () => {
  const dir = makeDist({
    "index.html": '<a href="/tier-list/"><a href="/deck/x/?window=30d"><a href="https://pocketdecks.top/about/"><a href="/robots.txt"><a href="https://example.com/a"><a href="#main">',
  });
  assert.deepStrictEqual(findSlashlessInternalLinks(dir), []);
});

void test("the route metadata producer passes the built HTML Open Graph gate", () => {
  const template = '<!doctype html><html><head><title>Home</title><meta property="og:site_name" content="Top Pocket Decks"><meta property="og:type" content="article"><meta property="og:title" content="Home"><meta property="og:url" content="https://pocketdecks.top"><meta property="og:image" content="/og-image.webp"></head><body></body></html>';
  const routeMeta = localeMetaFor("ja", "/cards-list");
  const html = stampHead(template, routeMeta);
  const dir = makeDist({ "ja/cards-list/index.html": html });
  assert.equal((html.match(/property="og:type"/g) ?? []).length, 1);
  assert.ok(html.includes('<meta property="og:type" content="website" />'));
  assert.equal((html.match(/property="og:site_name"/g) ?? []).length, 1);
  assert.deepStrictEqual(findOpenGraphIssues(dir), []);
});

void test("flags duplicate Open Graph URLs and titles", () => {
  const dir = makeDist({
    "index.html": '<head><meta property="og:url" content="https://pocketdecks.top/"><meta property="og:url" content="https://pocketdecks.top/"><meta property="og:title" content="A"><meta property="og:title" content="B"><meta property="og:image" content="https://pocketdecks.top/og-image.webp"><meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="https://pocketdecks.top/"></head>',
  });
  assert.deepStrictEqual(findOpenGraphIssues(dir), [
    "index.html: expected at most 1 og:url, found 2",
    "index.html: expected at most 1 og:title, found 2",
  ]);
});

void test("flags an Open Graph URL that differs from the canonical", () => {
  const dir = makeDist({
    "index.html": '<head><meta property="og:url" content="https://pocketdecks.top/other/"><meta property="og:image" content="https://pocketdecks.top/og-image.webp"><meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="https://pocketdecks.top/"></head>',
  });
  assert.deepStrictEqual(findOpenGraphIssues(dir), [
    "index.html: og:url https://pocketdecks.top/other/ differs from canonical https://pocketdecks.top/",
  ]);
});

void test("skips Open Graph URL checks on pages without a canonical", () => {
  const dir = makeDist({
    "app-shell.html": '<head><meta property="og:url" content="https://pocketdecks.top/"><meta property="og:url" content="https://pocketdecks.top/ja/"><meta property="og:title" content="A"><meta property="og:title" content="B"></head>',
    "404.html": '<head><meta property="og:url" content="https://pocketdecks.top/"><meta property="og:url" content="https://pocketdecks.top/404/"><meta property="og:title" content="A"><meta property="og:title" content="B"></head>',
  });
  assert.deepStrictEqual(findOpenGraphIssues(dir), []);
});

const PRELOAD = '<link rel="modulepreload" href="/assets/entry.js" />';

void test("flags every loopback spelling in nested pages", () => {
  const dir = makeDist({
    "index.html": '<link rel="modulepreload" href="http://127.0.0.1:4173/assets/a.js" />',
    "deck/x/index.html": "<p>see http://localhost:4173/about</p>",
  });
  const refs = findLoopbackRefs(dir);
  assert.strictEqual(refs.length, 2);
  assert.ok(refs.some((r) => r.startsWith("index.html: http://127.0.0.1")));
  assert.ok(refs.some((r) => r.startsWith(`deck${path.sep}x${path.sep}index.html: http://localhost`)));
});

void test("passes clean output untouched", () => {
  const dir = makeDist({
    "index.html":
      '<script type="module" src="/assets/index-CISid-uN.js"></script>' +
      '<link rel="canonical" href="https://pocketdecks.top/" />',
  });
  assert.deepStrictEqual(findLoopbackRefs(dir), []);
});

void test("passes deck pages with prerendered roots", () => {
  const dir = makeDist({
    "deck/index.html": '<div id="root"></div>',
    "deck/x/index.html": '<div id="root"><main>Deck list</main></div>',
  });
  assert.deepStrictEqual(findEmptyDeckRoots(dir), []);
});

void test("flags deck pages with empty roots", () => {
  const dir = makeDist({
    "deck/x/index.html": '<div id="root"></div>',
  });
  assert.deepStrictEqual(findEmptyDeckRoots(dir), [
    path.join("deck", "x", "index.html"),
  ]);
});

void test("flags deck pages without captured styled-components CSS", () => {
  const dir = makeDist({
    "deck/x/index.html": '<div id="root"><main>Deck list</main></div>',
    "deck/y/index.html": '<style data-styled="active"></style><div id="root"><main>Deck</main></div>',
    "deck/z/index.html": '<style data-styled="active">.a{color:red}</style><div id="root"><main>Deck</main></div>',
  });
  assert.deepStrictEqual(findUncapturedDeckStyles(dir), [
    path.join("deck", "x", "index.html"),
    path.join("deck", "y", "index.html"),
  ]);
});

void test("passes a deck page with exactly one canonical of its own", () => {
  const dir = makeDist({
    "deck/x/index.html": '<link rel="canonical" href="https://pocketdecks.top/deck/x/">',
    "deck/a&b/index.html": '<link rel="canonical" href="https://pocketdecks.top/deck/a&amp;b/">',
    "deck/team-rocket's/index.html": '<link rel="canonical" href="https://pocketdecks.top/deck/team-rocket&apos;s/">',
  });
  assert.deepStrictEqual(findCanonicalIssues(dir), []);
});

void test("flags a deck page with no canonical or a second one", () => {
  const dir = makeDist({
    "deck/x/index.html": "<head></head>",
    "deck/y/index.html":
      '<link rel="canonical" href="https://pocketdecks.top/deck/y/">' +
      '<link rel="canonical" href="https://pocketdecks.top/">',
  });
  assert.deepStrictEqual(findCanonicalIssues(dir), [
    `${path.join("deck", "x", "index.html")}: expected 1 canonical, found 0`,
    `${path.join("deck", "y", "index.html")}: expected 1 canonical, found 2`,
  ]);
});

void test("flags a deck page whose canonical is not its own", () => {
  const dir = makeDist({
    "deck/x/index.html": '<link rel="canonical" href="https://pocketdecks.top/">',
  });
  assert.deepStrictEqual(findCanonicalIssues(dir), [
    `${path.join("deck", "x", "index.html")}: canonical https://pocketdecks.top/ is not https://pocketdecks.top/deck/x/`,
  ]);
});

void test("passes HTML with non-empty styled-components CSS", () => {
  const dir = makeDist({
    "index.html": '<style data-styled="active">.title{color:red}</style>',
  });
  assert.deepStrictEqual(findEmptyStyledTags(dir), []);
});

void test("flags empty styled-components CSS in nested pages", () => {
  const dir = makeDist({
    "index.html": '<style data-styled="active"></style>',
    "deck/x/index.html": '<style data-styled="active">\n  </style>',
  });
  const offenders = findEmptyStyledTags(dir);
  assert.strictEqual(offenders.length, 2);
  assert.ok(offenders.includes("index.html"));
  assert.ok(offenders.includes(`deck${path.sep}x${path.sep}index.html`));
});

void test("passes routes whose modulepreload set matches the template", () => {
  const dir = makeDist({
    "index.html": `<head>${PRELOAD}</head>`,
    "deck/x/index.html": `<head>${PRELOAD}</head>`,
    "tier-list/index.html": `<head>${PRELOAD}</head>`,
  });
  assert.deepStrictEqual(findModulepreloadDrift(dir), []);
});

void test("flags a route carrying a modulepreload the template never shipped", () => {
  const dir = makeDist({
    "index.html": `<head>${PRELOAD}</head>`,
    "deck/x/index.html": `<head>${PRELOAD}</head>`,
    "tier-list/index.html":
      `<head>${PRELOAD}<link rel="modulepreload" href="/assets/lazy.js" /></head>`,
  });
  assert.deepStrictEqual(findModulepreloadDrift(dir), [
    path.join("tier-list", "index.html") + ": /assets/entry.js, /assets/lazy.js",
  ]);
});

void test("flags a route missing a template modulepreload", () => {
  const dir = makeDist({
    "deck/x/index.html": `<head>${PRELOAD}</head>`,
    "about/index.html": "<head></head>",
  });
  assert.deepStrictEqual(findModulepreloadDrift(dir), [
    path.join("about", "index.html") + ": ",
  ]);
});

void test("passes relative and site-host scripts", () => {
  const dir = makeDist({
    "index.html":
      '<script type="module" src="/assets/app.js"></script>' +
      '<script src="https://pocketdecks.top/analytics.js"></script>',
  });
  assert.deepStrictEqual(findExternalScripts(dir), []);
});

void test("flags a script pointing at another host", () => {
  const dir = makeDist({
    "index.html":
      '<script src="https://cdn.example.com/a.js"></script>' +
      '<script src="//tracker.example.net/b.js"></script>' +
      '<script type="module" src="/assets/app.js"></script>',
    "deck/x/index.html": '<script src="https://pocketdecks.top/ok.js"></script>',
  });
  assert.deepStrictEqual(findExternalScripts(dir), [
    "index.html: https://cdn.example.com/a.js",
    "index.html: //tracker.example.net/b.js",
  ]);
});

const THUMB_DECKS = [
  { name: "mega-lucario-ex-b3-081" },
  { name: "mega-altaria-ex-b1-102&espeon-b3a-020" },
];

void test("passes when every deck icon id has a thumbnail", () => {
  const dir = makeDist({
    "thumbs/v3/b3-081-96.webp": "x",
    "thumbs/v3/b3-081-183.webp": "x",
    "thumbs/v3/b1-102-96.webp": "x",
    "thumbs/v3/b1-102-183.webp": "x",
    "thumbs/v3/b3a-020-96.webp": "x",
    "thumbs/v3/b3a-020-183.webp": "x",
  });
  assert.deepStrictEqual(findMissingDeckThumbs(dir, THUMB_DECKS), []);
});

void test("flags a deck icon id with no thumbnail", () => {
  const dir = makeDist({
    "thumbs/v3/b3-081-96.webp": "x",
    "thumbs/v3/b3-081-183.webp": "x",
    "thumbs/v3/b1-102-96.webp": "x",
    "thumbs/v3/b1-102-183.webp": "x",
  });
  assert.deepStrictEqual(findMissingDeckThumbs(dir, THUMB_DECKS), ["b3a-020-96", "b3a-020-183"]);
});

void test("flags a deck name without a card id without inventing a missing thumbnail", () => {
  const dir = makeDist({ "thumbs/v3/b3-081-96.webp": "x" });
  assert.deepStrictEqual(findMissingDeckThumbs(dir, [{ name: "Malformed" }]), []);
});

void test("reports missing deck data clearly", () => {
  assert.throws(
    () => loadDecks(path.join(os.tmpdir(), "missing-deck-data")),
    /Unable to load deck data from .*best-decks\.json/
  );
});

void test("flags live app state baked into the html tag", () => {
  const dir = makeDist({
    "index.html": '<html lang="en" data-consent-pending="" data-app-visible="true"><body></body></html>',
    "about/index.html": '<html lang="en" data-consent-pending><body></body></html>',
    "privacy/index.html": '<html lang="en"><body></body></html>',
  });
  assert.deepStrictEqual(findBakedAppState(dir).sort(), [
    `about${path.sep}index.html: data-consent-pending`,
    "index.html: data-app-visible",
    "index.html: data-consent-pending",
  ]);
});

void test("ignores the consent attribute outside the html tag", () => {
  const dir = makeDist({
    "index.html": '<html lang="en"><head><script>root.setAttribute("data-consent-pending","")</script></head></html>',
  });
  assert.deepStrictEqual(findBakedAppState(dir), []);
});

const IMAGE_PRELOAD =
  '<link rel="preload" as="image" imagesrcset="/thumbs/v3/cards/b1-184-120.webp?v=3 120w, /thumbs/v3/cards/b1-184-240.webp?v=3 240w" imagesizes="240px" fetchpriority="high" />';
const CARD_THUMBS = {
  "thumbs/v3/cards/b1-184-120.webp": "x",
  "thumbs/v3/cards/b1-184-240.webp": "x",
};

void test("passes a deck page with one image preload built into dist/thumbs", () => {
  const dir = makeDist({
    "deck/x/index.html": `<head>${IMAGE_PRELOAD}</head>`,
    ...CARD_THUMBS,
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(dir), []);
});

void test("flags a deck page without exactly one image preload", () => {
  const dir = makeDist({
    "deck/x/index.html": "<head></head>",
    "deck/y/index.html": `<head>${IMAGE_PRELOAD}${IMAGE_PRELOAD}</head>`,
    ...CARD_THUMBS,
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(dir), [
    `deck${path.sep}x${path.sep}index.html: expected 1 image preload, found 0`,
    `deck${path.sep}y${path.sep}index.html: expected 1 image preload, found 2`,
  ]);
});

void test("skips archetype hub pages, which carry no lead-card image preload", () => {
  const dir = makeDist({
    "deck/x/index.html": `<head>${IMAGE_PRELOAD}</head>`,
    "deck/umbreon/index.html": "<head></head>",
    "ja/deck/umbreon/index.html": "<head></head>",
    ...CARD_THUMBS,
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(dir, new Set(["umbreon"])), []);
});

void test("a live deck that shares a slug with an archive hub still gets its image preload checked", () => {
  const archive = [{ hub: "umbreon" }, { hub: "eevee" }];
  const decks = [{ name: "umbreon" }];
  assert.deepStrictEqual(archiveOnlyHubs(archive, decks), ["eevee"]);
  const dir = makeDist({
    "deck/umbreon/index.html": "<head></head>",
    "deck/eevee/index.html": "<head></head>",
    ...CARD_THUMBS,
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(dir, new Set(archiveOnlyHubs(archive, decks))), [
    `deck${path.sep}umbreon${path.sep}index.html: expected 1 image preload, found 0`,
  ]);
});

void test("flags an image preload that points at a file missing from dist/thumbs", () => {
  const dir = makeDist({
    "deck/x/index.html": `<head>${IMAGE_PRELOAD}</head>`,
    "thumbs/v3/cards/b1-184-240.webp": "x",
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(dir), [
    `deck${path.sep}x${path.sep}index.html: /thumbs/v3/cards/b1-184-120.webp is not built`,
  ]);
});

void test("flags an image preload outside /thumbs/", () => {
  const dir = makeDist({
    "deck/x/index.html": '<head><link rel="preload" as="image" imagesrcset="https://raw.githubusercontent.com/a/b1/184.webp 240w" /></head>',
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(dir), [
    `deck${path.sep}x${path.sep}index.html: https://raw.githubusercontent.com/a/b1/184.webp is outside /thumbs/`,
  ]);
});

void test("checks the href of an image preload that has no imagesrcset", () => {
  const built = makeDist({
    "deck/x/index.html": preload("/thumbs/v3/cards/b1-184-240.webp?v=3"),
    "thumbs/v3/cards/b1-184-240.webp": "x",
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(built), []);

  const missing = makeDist({
    "deck/x/index.html": preload("/thumbs/v3/cards/b1-184-240.webp?v=3"),
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(missing), [
    `deck${path.sep}x${path.sep}index.html: /thumbs/v3/cards/b1-184-240.webp is not built`,
  ]);

  const outside = makeDist({
    "deck/x/index.html": preload("https://raw.githubusercontent.com/a/b1/184.webp"),
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(outside), [
    `deck${path.sep}x${path.sep}index.html: https://raw.githubusercontent.com/a/b1/184.webp is outside /thumbs/`,
  ]);
});

void test("flags an image preload with neither href nor imagesrcset", () => {
  const dir = makeDist({
    "deck/x/index.html": '<head><link rel="preload" as="image" /></head>',
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(dir), [
    `deck${path.sep}x${path.sep}index.html: image preload has no href or imagesrcset`,
  ]);
});

void test("flags a deck card without a built card thumbnail", () => {
  const decks = [{ name: "mega-lucario-ex-b3-081", lists: [{ cards: ["2:b1-184", "1:pa-007"] }] }];
  const dir = makeDist({
    ...CARD_THUMBS,
    "thumbs/v3/cards/pa-007-120.webp": "x",
  });
  assert.deepStrictEqual(findMissingCardThumbs(dir, decks), ["pa-007-240"]);
});

void test("passes every prerendered page with a canonical equal to its own URL", () => {
  const dir = makeDist({
    "index.html": '<link rel="canonical" href="https://pocketdecks.top/">',
    "tier-list/index.html": '<link rel="canonical" href="https://pocketdecks.top/tier-list/">',
    "deck/index.html": '<link rel="canonical" href="https://pocketdecks.top/deck/">',
  });
  assert.deepStrictEqual(findCanonicalIssues(dir), []);
});

void test("flags a prerendered route whose canonical points at the home page", () => {
  const dir = makeDist({
    "statistics/index.html": '<link rel="canonical" href="https://pocketdecks.top/">',
  });
  assert.deepStrictEqual(findCanonicalIssues(dir), [
    `${path.join("statistics", "index.html")}: canonical https://pocketdecks.top/ is not https://pocketdecks.top/statistics/`,
  ]);
});

void test("passes a noindex 404 page and app shell without a canonical", () => {
  const dir = makeDist({
    "404.html": '<meta name="robots" content="noindex">',
    "app-shell.html": '<meta name="robots" content="noindex">',
  });
  assert.deepStrictEqual(findShellPageIssues(dir), []);
});

void test("flags a 404 page that is indexable or declares a canonical, and a missing app shell", () => {
  const dir = makeDist({
    "404.html":
      '<meta name="robots" content="index, follow"><link rel="canonical" href="https://pocketdecks.top/">',
  });
  assert.deepStrictEqual(findShellPageIssues(dir), [
    "404.html: no noindex robots meta",
    "404.html: has a canonical",
    "app-shell.html: missing",
  ]);
});

void test("flags a locale deck page with an empty root", () => {
  const dir = makeDist({
    "deck/x/index.html": '<div id="root"><main>Deck list</main></div>',
    "ja/deck/x/index.html": '<div id="root"></div>',
  });
  assert.deepStrictEqual(findEmptyDeckRoots(dir), [
    path.join("ja", "deck", "x", "index.html"),
  ]);
});

void test("flags a locale deck page without captured styled-components CSS", () => {
  const dir = makeDist({
    "deck/x/index.html": '<style data-styled="active">.a{color:red}</style><div id="root"><main>Deck</main></div>',
    "ja/deck/x/index.html": '<div id="root"><main>Deck</main></div>',
  });
  assert.deepStrictEqual(findUncapturedDeckStyles(dir), [
    path.join("ja", "deck", "x", "index.html"),
  ]);
});

void test("flags a locale deck page without exactly one image preload", () => {
  const dir = makeDist({
    "deck/x/index.html": `<head>${IMAGE_PRELOAD}</head>`,
    "ja/deck/x/index.html": "<head></head>",
    ...CARD_THUMBS,
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(dir), [
    `ja${path.sep}deck${path.sep}x${path.sep}index.html: expected 1 image preload, found 0`,
  ]);
});

void test("findExpansionListIssues needs the newest set and rejects deluxe packs", () => {
  const list = [
    { id: "b4a", name: "Team Rocket's Ambition", release_date: "2026-08-27", packs: [{ id: "b4a-booster", image: "https://example.test/packs/b4a-booster.webp" }] },
    { id: "b4b", name: "Deluxe Pack: Mega", release_date: "2026-09-30", packs: [{ id: "b4b-booster", image: "https://example.test/packs/b4b-booster.webp" }] },
  ];
  const enToggle = '<button type="button" aria-pressed="true">Expansions</button><button type="button" aria-pressed="false">Packs</button>';
  const jaToggle = '<button type="button" aria-pressed="true">拡張パック</button><button type="button" aria-pressed="false">ブースターパック</button>';
  const jaPage = `${jaToggle}<img src="https://example.test/packs/b4a-booster.webp">`;
  const good = makeDist({
    "expansion-list/index.html": `${enToggle}<img src="https://example.test/packs/b4a-booster.webp">`,
    "ja/expansion-list/index.html": jaPage,
  });
  const missing = makeDist({
    "expansion-list/index.html": `${enToggle}<div></div>`,
    "ja/expansion-list/index.html": jaPage,
  });
  const dataSrc = makeDist({
    "expansion-list/index.html": `${enToggle}<img data-src="https://example.test/packs/b4a-booster.webp">`,
    "ja/expansion-list/index.html": jaPage,
  });
  const deluxe = makeDist({
    "expansion-list/index.html": `${enToggle}<img src="https://example.test/packs/b4a-booster.webp"><img src="https://example.test/packs/b4b-booster.webp">`,
    "ja/expansion-list/index.html": jaPage,
  });
  assert.deepEqual(findExpansionListIssues(good, list), []);
  assert.deepEqual(findExpansionListIssues(missing, list), [
    "expansion-list/index.html: missing the newest set /packs/b4a-",
  ]);
  assert.deepEqual(findExpansionListIssues(dataSrc, list), [
    "expansion-list/index.html: missing the newest set /packs/b4a-",
  ]);
  assert.deepEqual(findExpansionListIssues(deluxe, list), [
    "expansion-list/index.html: deluxe pack /packs/b4b- is listed",
  ]);
});

void test("findExpansionListIssues checks the newest scored expansion", () => {
  const list = [
    { id: "b4a", name: "Team Rocket's Ambition", release_date: "2026-08-27", packs: [{ id: "b4a-booster", image: "https://example.test/packs/b4a-booster.webp" }] },
    { id: "c2", name: "Legend of the Silver Ocean", release_date: "2026-12-16", packs: [{ id: "c2-booster", image: "https://example.test/packs/c2-booster.webp" }] },
  ];
  const scores = [{ name: "1 Card B4a 001" }];
  const enToggle = '<button type="button" aria-pressed="true">Expansions</button><button type="button" aria-pressed="false">Packs</button>';
  const jaToggle = '<button type="button" aria-pressed="true">拡張パック</button><button type="button" aria-pressed="false">ブースターパック</button>';
  const b4a = '<img src="https://example.test/packs/b4a-booster.webp">';
  const c2 = '<img src="https://example.test/packs/c2-booster.webp">';
  const good = makeDist({
    "expansion-list/index.html": `${enToggle}${b4a}`,
    "ja/expansion-list/index.html": `${jaToggle}${b4a}`,
  });
  const unscoredOnly = makeDist({
    "expansion-list/index.html": `${enToggle}${c2}`,
    "ja/expansion-list/index.html": `${jaToggle}${c2}`,
  });
  assert.deepEqual(findExpansionListIssues(good, list, scores), []);
  assert.deepEqual(findExpansionListIssues(unscoredOnly, list, scores), [
    "expansion-list/index.html: missing the newest set /packs/b4a-",
  ]);
});

void test("findExpansionListIssues requires the Expansions option pressed on both list pages", () => {
  const list = [
    { id: "b4a", name: "Team Rocket's Ambition", release_date: "2026-08-27", packs: [{ id: "b4a-booster", image: "https://example.test/packs/b4a-booster.webp" }] },
  ];
  const img = '<img src="https://example.test/packs/b4a-booster.webp">';
  const packsDefault = '<button type="button" aria-pressed="false">Expansions</button><button type="button" aria-pressed="true">Packs</button>';
  const jaPacksDefault = '<button type="button" aria-pressed="false">拡張パック</button><button type="button" aria-pressed="true">ブースターパック</button>';
  const enToggle = '<button type="button" aria-pressed="true">Expansions</button><button type="button" aria-pressed="false">Packs</button>';
  const jaToggle = '<button type="button" aria-pressed="true">拡張パック</button><button type="button" aria-pressed="false">ブースターパック</button>';
  const enPackDefault = makeDist({
    "expansion-list/index.html": `${packsDefault}${img}`,
    "ja/expansion-list/index.html": `${jaToggle}${img}`,
  });
  const jaPackDefault = makeDist({
    "expansion-list/index.html": `${enToggle}${img}`,
    "ja/expansion-list/index.html": `${jaPacksDefault}${img}`,
  });
  assert.deepEqual(findExpansionListIssues(enPackDefault, list), [
    "expansion-list/index.html: the Expansions option is not pressed by default",
  ]);
  assert.deepEqual(findExpansionListIssues(jaPackDefault, list), [
    "ja/expansion-list/index.html: the Expansions option is not pressed by default",
  ]);
});

void test("findExpansionListIssues rejects a tile that links to a pack filter on either list page", () => {
  const list = [
    { id: "b4a", name: "Team Rocket's Ambition", release_date: "2026-08-27", packs: [{ id: "b4a-booster", image: "https://example.test/packs/b4a-booster.webp" }] },
  ];
  const img = '<img src="https://example.test/packs/b4a-booster.webp">';
  const enToggle = '<button type="button" aria-pressed="true">Expansions</button><button type="button" aria-pressed="false">Packs</button>';
  const jaToggle = '<button type="button" aria-pressed="true">拡張パック</button><button type="button" aria-pressed="false">ブースターパック</button>';
  const enLinked = makeDist({
    "expansion-list/index.html": `${enToggle}<a href="/expansion-list/b4a?pack=booster">x</a>${img}`,
    "ja/expansion-list/index.html": `${jaToggle}${img}`,
  });
  const jaLinked = makeDist({
    "expansion-list/index.html": `${enToggle}${img}`,
    "ja/expansion-list/index.html": `${jaToggle}<a href="/ja/expansion-list/b4a?pack=booster">x</a>${img}`,
  });
  assert.deepEqual(findExpansionListIssues(enLinked, list), [
    "expansion-list/index.html: a tile links to a pack filter",
  ]);
  assert.deepEqual(findExpansionListIssues(jaLinked, list), [
    "ja/expansion-list/index.html: a tile links to a pack filter",
  ]);
});

void test("expansion page verification requires every listed page and its robots policy", () => {
  const pages = {
    "expansion-list/c1/index.html": page2("Dual Fusion", "index, follow", "Dual Fusion (C1)", "https://pocketdecks.top/expansion-list/c1/"),
    "ja/expansion-list/c1/index.html": page2("デュアルフュージョン", "index, follow", "デュアルフュージョン (C1)", "https://pocketdecks.top/ja/expansion-list/c1/"),
    "expansion-list/b4a/index.html": page2("Team Rocket's Ambition", "noindex, follow", "Team Rocket's Ambition (B4a)", "https://pocketdecks.top/expansion-list/b4a/"),
    "ja/expansion-list/b4a/index.html": page2("ロケット団の栄光", "noindex, follow", "ロケット団の栄光 (B4a)", "https://pocketdecks.top/ja/expansion-list/b4a/"),
    "expansion-list/a1/index.html": page2("Genetic Apex", "noindex, follow", "Genetic Apex (A1)", "https://pocketdecks.top/expansion-list/a1/"),
    "ja/expansion-list/a1/index.html": page2("最強の遺伝子", "noindex, follow", "最強の遺伝子 (A1)", "https://pocketdecks.top/ja/expansion-list/a1/"),
  };
  const dir = makeDist(pages);
  const expansions = [
    { id: "a1", release_date: "2024-01-01" },
    { id: "b4a", release_date: "2026-08-27" },
    { id: "c1", release_date: "2026-10-29" },
  ];
  const decks = [{ lists: [{ cards: ["1:a1-001", "1:b4a-001", "1:c1-001", "1:c1-002", "1:c1-003", "1:c1-004", "1:c1-005"] }] }];
  assert.deepStrictEqual(findExpansionPageIssues(dir, expansions, decks), []);
  const withoutJaC1 = { ...pages };
  delete withoutJaC1["ja/expansion-list/c1/index.html"];
  assert.ok(
    findExpansionPageIssues(makeDist(withoutJaC1), expansions, decks).includes("ja/expansion-list/c1/index.html: missing")
  );
  const b4aIndexed = {
    ...pages,
    "expansion-list/b4a/index.html": page2("Team Rocket's Ambition", "index, follow", "Team Rocket's Ambition (B4a)", "https://pocketdecks.top/expansion-list/b4a/"),
  };
  assert.ok(
    findExpansionPageIssues(makeDist(b4aIndexed), expansions, decks).includes(
      "expansion-list/b4a/index.html: robots index, follow is not noindex, follow"
    )
  );
});

void test("expansion page verification flags a page without BreadcrumbList structured data", () => {
  const dir = makeDist({
    "expansion-list/c1/index.html": page("Dual Fusion", "index, follow", "Dual Fusion (C1)", "https://pocketdecks.top/expansion-list/c1/"),
  });
  const expansions = [{ id: "c1", release_date: "2026-10-29" }];
  const decks = [{ lists: [{ cards: ["1:c1-001"] }] }];
  assert.ok(findExpansionPageIssues(dir, expansions, decks).some((issue) => issue.includes("expansion-list/c1/index.html") && issue.includes("BreadcrumbList")));
});

void test("flags a built page with two titles and passes a page with one", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "title-count-"));
  fs.mkdirSync(path.join(dir, "deck", "a"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "deck", "a", "index.html"),
    "<!doctype html><html><head><title>A</title><title>B</title></head><body></body></html>"
  );
  fs.writeFileSync(path.join(dir, "index.html"), "<!doctype html><html><head><title>Home</title></head><body></body></html>");
  const issues = findTitleCountIssues(dir);
  assert.equal(issues.length, 1);
  assert.match(issues[0], /deck.a.index\.html: expected 1 title, found 2/);
});

void test(
  "every built page has exactly one title",
  { skip: !fs.existsSync(path.join(__dirname, "..", "..", "dist", "index.html")) && "dist/ is not built" },
  () => {
    assert.deepEqual(findTitleCountIssues(), []);
  }
);

void test("passes when every live deck has a page in both locales", () => {
  const dir = makeDist({
    "deck/garchomp-zz-999/index.html": "<head></head>",
    "ja/deck/garchomp-zz-999/index.html": "<head></head>",
  });
  assert.deepStrictEqual(findMissingLiveDeckPages(dir, [{ name: "garchomp-zz-999", lists: [] }]), []);
});

void test("flags live decks whose pages are missing in either locale", () => {
  const dir = makeDist({
    "deck/garchomp-zz-999/index.html": "<head></head>",
  });
  const decks = [{ name: "garchomp-zz-999", lists: [] }, { name: "mega-altaria-ex-b1-102", lists: [] }];
  assert.deepStrictEqual(findMissingLiveDeckPages(dir, decks), [
    "ja/deck/garchomp-zz-999/index.html: missing",
    "deck/mega-altaria-ex-b1-102/index.html: missing",
    "ja/deck/mega-altaria-ex-b1-102/index.html: missing",
  ]);
});

void test("a deck page without a card id must carry no image preload", () => {
  const dir = makeDist({
    "deck/x/index.html": "<head></head>",
    "deck/y/index.html": `<head>${IMAGE_PRELOAD}</head>`,
    ...CARD_THUMBS,
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(dir, new Set(), new Set(["x", "y"])), [
    `deck${path.sep}y${path.sep}index.html: expected 0 image preloads, found 1`,
  ]);
});

void test("a deck page without a card id passes with no image preload", () => {
  const dir = makeDist({
    "deck/x/index.html": "<head></head>",
    "ja/deck/x/index.html": "<head></head>",
  });
  assert.deepStrictEqual(findDeckImagePreloadIssues(dir, new Set(), new Set(["x"])), []);
});

void test("flags a page whose canonical carries no Open Graph image or Twitter card", () => {
  const dir = makeDist({
    "index.html":
      '<head><meta property="og:title" content="Home"><meta property="og:url" content="https://pocketdecks.top/"><link rel="canonical" href="https://pocketdecks.top/"></head>',
  });
  assert.deepStrictEqual(findOpenGraphIssues(dir), [
    "index.html: expected 1 og:image, found 0",
    "index.html: expected 1 twitter:card, found 0",
  ]);
});

void test("a page with a canonical, one Open Graph image and a Twitter card passes", () => {
  const dir = makeDist({
    "index.html":
      '<head><meta property="og:title" content="Home"><meta property="og:url" content="https://pocketdecks.top/"><meta property="og:image" content="https://pocketdecks.top/og-image.webp"><meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="https://pocketdecks.top/"></head>',
  });
  assert.deepStrictEqual(findOpenGraphIssues(dir), []);
});

void test("ignores Open Graph and Twitter tags that only appear inside an HTML comment", () => {
  const dir = makeDist({
    "index.html":
      '<head><link rel="canonical" href="https://pocketdecks.top/"><!-- <meta property="og:image" content="x"><meta name="twitter:card" content="summary_large_image"> --></head>',
  });
  assert.deepStrictEqual(findOpenGraphIssues(dir), [
    "index.html: expected 1 og:image, found 0",
    "index.html: expected 1 twitter:card, found 0",
  ]);
});
