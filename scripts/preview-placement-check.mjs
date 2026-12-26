#!/usr/bin/env node
// Checked-in Chromium assertions for the card preview placement.
//
// Serves the built dist/ locally and drives the pilot-guide and expansion-list
// surfaces with real browser input. Every control is a named assertion; the
// runner prints a text summary, writes JSON only when `--out` names a file, and
// exits 1 when any assertion fails. The invocation lives in
// docs/how-to/running-frontend-checks.md.
// The controls are regression-tied: the stationary-release group rejects the
// loaded frame clipping past a viewport edge (the beside placement losing its
// stored position), the scroll-anchor groups reject an ordinary scroll or a
// scroll-delayed image load re-placing the open panel, and the interaction
// group rejects press, hover, focus, Escape, dismissal, single-panel,
// aria-controls and navigation regressions on both surfaces.

import puppeteer from "puppeteer";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve, extname, relative, isAbsolute } from "node:path";

const outIndex = process.argv.indexOf("--out");
const outFile = outIndex >= 0 ? process.argv[outIndex + 1] : null;
const onlyIndex = process.argv.indexOf("--only");
const onlyArg = onlyIndex >= 0 ? process.argv[onlyIndex + 1] : null;
const dist = resolve(process.cwd(), "dist");
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
  ".css": "text/css",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

const server = (await import("node:http")).createServer((req, res) => {
  try {
    let file = resolve(dist, `.${decodeURIComponent(new URL(req.url, "http://localhost").pathname)}`);
    // relative() is the platform's own answer: a prefix comparison fails on
    // Windows, where resolve() returns backslashes and `${dist}/` never matches
    const inside = relative(dist, file);
    if (inside.startsWith("..") || isAbsolute(inside)) throw new Error("path traversal");
    if (statSync(file, { throwIfNoEntry: false })?.isDirectory()) file = resolve(file, "index.html");
    if (!statSync(file, { throwIfNoEntry: false })) file = resolve(dist, "index.html");
    res.setHeader("content-type", mime[extname(file)] ?? "application/octet-stream");
    res.end(readFileSync(file));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve_) => { server.listen(0, "127.0.0.1", resolve_); });
const origin = `http://127.0.0.1:${server.address().port}`;

const GUIDE_ROUTE = "/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018/";
const EXPANSION_ROUTE = "/expansion-list/a2/";
const EYE_TESTID = "card-preview-eye";
const NATURAL_RATIO = 367 / 512;
const INSET_TOLERANCE = 1;
const results = [];
const seenCounts = new Map();
const gateRows = [];
const timings = [];
const timing = (name, ms, extra = null) => {
  const row = { name, ms: Math.round(ms), ...(extra ?? {}) };
  timings.push(row);
  console.log(`TIMING ${name} ms=${row.ms}${extra ? ` ${JSON.stringify(extra)}` : ""}`);
  if (outFile) writeFileSync(`${outFile.replace(/\.json$/, "")}-timings.json`, JSON.stringify(timings, null, 2));
};
const check = (name, pass, detail) => {
  seenCounts.set(name, (seenCounts.get(name) ?? 0) + 1);
  results.push({ name, pass: !!pass, detail: detail === undefined ? null : detail });
  if (outFile) writeFileSync(outFile, JSON.stringify(results, null, 2));
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail === undefined ? "" : ` ${JSON.stringify(detail).slice(0, 220)}`}`);
};
// gate diagnostics are not scenario rows: they never enter the recorded
// scenario set, so a diagnostic cannot feed the unexpected-id guard, and the
// tally counts scenarios while the gate accounting stays separate
const gateRow = (name, pass, detail) => {
  gateRows.push({ name, pass: !!pass, detail: detail === undefined ? null : detail });
  if (outFile) writeFileSync(`${outFile.replace(/\.json$/, "")}-gate.json`, JSON.stringify(gateRows, null, 2));
  console.log(`${pass ? "GATE PASS" : "GATE FAIL"} ${name}${detail === undefined ? "" : ` ${JSON.stringify(detail).slice(0, 220)}`}`);
};
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const r6 = (v) => Math.round(v * 1e6) / 1e6;

/** The four-edge inset assertion: every panel edge keeps the 8 px viewport
 * inset within the 1 px tolerance. */
const insetOk = (box, vw, vh) =>
  box.left >= 8 - INSET_TOLERANCE &&
  box.top >= 8 - INSET_TOLERANCE &&
  box.right <= vw - 8 + INSET_TOLERANCE &&
  box.bottom <= vh - 8 + INSET_TOLERANCE;

let browser;
/** Opens a page on a surface with the ads blocked and the consent banner
 * accepted; `hold` controls whether image responses are held (pending) or
 * failed (error) until released. */
// fixture dependency: the gate drives the published guide through the real
// deck route (/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018/), which the
// production router only renders when the selected deck is present in the
// generated feed — the site build and this fixture must ship that deck
// together. Card images are pinned locally: a request for a fixture image is
// answered from scripts/preview-placement-fixtures whether it arrives
// immediately or inside a held-request release, so the gate cannot depend on
// remote hosting availability; the remote card hosts are additionally mapped
// dead at launch, which makes any dependence on them a visible failure, and
// the deliberate hold/abort paths are untouched.
const FIXTURE_ROOT = resolve(import.meta.dirname, "preview-placement-fixtures");
// Every card fixture is 367x512; a data refresh can feature a card with no checked-in copy.
const FALLBACK_CARD_FIXTURE = resolve(FIXTURE_ROOT, "b2b/007.webp");
// the catalogue hosts whose card images the pinned fixtures stand in for: the
// local copy the build serves, and the upstream repository the deck feed points
// at. A card image on any other host is a miss even when its path matches, so a
// feed pointed at the wrong image host fails here as it would in a browser.
const CATALOGUE_PREFIXES = [
  `${origin}/cards/`,
  "https://raw.githubusercontent.com/PocketDecks/pokemon-tcg-pocket-cards/refs/heads/main/images/webp/cards/",
];
const fixtureResponse = (request) => {
  const href = request.url();
  const prefix = CATALOGUE_PREFIXES.find((candidate) => href.startsWith(candidate));
  if (!prefix) return null;
  const tail = href.slice(prefix.length).split(/[?#]/)[0];
  const match = /^([a-z0-9-]+)\/([a-z0-9-]+\.webp)$/.exec(tail);
  if (!match) return null;
  const file = resolve(FIXTURE_ROOT, match[1], match[2]);
  try {
    return { body: readFileSync(file), contentType: "image/webp" };
  } catch {
    return { body: readFileSync(FALLBACK_CARD_FIXTURE), contentType: "image/webp" };
  }
};

const openPage = async (route, width, height, { touch = false, hold = null } = {}) => {
  const openStart = performance.now();
  const page = await browser.newPage();
  await page.setViewport(touch ? { width, height, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width, height });
  await page.setRequestInterception(true);
  const held = [];
  page.holdImages = (mode) => {
    for (const request of held.splice(0)) {
      if (mode === "fail") request.abort("failed");
      // a held release serves the same pinned response the immediate-load
      // path would: a released request must not fall through to the remote
      // host, or the held scenarios would depend on hosting availability
      else if (fixtureResponse(request)) {
        const pinned = fixtureResponse(request);
        request.respond({ status: 200, contentType: pinned.contentType, body: pinned.body });
      } else request.continue();
    }
    page.__hold = mode;
  };
  page.__hold = hold;
  page.on("request", (request) => {
    if (/googlesyndication|doubleclick|googletagmanager|google-analytics/.test(request.url())) {
      request.abort("blockedbyclient");
    } else if (/\.webp/.test(request.url()) && page.__hold === "hold") {
      held.push(request);
    } else if (/\.webp/.test(request.url()) && page.__hold === "fail") {
      request.abort("failed");
    } else if (/\.webp/.test(request.url())) {
      if (process.env.PP_FIXTURE_DEBUG) console.error(`WEBP-MISS ${request.url()}`);
      const pinned = fixtureResponse(request);
      if (pinned) request.respond({ status: 200, contentType: pinned.contentType, body: pinned.body });
      else request.continue();
    } else {
      request.continue();
    }
  });
  await page.evaluateOnNewDocument((touch) => {
    // the fixtures are English: a ja browser has no guide article to drive
    Object.defineProperty(navigator, "language", { get: () => "en-US" });
    Object.defineProperty(navigator, "languages", { get: () => ["en-US", "en"] });
    const native = window.matchMedia.bind(window);
    // Only the hover and pointer terms are overridden. Every other query keeps
    // the browser's own MediaQueryList and its native change events, so a
    // fixture that subscribes to (max-width: 900px) still sees the real
    // transitions; a shim that answers matches but never fires is not a
    // substitute for the object the app is subscribing to.
    const overriddenTerms = (query) => {
      const hover = /hover:\s*([a-z-]+)/i.exec(query);
      const pointer = /pointer:\s*([a-z-]+)/i.exec(query);
      return { hover: hover ? hover[1].toLowerCase() : null, pointer: pointer ? pointer[1].toLowerCase() : null };
    };
    window.matchMedia = (query) => {
      const terms = overriddenTerms(query);
      if (terms.hover === null && terms.pointer === null) return native(query);
      const want = { hover: touch ? "none" : "hover", pointer: touch ? "coarse" : "fine" };
      const termsHold = (terms.hover === null || terms.hover === want.hover) &&
        (terms.pointer === null || terms.pointer === want.pointer);
      // the rest of the query is still the browser's to answer
      const rest = query
        .replaceAll(/\(\s*(?:hover|pointer)\s*:\s*[a-z-]+\s*\)/gi, "")
        .replace(/^\s*and\s+/i, "")
        .replace(/\s+and\s*$/i, "")
        .trim();
      const base = native(rest === "" || rest === "all" ? "all" : rest);
      // the override rides on the native list, so subscriptions keep firing on
      // every resize that changes the rest of the query
      return {
        media: query,
        get matches() {
          return base.matches && termsHold;
        },
        get onchange() {
          return base.onchange;
        },
        set onchange(handler) {
          base.onchange = handler;
        },
        addEventListener: base.addEventListener.bind(base),
        removeEventListener: base.removeEventListener.bind(base),
        addListener: base.addListener ? base.addListener.bind(base) : () => {},
        removeListener: base.removeListener ? base.removeListener.bind(base) : () => {},
        dispatchEvent: (event) => base.dispatchEvent(event),
      };
    };
  }, touch);
  const navStart = performance.now();
  await page.goto(origin + route, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(`[data-testid="${EYE_TESTID}"]`);
  await page.evaluate(() => document.fonts.ready);
  await wait(400);
  timing("openPage-navigation", performance.now() - navStart, { route, width, height });
  // the consent banner renders asynchronously and overlays the viewport when
  // it survives: accept it, wait for the accept control to go, and remove any
  // surviving banner root — it is app chrome, not the feature under test
  const consentStart = performance.now();
  const appear = await page
    .waitForFunction(
      () => [...document.querySelectorAll("button")].some((b) => /Accept All/i.test(b.textContent ?? "")),
      { timeout: 8000 }
    )
    .then(() => "resolved")
    .catch((error) => (error?.name === "TimeoutError" ? "timeout" : String(error)));
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((b) => /Accept All/i.test(b.textContent ?? ""));
    if (button) button.click();
  });
  const gone = await page
    .waitForFunction(
      () => ![...document.querySelectorAll("button")].some((b) => /Accept All/i.test(b.textContent ?? "")),
      { timeout: 8000 }
    )
    .then(() => "resolved")
    .catch((error) => (error?.name === "TimeoutError" ? "timeout" : String(error)));
  timing("openPage-consent", performance.now() - consentStart, { route, appear, gone });
  // consent must actually clear: a stubborn banner means the surface is not
  // the one the gate is meant to test, so fail the run explicitly rather
  // than stripping the app root and pretending the page is ready
  const stubborn = await page.evaluate(() =>
    [...document.querySelectorAll("button")].some((b) => /Accept All/i.test(b.textContent ?? ""))
  );
  if (stubborn) {
    throw new Error("consent banner remained after accept — refusing to strip #app-root");
  }
  await wait(300);
  timing("openPage", performance.now() - openStart, { route, width, height });
  return page;
};
const eyeState = async (page, surface) =>
  page.evaluate(
    (surface_) => {
      const scope =
        surface_ === "guide"
          ? document.querySelector('[data-testid="pilot-guide-article"]')
          : document.querySelector('[data-testid="expansion-decks"], main, #app-root');
      const eye = scope ? scope.querySelector('[data-testid="card-preview-eye"]') : null;
      if (!eye) return null;
      const r = eye.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    },
    surface
  );
const panelBox = (page) =>
  page.evaluate(() => {
    const panel = document.querySelector('[data-testid="card-preview"]');
    if (!panel) return null;
    const r = panel.getBoundingClientRect();
    const image = panel.querySelector('[data-testid="card-preview-image"]');
    const imageBox = image ? image.getBoundingClientRect() : null;
    const failed = panel.querySelector('[data-testid="card-preview-failed"]');
    const pending = panel.querySelector('[data-testid="card-preview-loading"]');
    const loadingBox = pending ? pending.getBoundingClientRect() : null;
    const failedStyle = failed ? getComputedStyle(failed) : null;
    const failedBox = failed ? failed.getBoundingClientRect() : null;
    // the message element must not clip its own text on either axis, and
    // `clip` hides the line exactly as `hidden` does: the QA `height:4px` case
    // with an unchanged textContent has to read as clipped, not as painted
    const failedClipped = failed
      ? (() => {
          const style = getComputedStyle(failed);
          const clips = (value) => value === "hidden" || value === "clip" || value === "auto" || value === "scroll";
          const hides = clips(style.overflow) || clips(style.overflowX) || clips(style.overflowY);
          return hides && (failed.scrollHeight > failed.clientHeight + 1 || failed.scrollWidth > failed.clientWidth + 1);
        })()
      : null;
    // an ancestor's opacity or visibility hides the line while the message's own style reads visible
    const failsToPaint = (element) => {
      let opacity = 1;
      for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.visibility === "hidden" || style.visibility === "collapse") return true;
        if (style.display === "none") return true;
        opacity *= Number(style.opacity);
        if (!(opacity > 0)) return true;
      }
      return false;
    };
    const eye = document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]');
    const eyeBox = eye ? eye.getBoundingClientRect() : null;
    return {
      docTop: r.top + scrollY,
      top: r.top,
      bottom: r.bottom,
      left: r.left,
      right: r.right,
      width: r.width,
      height: r.height,
      maxWidth: panel.style.maxWidth,
      imageVisible: image ? image.getAttribute("data-visible") : null,
      // the card's identity, so a checkpoint can prove the same card survived a
      // resize rather than a same-sized placeholder arriving in its place
      imageSrc: image
        ? (image.getAttribute("src") ?? "").slice((image.getAttribute("src") ?? "").indexOf("/cards/"))
        : null,
      imageBox: imageBox ? { w: imageBox.width, h: imageBox.height } : null,
      // the image's edges by position: a panel that clips its contents still
      // reports the full image size, so only the rectangle proves the card is
      // wholly inside what the panel shows
      imageRect: imageBox
        ? {
            top: imageBox.top,
            bottom: imageBox.bottom,
            left: imageBox.left,
            right: imageBox.right,
            fits: imageBox.top >= r.top - 1 &&
              imageBox.bottom <= r.bottom + 1 &&
              imageBox.left >= r.left - 1 &&
              imageBox.right <= r.right + 1,
          }
        : null,
      loadingBox: loadingBox ? { w: loadingBox.width, h: loadingBox.height } : null,
      // the loading line must actually paint inside the frame: an opacity on
      // the line or any ancestor, a hidden or collapsed line, or a box the
      // panel clips all describe an unreadable pending frame
      loadingClipped: pending
        ? (() => {
            const style = getComputedStyle(pending);
            const clips = (value) => value === "hidden" || value === "clip" || value === "auto" || value === "scroll";
            const hides = clips(style.overflow) || clips(style.overflowX) || clips(style.overflowY);
            return hides && (pending.scrollHeight > pending.clientHeight + 1 || pending.scrollWidth > pending.clientWidth + 1);
          })()
        : null,
      pendingPainted: pending && loadingBox
        ? !failsToPaint(pending) &&
          getComputedStyle(pending).display !== "none" &&
          getComputedStyle(pending).visibility === "visible" &&
          loadingBox.left >= r.left - 1 &&
          loadingBox.right <= r.right + 1 &&
          loadingBox.top >= r.top - 1 &&
          loadingBox.bottom <= r.bottom + 1 &&
          !(pending.scrollHeight > pending.clientHeight + 1 &&
            ["hidden", "clip"].includes(getComputedStyle(pending).overflowY || getComputedStyle(pending).overflow))
        : null,
      // the held image is a real card only while it can be seen
      imagePainted: image
        ? !failsToPaint(image) &&
          getComputedStyle(image).display !== "none" &&
          getComputedStyle(image).visibility === "visible"
        : null,
      failedText: failed ? failed.textContent : null,
      pendingText: pending ? pending.textContent : null,
      failedClipped,
      // the error line must actually paint where the panel can show it: a
      // hidden or clipped message is not a readable error frame
      failedPainted: failed && failedStyle
        ? failedStyle.visibility === "visible" &&
          failedStyle.display !== "none" &&
          !failsToPaint(failed) &&
          failedBox.left >= r.left - 1 &&
          failedBox.right <= r.right + 1 &&
          failedBox.top >= r.top - 1 &&
          failedBox.bottom <= r.bottom + 1 &&
          !failedClipped
        : null,
      eyeCentreInPanel: eyeBox
        ? r.left < eyeBox.left + eyeBox.width / 2 &&
          eyeBox.left + eyeBox.width / 2 < r.right &&
          r.top < eyeBox.top + eyeBox.height / 2 &&
          eyeBox.top + eyeBox.height / 2 < r.bottom
        : null,
      eyeBox: eyeBox ? { top: eyeBox.top, bottom: eyeBox.bottom, left: eyeBox.left, right: eyeBox.right } : null,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };
  });
const hitEye = async (page) =>
  page.evaluate(() => {
    const eye = document.querySelector('[data-testid="card-preview-eye"]');
    if (!eye) return { hit: false };
    const r = eye.getBoundingClientRect();
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { hit: !!(el && (el === eye || eye.contains(el))), at: el ? el.tagName : null };
  });
const rectsOverlap = (a, b) =>
  !!a && !!b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
/** The exact eye at its own centre must be the native hit target, and that
 * point must lie inside the viewport: a cover left in place by a resize or an
 * eye scrolled out of view both fail, and the row cannot be satisfied by a
 * fixture whose eye is not onscreen. */
const hitEyeReal = async (page) =>
  page.evaluate(() => {
    const eye = document.querySelector('[data-testid="card-preview-eye"]');
    if (!eye) return { hit: false, at: null, inViewport: false };
    const r = eye.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const inViewport = x >= 0 && x < window.innerWidth && y >= 0 && y < window.innerHeight;
    if (!inViewport) return { hit: false, at: null, inViewport, eyeTop: r.top };
    const el = document.elementFromPoint(x, y);
    return { hit: !!(el && (el === eye || eye.contains(el))), at: el ? el.tagName : null, inViewport, eyeTop: r.top };
  });
/** The whole eye rectangle against the viewport, for the checkpoints where the
 * row's precondition is "the trigger is offscreen": a centre-point test is not
 * enough, because a tall viewport can hold the centre while an edge shows. The
 * probe tags the node it sampled so every later sample can prove it measured
 * the same element. */
const eyeViewport = async (page, tag = false) =>
  page.evaluate((tag_) => {
    const eye = document.querySelector('[data-testid="card-preview-eye"]');
    if (!eye) return null;
    if (tag_) eye.dataset.qaProbe = "1";
    const r = eye.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const off = r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw;
    return {
      top: r.top,
      bottom: r.bottom,
      left: r.left,
      right: r.right,
      vw,
      vh,
      off,
      same: eye.dataset.qaProbe === "1",
    };
  }, tag);
/** The same reachability answer for an eye the fixture has scrolled offscreen:
 * the panel's cover state at the intermediate width is decided without moving
 * the document, so the return leg still resolves against the anchor it had. */
/** One DOM sample answers panel presence, eye clearance and the insets for a
 * checkpoint. Reading them separately lets a checkpoint pass on a panel that
 * was already gone (clearance from the eye, insets from an earlier read), so
 * the same read has to produce all three. */
const eyeUncovered = async (page) =>
  page.evaluate(() => {
    const eye = document.querySelector('[data-testid="card-preview-eye"]');
    const panel = document.querySelector('[data-testid="card-preview"]');
    if (!eye) return { uncovered: false, covered: null, panel: null, eye: null };
    const e = eye.getBoundingClientRect();
    const eyeRect = { top: e.top, bottom: e.bottom, left: e.left, right: e.right };
    if (!panel) return { uncovered: false, covered: null, panel: null, eye: eyeRect };
    const p = panel.getBoundingClientRect();
    const covered = p.left < e.right && p.right > e.left && p.top < e.bottom && p.bottom > e.top;
    // the same read also answers whether the card survived: a checkpoint that
    // records only geometry passes when the first resize has swapped the loaded
    // card for a same-sized placeholder and the card returns at the final width
    const image = panel.querySelector('[data-testid="card-preview-image"]');
    const imageBox = image ? image.getBoundingClientRect() : null;
    const painted = (element) => {
      let opacity = 1;
      for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.visibility === "hidden" || style.visibility === "collapse") return false;
        if (style.display === "none") return false;
        opacity *= Number(style.opacity);
        if (!(opacity > 0)) return false;
      }
      return true;
    };
    const pending = panel.querySelector('[data-testid="card-preview-loading"]');
    return {
      uncovered: !covered,
      covered,
      eye: eyeRect,
      image: image
        ? {
            src: (image.getAttribute("src") ?? "").slice((image.getAttribute("src") ?? "").indexOf("/cards/")),
            visible: image.getAttribute("data-visible"),
            painted: painted(image),
            box: imageBox
              ? {
                  w: imageBox.width,
                  h: imageBox.height,
                  top: imageBox.top,
                  bottom: imageBox.bottom,
                  left: imageBox.left,
                  right: imageBox.right,
                }
              : null,
          }
        : null,
      pendingShown: !!pending,
      panel: {
        docTop: p.top + scrollY,
        top: p.top,
        bottom: p.bottom,
        left: p.left,
        right: p.right,
        width: p.width,
        height: p.height,
        maxWidth: panel.style.maxWidth,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      },
    };
  });
/** A real coordinate press at the eye's centre: the click lands where the hit
 * test does, so a frame covering the eye fails the press instead of the
 * assertion. */
const pressEyeReal = async (page) => {
  const at = await page.evaluate(() => {
    const eye = document.querySelector('[data-testid="card-preview-eye"]');
    if (!eye) return null;
    const r = eye.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (!at) return false;
  await page.mouse.click(at.x, at.y);
  await wait(500);
  return true;
};
const eyeDocRect = (page) =>
  page.evaluate(() => {
    const eye = document.querySelector(
      '[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]'
    );
    if (!eye) return null;
    const r = eye.getBoundingClientRect();
    return { top: r.top + scrollY, bottom: r.bottom + scrollY, height: r.height };
  });
/** Scrolls so the eye sits `rectTop` px below the viewport top, returning the
 * offset actually reached. A fixed offset breaks whenever content above the
 * guide moves the eye, so every scroll scenario derives its own. */
const scrollEyeTo = async (page, rectTop) => {
  const eye = await eyeDocRect(page);
  if (!eye) return null;
  await page.evaluate((y) => window.scrollTo(0, y), Math.max(0, eye.top - rectTop));
  await wait(250);
  return page.evaluate(() => scrollY);
};
const waitVisible = async (page) => {
  await page.waitForFunction(
    () => {
      const image = document.querySelector('[data-testid="card-preview-image"]');
      return image && image.getAttribute("data-visible") === "true";
    },
    { timeout: 30_000 }
  );
  await wait(350);
};
const pressEye = async (page) => {
  const eye = await page.$(`[data-testid="${EYE_TESTID}"]`);
  await eye.evaluate((el) => el.click());
  await wait(500);
};

// --- Group 1: the stationary release — pending to loaded with no scroll,
// resize or pointer move. Rejects the beside placement losing its position
// (the loaded frame's top edge breaking the 8 px inset, 8 -> -82.109375).
const stationaryRelease = async () => {
  for (const [width, height] of [
    [667, 280],
    [390, 300],
    [320, 340],
  ]) {
    const page = await openPage(GUIDE_ROUTE, width, height);
    page.holdImages("hold");
    await page.evaluate(() => {
      document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(250);
    await pressEye(page);
    await wait(300);
    const pendingBox = await panelBox(page);
    // the pending placeholder must reserve a card-shaped area: a collapsed or
    // short loading strip would change the frame size again on release
    const loadingRatio = pendingBox?.loadingBox
      ? pendingBox.loadingBox.w / pendingBox.loadingBox.h
      : null;
    const loadingShaped =
      loadingRatio !== null && Math.abs(loadingRatio - NATURAL_RATIO) < 0.05;
    check(
      `release-${width}-pending-inset`,
      pendingBox && pendingBox.pendingText && pendingBox.pendingPainted && !pendingBox.loadingClipped && loadingShaped && insetOk(pendingBox, width, height),
      pendingBox
        ? { box: pendingBox, loadingShaped, loadingRatio: loadingRatio === null ? null : r6(loadingRatio), insetOk: insetOk(pendingBox, width, height) }
        : "no panel"
    );
    page.holdImages("continue");
    await waitVisible(page);
    const loadedBox = await panelBox(page);
    check(
      `release-${width}-loaded-inset`,
      loadedBox && loadedBox.imageVisible === "true" && loadedBox.imagePainted === true && insetOk(loadedBox, width, height),
      loadedBox ? { box: loadedBox, insetOk: insetOk(loadedBox, width, height) } : "no panel"
    );
    const whole =
      loadedBox &&
      loadedBox.imageBox &&
      loadedBox.imagePainted === true &&
      Math.abs(loadedBox.imageBox.w / loadedBox.imageBox.h - NATURAL_RATIO) < 0.02 &&
      // the ratio alone survives a clipped frame: the visible edges must also
      // sit inside the panel's visible bounds, or 17px of card is hidden
      loadedBox.imageRect !== null &&
      loadedBox.imageRect.fits;
    check(`release-${width}-card-whole-undistorted`, whole, loadedBox ? { imageBox: loadedBox.imageBox, imageRect: loadedBox.imageRect, ratio: NATURAL_RATIO } : "no panel");
    const hit = await hitEye(page);
    await pressEye(page);
    const closed = await panelBox(page);
    check(`release-${width}-eye-reaches-and-closes`, hit.hit && !closed, { hit: hit.hit, panelAfterPress: closed ? "open" : "closed" });
    await page.close();
  }
};

// --- Group 1b: the release rows' paint predicates, answered against injected
// faults. Each lane uses the same panelBox fields the release rows require, so
// a lane that stops rejecting its fault means the rows stopped testing paint.
const releaseFaultLanes = async () => {
  const page = await openPage(GUIDE_ROUTE, 667, 280);
  page.holdImages("hold");
  await page.evaluate(() => {
    document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
  });
  await wait(250);
  await pressEye(page);
  await wait(300);
  const clean = await panelBox(page);
  const ownHidden = await (async () => {
    await page.evaluate(() => {
      document.querySelector('[data-testid="card-preview-loading"]').style.opacity = "0";
    });
    return panelBox(page);
  })();
  const ancestorHidden = await (async () => {
    await page.evaluate(() => {
      const line = document.querySelector('[data-testid="card-preview-loading"]');
      line.style.opacity = "";
      line.parentElement.style.opacity = "0";
    });
    return panelBox(page);
  })();
  const clipped = await (async () => {
    await page.evaluate(() => {
      const line = document.querySelector('[data-testid="card-preview-loading"]');
      line.parentElement.style.opacity = "";
      const box = line.getBoundingClientRect();
      // clip the text while the panel keeps its outer size: a fixed box with a
      // taller line box overflows, which is the QA `height:4px` + overflow case
      // without collapsing the frame
      line.style.boxSizing = "border-box";
      line.style.height = `${box.height}px`;
      line.style.lineHeight = `${box.height * 2}px`;
      line.style.overflow = "hidden";
    });
    return panelBox(page);
  })();
  check(
    "release-hidden-loading-lane",
    clean.pendingPainted === true && ownHidden.pendingPainted === false && ancestorHidden.pendingPainted === false,
    { clean: clean.pendingPainted, own: ownHidden.pendingPainted, ancestor: ancestorHidden.pendingPainted }
  );
  check(
    "release-clipped-loading-lane",
    clipped.pendingPainted === false &&
      clipped.loadingClipped === true &&
      Math.abs(clipped.width - clean.width) < 1 &&
      Math.abs(clipped.height - clean.height) < 1,
    { painted: clipped.pendingPainted, clipped: clipped.loadingClipped, width: clipped.width, height: clipped.height, cleanWidth: clean.width, cleanHeight: clean.height }
  );
  await page.evaluate(() => {
    const line = document.querySelector('[data-testid="card-preview-loading"]');
    line.style.maxHeight = "";
    line.style.overflow = "";
  });
  page.holdImages("continue");
  await waitVisible(page);
  const loaded = await panelBox(page);
  const imageHidden = await (async () => {
    await page.evaluate(() => {
      document.querySelector('[data-testid="card-preview-image"]').style.opacity = "0";
    });
    return panelBox(page);
  })();
  const imageAncestorHidden = await (async () => {
    await page.evaluate(() => {
      const image = document.querySelector('[data-testid="card-preview-image"]');
      image.style.opacity = "";
      image.parentElement.style.opacity = "0";
    });
    return panelBox(page);
  })();
  check(
    "release-hidden-image-lane",
    loaded.imagePainted === true && imageHidden.imagePainted === false && imageAncestorHidden.imagePainted === false,
    { clean: loaded.imagePainted, own: imageHidden.imagePainted, ancestor: imageAncestorHidden.imagePainted }
  );
  await page.close();
};

// --- Group 2: the placement decisions and the scroll anchors.
const placements = async () => {
  // the clean below placement
  {
    const page = await openPage(GUIDE_ROUTE, 1280, 800);
    await page.evaluate(() => {
      document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(250);
    await pressEye(page);
    await waitVisible(page);
    const box = await panelBox(page);
    check(
      "placement-clean-below-1280",
      box && box.eyeBox && box.top > box.eyeBox.bottom + 4 && insetOk(box, 1280, 800),
      box ? { box, eyeBox: box.eyeBox } : "no panel"
    );
    // the clean above placement: the eye near the bottom edge, the panel above
    await pressEye(page);
    await page.evaluate(() => {
      const eye = document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]');
      const top = eye.getBoundingClientRect().top + scrollY;
      window.scrollTo(0, top - 700);
    });
    await wait(300);
    await pressEye(page);
    await waitVisible(page);
    const aboveBox = await panelBox(page);
    check(
      "placement-clean-above-1280",
      aboveBox && aboveBox.eyeBox && aboveBox.bottom < aboveBox.eyeBox.top - 4 && insetOk(aboveBox, 1280, 800),
      aboveBox ? { box: aboveBox, eyeBox: aboveBox.eyeBox } : "no panel"
    );
    // the above placement keeps the edge nearest the eye when the frame grows:
    // hold the request, open above with room in both states, release
    await pressEye(page);
    const fresh = await openPage(GUIDE_ROUTE, 1280, 800);
    fresh.holdImages("hold");
    await fresh.evaluate(() => {
      const eye = document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]');
      const top = eye.getBoundingClientRect().top + scrollY;
      window.scrollTo(0, top - 700);
    });
    await wait(300);
    await pressEye(fresh);
    const pendingAbove = await panelBox(fresh);
    const eyeTopDoc = await fresh.evaluate(() => {
      const eye = document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]');
      return eye.getBoundingClientRect().top + scrollY;
    });
    check(
      "above-growth-pending-above-with-room",
      pendingAbove && pendingAbove.bottom < pendingAbove.eyeBox.top - 4 && pendingAbove.top >= 7,
      pendingAbove ? { box: pendingAbove } : "no panel"
    );
    fresh.holdImages("continue");
    await waitVisible(fresh);
    const loadedAbove = await panelBox(fresh);
    // the row is only the growth case if the frame really grew: two frames of
    // equal height would let a preview that never adjusts its top pass
    const grewAbove = !!(pendingAbove && loadedAbove && loadedAbove.height > pendingAbove.height + 1);
    check(
      "above-growth-keeps-edge-nearest-eye",
      grewAbove && Math.abs(loadedAbove.docTop + loadedAbove.height - (eyeTopDoc - 6)) < 1,
      loadedAbove ? { box: loadedAbove, pendingAbove, eyeTopDoc, grewAbove } : "no panel"
    );
    await fresh.close();
    await page.close();
  }
  // the beside placement: neither vertical side fits; the trigger stays clear
  {
    const page = await openPage(GUIDE_ROUTE, 667, 280);
    await page.evaluate(() => {
      document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(250);
    await pressEye(page);
    await waitVisible(page);
    const box = await panelBox(page);
    check(
      "placement-beside-667-eye-clear",
      box && box.eyeCentreInPanel === false && insetOk(box, 667, 280),
      box ? { box, eyeCentreInPanel: box.eyeCentreInPanel } : "no panel"
    );
    await page.close();
  }
  // the narrow fallback: the retained width cap is used only while needed
  {
    const page = await openPage(GUIDE_ROUTE, 320, 568);
    const eye = await page.$(`[data-testid="${EYE_TESTID}"]`);
    await eye.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await wait(250);
    await eye.evaluate((el) => el.click());
    await waitVisible(page);
    const narrow = await panelBox(page);
    const capped = narrow && narrow.maxWidth !== "";
    await page.setViewport({ width: 1280, height: 800 });
    await wait(600);
    // the width belongs to the resize alone: scrolling the trigger back into
    // view first would let a frame that only regrows on scroll pass for one
    // the resize widened
    const wideAtResize = await panelBox(page);
    await page.evaluate(() => {
      document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(400);
    const wide = await panelBox(page);
    // the wide frame must actually grow: a frozen width with the cap removed
    // would pass the cap and inset assertions while the layout stays narrow
    const widthGrew = !!(narrow && wideAtResize && wideAtResize.width > narrow.width + 1);
    check(
      "placement-narrow-fallback-cap-scoped",
      narrow && wide && wideAtResize && capped && insetOk(narrow, 320, 568) &&
        insetOk(wideAtResize, 1280, 800) && wideAtResize.maxWidth === "" && widthGrew &&
        insetOk(wide, 1280, 800),
      { narrow, wideAtResize, wide, widthGrew, narrowWidth: narrow?.width, wideWidth: wideAtResize?.width }
    );
    await page.close();
  }
  // the panel follows a genuine document shift of its trigger: in a
  // viewport tall enough to hold it, the frame rides the shift exactly
  {
    const page = await openPage(GUIDE_ROUTE, 1280, 1000);
    await page.evaluate(() => {
      document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(250);
    await pressEye(page);
    await waitVisible(page);
    const beforeShift = await panelBox(page);
    const eyeDocBefore = await eyeDocRect(page);
    await page.evaluate(() => {
      const wrap = document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-toggle"]');
      const spacer = document.createElement("div");
      spacer.style.height = "120px";
      wrap.parentNode.insertBefore(spacer, wrap);
    });
    await wait(900);
    const after = await panelBox(page);
    const eyeDocAfter = await eyeDocRect(page);
    // the spacer must actually lay out: a hidden spacer moves nothing, and a
    // row that only compares the panel with a static expected top passes on it
    const eyeMoved = !!(eyeDocBefore && eyeDocAfter) && eyeDocAfter.bottom - eyeDocBefore.bottom;
    const panelMoved = !!(beforeShift && after) && after.docTop - beforeShift.docTop;
    check(
      "placement-follows-trigger-shift",
      !!after &&
        !!eyeDocAfter &&
        eyeMoved >= 100 &&
        Math.abs(panelMoved - eyeMoved) < 2 &&
        Math.abs(after.docTop - (eyeDocAfter.bottom + 6)) < 2,
      { panelDocTop: after ? after.docTop : null, panelBefore: beforeShift ? beforeShift.docTop : null, eyeDocBottom: eyeDocAfter ? eyeDocAfter.bottom : null, eyeMoved, panelMoved, expected: eyeDocAfter ? eyeDocAfter.bottom + 6 : null }
    );
    await page.close();
  }
  // the same shift in a shorter viewport carries the unchanged frame below the
  // fold: its placed size never changed, so only the clipping correction can
  // bring it back on screen
  {
    const page = await openPage(GUIDE_ROUTE, 1280, 800);
    await page.evaluate(() => {
      document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(250);
    await pressEye(page);
    await waitVisible(page);
    const beforeShift = await panelBox(page);
    const eyeDocBefore = await eyeDocRect(page);
    await page.evaluate(() => {
      const wrap = document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-toggle"]');
      const spacer = document.createElement("div");
      spacer.style.height = "120px";
      wrap.parentNode.insertBefore(spacer, wrap);
    });
    await wait(900);
    const after = await panelBox(page);
    const eyeDocAfter = await eyeDocRect(page);
    const eyeMoved = !!(eyeDocBefore && eyeDocAfter) && eyeDocAfter.bottom - eyeDocBefore.bottom;
    // the ride alone would leave the frame hanging past the lower edge, and the
    // box kept its placed size, so the row is red on the ride: the correction
    // must both leave the ride and land wholly inside the viewport
    const rodeOnly = !!(beforeShift && after) && Math.abs(after.docTop - (beforeShift.docTop + eyeMoved)) < 2;
    check(
      "placement-corrects-shift-below-the-fold",
      !!after &&
        eyeMoved >= 100 &&
        !rodeOnly &&
        insetOk(after, 1280, 800) &&
        !rectsOverlap(after, after.eyeBox),
      { panelDocTop: after ? after.docTop : null, panelBefore: beforeShift ? beforeShift.docTop : null, eyeDocBottom: eyeDocAfter ? eyeDocAfter.bottom : null, eyeMoved, rodeOnly, inside: after ? insetOk(after, 1280, 800) : null }
    );
    await page.close();
  }
  // the open resize containment and close, before any scroll: the resize
  // reflows the whole article, so the trigger can leave the viewport; the
  // panel has to stay inside it, and a real press on the trigger after
  // scrolling it back into view has to close it. The panel's placement
  // follows the trigger, so the press is also checked against the eye the
  // resize moved: a frame left at the old anchor still covers the eye.
  {
    const page = await openPage(GUIDE_ROUTE, 667, 280);
    const eye = await page.$(`[data-testid="${EYE_TESTID}"]`);
    await eye.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await wait(250);
    await eye.evaluate((el) => el.click());
    await waitVisible(page);
    await page.setViewport({ width: 320, height: 568 });
    await wait(600);
    const beforeScroll = await panelBox(page);
    check(
      "resize-667-to-320x568-contained-before-scroll",
      beforeScroll !== null && insetOk(beforeScroll, 320, 568),
      beforeScroll ? { box: beforeScroll } : "no panel before scroll"
    );
    await eye.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await wait(400);
    const box = await panelBox(page);
    const hit = await hitEye(page);
    await eye.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await wait(400);
    const hitAfterScroll = await hitEye(page);
    await pressEyeReal(page);
    const closed = await panelBox(page);
    check(
      "resize-667-to-320x568-fit-and-close",
      box && (hit.hit || hitAfterScroll.hit) && insetOk(box, 320, 568) && !closed,
      box ? { box, hit: hit.hit, hitAfterScroll: hitAfterScroll.hit } : "no panel"
    );
    await page.close();
  }
  // the loaded scroll anchor: the document top rides and returns. The
  // baseline is the measured opening document top — a hard-coded constant
  // breaks on a 2 px trigger shift between environments — so the gap to the
  // eye is asserted separately against the measured eye rectangle
  {
    const page = await openPage(GUIDE_ROUTE, 1280, 800);
    // the opening offset is measured from the eye: a constant assumes the
    // guide always starts at the same document position, and a page that grew
    // above it would leave the eye below the fold while the DOM press still
    // opened the panel, failing a correctly placed frame
    const openScrollY = await scrollEyeTo(page, 300);
    const eyeDoc = await eyeDocRect(page);
    await pressEye(page);
    await waitVisible(page);
    const opened = await panelBox(page);
    const baseline = opened?.docTop ?? null;
    // the measured out-and-back: the wheel must actually move the page out
    // and return it before the anchoring claim means anything
    await page.mouse.wheel({ deltaY: -300 });
    await wait(600);
    const upScrollY = await page.evaluate(() => scrollY);
    const up = await panelBox(page);
    await page.mouse.wheel({ deltaY: 300 });
    await wait(700);
    await wait(800);
    const backScrollY = await page.evaluate(() => scrollY);
    const back = await panelBox(page);
    check(
      "scroll-loaded-anchor",
      opened &&
        up &&
        back &&
        baseline !== null &&
        openScrollY !== null &&
        upScrollY < openScrollY - 150 &&
        Math.abs(backScrollY - openScrollY) <= 4 &&
        Math.abs(up.docTop - baseline) < 1 &&
        Math.abs(back.docTop - baseline) < 1,
      { baseline, openScrollY, upScrollY, backScrollY, up: up?.docTop, back: back?.docTop }
    );
    check(
      "scroll-loaded-gap-to-eye",
      opened && back && eyeDoc && Math.abs(opened.docTop - (eyeDoc.bottom + 6)) < 1 && back.top > back.eyeBox.bottom + 1,
      { openedDocTop: opened?.docTop, eyeDocBottom: eyeDoc?.bottom, backTop: back?.top, eyeBottom: back?.eyeBox?.bottom }
    );
    await page.close();
  }
  // the held-request scroll anchor: the release happens mid-scroll; the
  // pending frame's measured document top is the baseline
  {
    const page = await openPage(GUIDE_ROUTE, 1280, 800);
    page.holdImages("hold");
    const openScrollY = await scrollEyeTo(page, 300);
    const eyeDoc = await eyeDocRect(page);
    await pressEye(page);
    await wait(300);
    const pendingOpen = await panelBox(page);
    const baseline = pendingOpen?.docTop ?? null;
    // the measured out-and-back for the held case: the release happens
    // mid-scroll, and the wheel must return the page before the anchor claim
    await page.mouse.wheel({ deltaY: -300 });
    await wait(600);
    const upScrollY = await page.evaluate(() => scrollY);
    page.holdImages("continue");
    await waitVisible(page);
    const loadedUp = await panelBox(page);
    await page.mouse.wheel({ deltaY: 300 });
    await wait(700);
    await wait(800);
    const backScrollY = await page.evaluate(() => scrollY);
    const back = await panelBox(page);
    check(
      "scroll-held-request-anchor",
      pendingOpen &&
        loadedUp &&
        back &&
        baseline !== null &&
        openScrollY !== null &&
        // the scenario is only meaningful if the panel really was pending when
        // the scroll started: a preloaded image would pass the anchor check
        // without ever testing a load completing mid-scroll
        pendingOpen.imageVisible !== "true" &&
        pendingOpen.pendingPainted === true &&
        loadedUp.imageVisible === "true" &&
        upScrollY < openScrollY - 150 &&
        Math.abs(backScrollY - openScrollY) <= 4 &&
        Math.abs(loadedUp.docTop - baseline) < 1 &&
        Math.abs(back.docTop - baseline) < 1,
      {
        baseline,
        openScrollY,
        upScrollY,
        backScrollY,
        pendingImage: pendingOpen?.imageVisible,
        pendingLoading: pendingOpen?.pendingPainted,
        loadedUp: loadedUp?.docTop,
        back: back?.docTop,
      }
    );
    check(
      "scroll-held-request-gap-to-eye",
      pendingOpen && eyeDoc && Math.abs(pendingOpen.docTop - (eyeDoc.bottom + 6)) < 1,
      { pendingOpenDocTop: pendingOpen?.docTop, eyeDocBottom: eyeDoc?.bottom }
    );
    await page.close();
  }
  // the 600 px excursion: the opening is below the eye, the held response is
  // released while the eye is fully below the fold, and the returned frame
  // must sit below the eye again and close on a real press
  {
    const page = await openPage(GUIDE_ROUTE, 1280, 800);
    page.holdImages("hold");
    await scrollEyeTo(page, 300);
    await pressEye(page);
    await wait(300);
    const pendingOpen = await panelBox(page);
    const baseline = pendingOpen?.docTop ?? null;
    await page.mouse.wheel({ deltaY: -600 });
    await wait(600);
    const releaseEyeTop = await page.evaluate(() => {
      const eye = document.querySelector(
        '[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]'
      );
      return eye ? eye.getBoundingClientRect().top : null;
    });
    check(
      "scroll-excursion-600-release-below-fold",
      releaseEyeTop !== null && releaseEyeTop >= 800,
      { releaseEyeTop }
    );
    page.holdImages("continue");
    await waitVisible(page);
    const loadedUp = await panelBox(page);
    await page.mouse.wheel({ deltaY: 600 });
    await wait(700);
    await wait(800);
    const back = await panelBox(page);
    check(
      "scroll-excursion-600-anchor",
      pendingOpen && loadedUp && back && baseline !== null && Math.abs(loadedUp.docTop - baseline) < 1 && Math.abs(back.docTop - baseline) < 1 && back.top > back.eyeBox.bottom + 1,
      { baseline, loadedUp: loadedUp?.docTop, back: back?.docTop, backTop: back?.top, eyeBottom: back?.eyeBox?.bottom }
    );
    await pressEyeReal(page);
    const closed = !(await panelBox(page));
    check("scroll-excursion-600-real-press-closes", closed, { closed });
    await page.close();
  }
  // a loaded beside frame must survive content drift followed by a resize: the
  // interval translates the panel when the article moves, and the stored
  // decision must carry that translation or the next re-place snaps the frame
  // back to where the drift began
  {
    const page = await openPage(GUIDE_ROUTE, 667, 280, { hold: "hold" });
    // the fixture owns the drift: overflow-anchor none stops Chrome silently
    // compensating the scroll when content is inserted above the article
    await page.evaluate(() => {
      document.documentElement.style.overflowAnchor = "none";
      document.body.style.overflowAnchor = "none";
    });
    const eyeDoc = () =>
      page.evaluate(() => {
        const eye = document.querySelector('[data-testid="card-preview-eye"]');
        return eye ? eye.getBoundingClientRect().top + scrollY : null;
      });
    // scroll by document position, not by wheel deltas: the sign convention
    // and the article's length would otherwise decide where the eye lands
    const scrollToEye = async (rectTop) => {
      const top = await eyeDoc();
      if (top === null) return null;
      await page.evaluate((y) => window.scrollTo(0, y), top - rectTop);
      await wait(400);
      return top;
    };
    // open with the eye inside the viewport: an eye that starts fully outside
    // is parked above the fold and stores that side, so the beside placement
    // this row is named for would never be decided
    await scrollToEye(140);
    await pressEye(page);
    await wait(300);
    await page.holdImages("continue");
    await waitVisible(page);
    const initial = await panelBox(page);
    const initialEyeDoc = await eyeDoc();
    await page.mouse.move(4, 4);
    await wait(200);
    // the eye must still be above the viewport AFTER the 300px insert, or a
    // visible trigger demotes beside to a fresh viewport placement and the
    // parked-document path this row is about never runs
    await scrollToEye(-400);
    const off = await panelBox(page);
    const offHit = await hitEyeReal(page);
    const offEye = await eyeViewport(page, true);
    const drift = 300;
    await page.evaluate((by) => {
      const article = document.querySelector('[data-testid="pilot-guide-article"]');
      const spacer = document.createElement("div");
      spacer.style.height = `${by}px`;
      article.parentNode.insertBefore(spacer, article);
    }, drift);
    // the drift tick is a 250ms interval and a headless page may throttle it,
    // so the translation is awaited rather than assumed: the row still fails if
    // the frame never reaches the shifted document top
    const expectedShiftedTop = initial ? initial.docTop + drift : null;
    for (let i = 0; i < 40; i += 1) {
      const probe = await panelBox(page);
      if (probe && expectedShiftedTop !== null && Math.abs(probe.docTop - expectedShiftedTop) < 2) break;
      await wait(100);
    }
    const shifted = await panelBox(page);
    const shiftedEyeDoc = await eyeDoc();
    const shiftedHit = await hitEyeReal(page);
    // just before the resize, the whole rectangle must still be outside
    const shiftedEye = await eyeViewport(page);
    // one trusted resize while the eye is still offscreen
    await page.setViewport({ width: 668, height: 280 });
    await wait(800);
    const resized = await panelBox(page);
    const resizedEyeDoc = await eyeDoc();
    const resizedEye = await eyeViewport(page);
    // a plain scroll brings the eye back into view; the frame must still be
    // beside it and must not have drifted away from the article. A beside frame
    // keeps its stored document top, so the eye is parked far enough down that
    // the frame's whole box is on screen too: at a higher scroll the pinned
    // frame would sit above the fold and the inset claim would be about the
    // scroll rather than about drift
    await scrollToEye(155);
    await wait(600);
    const back = await panelBox(page);
    const backEyeDoc = await eyeDoc();
    const backHit = await hitEyeReal(page);
    // the panel's document top tracks the eye's own move — a drift of any size
    // and the resize's reflow both have to carry — while the image stays the
    // same card, the return leaves the frame clear of the eye, and the first
    // real press closes it
    // while the trigger is offscreen the frame is parked beside it, so its
    // document top must move by exactly the article's shift — that is the
    // translation the stored decision has to carry. A width change reflows the
    // article, so the resize leg is judged by the frame following the eye's own
    // reflow rather than by the nominal 300px.
    const followsEye = (a, aEye, b, bEye) =>
      !!a && !!b && aEye !== null && bEye !== null && Math.abs(a.docTop - b.docTop - (aEye - bEye)) < 2;
    const anchored =
      !!initial &&
      !!off &&
      !!shifted &&
      !!resized &&
      !!back &&
      Math.abs(off.docTop - initial.docTop) < 1 &&
      Math.abs(shifted.docTop - (initial.docTop + drift)) < 2 &&
      // a width change reflows the article, and a parked frame holds the stored
      // document top rather than chasing the reflow: the eye's own move is
      // recorded in the detail, and the frame is held to no drift at all
      Math.abs(resized.docTop - shifted.docTop) < 1 &&
      Math.abs(resizedEyeDoc - shiftedEyeDoc) < 12 &&
      shiftedEyeDoc - initialEyeDoc >= drift &&
      shifted.imageVisible === "true" &&
      resized.imageVisible === "true" &&
      back.imageVisible === "true" &&
      back.imageRect !== null &&
      back.imageRect.fits &&
      !offHit.hit &&
      !shiftedHit.hit &&
      offEye.off &&
      shiftedEye.off &&
      resizedEye.off &&
      offEye.same &&
      shiftedEye.same &&
      resizedEye.same &&
      !rectsOverlap(back, back.eyeBox) &&
      // the row is named for the beside side: a frame that re-placed itself
      // below or above would satisfy the clearance checks while never running
      // the stored beside placement the scenario is about
      back.eyeBox !== null &&
      back.left >= back.eyeBox.right - 1 &&
      initial.eyeBox !== null &&
      initial.left >= initial.eyeBox.right - 1 &&
      // and after the final scroll the frame must sit where the resize left it:
      // a panel that drifted 20px from its trigger still fits beside the eye
      // and still passes a hit test, so only the document top catches it
      followsEye(resized, resizedEyeDoc, back, backEyeDoc) &&
      backHit.hit &&
      insetOk(back, 668, 280);
    await pressEyeReal(page);
    const closed = !(await panelBox(page));
    check("drift-then-resize-beside-anchored", anchored, {
      initial: initial?.docTop,
      off: off?.docTop,
      shifted: shifted?.docTop,
      resized: resized?.docTop,
      back: back?.docTop,
      drift,
      eyeDocs: [initialEyeDoc, shiftedEyeDoc, resizedEyeDoc, backEyeDoc],
      offHit: offHit.hit,
      shiftedHit: shiftedHit.hit,
      backHit: backHit.hit,
      beside: {
        initial: initial && initial.eyeBox ? initial.left >= initial.eyeBox.right - 1 : null,
        back: back && back.eyeBox ? back.left >= back.eyeBox.right - 1 : null,
      },
      resizedToBack: resized && back ? back.docTop - resized.docTop : null,
      backTop: back?.top,
      eyeTop: back?.eyeBox?.top,
    });
    check("drift-then-resize-beside-real-press-closes", closed, { closed });
    // the precondition's own control: an eye that is onscreen but covered is
    // reachable-by-nothing, and must still be rejected as "not offscreen"
    const lanePage = await openPage(GUIDE_ROUTE, 667, 280);
    await lanePage.evaluate(() => {
      const eye = document.querySelector('[data-testid="card-preview-eye"]');
      eye.scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(300);
    await lanePage.evaluate(() => {
      const eye = document.querySelector('[data-testid="card-preview-eye"]');
      const r = eye.getBoundingClientRect();
      const cover = document.createElement("div");
      cover.id = "offscreen-lane-cover";
      cover.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:2147483647`;
      document.body.append(cover);
    });
    const laneHit = await hitEyeReal(lanePage);
    const laneEye = await eyeViewport(lanePage);
    check(
      "drift-offscreen-precondition-lane",
      laneEye !== null && laneEye.off === false && laneHit.hit === false,
      { off: laneEye ? laneEye.off : null, eyeTop: laneEye ? laneEye.top : null, hit: laneHit.hit, inViewport: laneHit.inViewport }
    );
    await lanePage.close();
    await page.close();
  }
  // a harmless 2 px trigger shift must not fail the anchors: the baseline is
  // measured in the same run after the shift and the gap is asserted against
  // the shifted eye, so an environment-level 2 px offset stays green while
  // genuine drift of the frame goes red
  {
    const page = await openPage(GUIDE_ROUTE, 1280, 800);
    await scrollEyeTo(page, 300);
    const beforeShift = await eyeDocRect(page);
    await page.evaluate(() => {
      const article = document.querySelector('[data-testid="pilot-guide-article"]');
      const spacer = document.createElement("div");
      spacer.style.height = "2px";
      article.parentNode.insertBefore(spacer, article);
    });
    await wait(300);
    const eyeDoc = await eyeDocRect(page);
    // a zero-height spacer would leave the anchor rows green on an unchanged document
    const shifted = !!(beforeShift && eyeDoc && Math.abs(eyeDoc.top - beforeShift.top - 2) < 1);
    await pressEye(page);
    await waitVisible(page);
    const opened = await panelBox(page);
    const baseline = opened?.docTop ?? null;
    await page.mouse.wheel({ deltaY: -300 });
    await wait(600);
    const up = await panelBox(page);
    await page.mouse.wheel({ deltaY: 300 });
    await wait(700);
    await wait(800);
    const back = await panelBox(page);
    check(
      "trigger-shift-2px-anchor",
      shifted && opened && up && back && baseline !== null && Math.abs(up.docTop - baseline) < 1 && Math.abs(back.docTop - baseline) < 1,
      { shifted, beforeShift, eyeDoc, baseline, up: up?.docTop, back: back?.docTop }
    );
    check(
      "trigger-shift-2px-gap-to-eye",
      shifted && opened && eyeDoc && Math.abs(opened.docTop - (eyeDoc.bottom + 6)) < 1,
      { shifted, openedDocTop: opened?.docTop, eyeDocBottom: eyeDoc?.bottom }
    );
    await page.close();
  }
};

// --- Group 3: the failed request states.
const errorStates = async () => {
  for (const [width, height] of [
    [320, 280],
    [390, 300],
    [320, 340],
  ]) {
    const page = await openPage(GUIDE_ROUTE, width, height, { hold: "fail" });
    await page.evaluate(() => {
      document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(250);
    await pressEye(page);
    await wait(900);
    const box = await panelBox(page);
    check(
      `error-${width}x${height}-full-message`,
      box && box.failedText === "Card image could not be loaded." && box.failedPainted === true,
      box ? { text: box.failedText, failedPainted: box.failedPainted } : "no panel"
    );
    check(`error-${width}x${height}-inset`, box && insetOk(box, width, height), box ? { box, insetOk: insetOk(box, width, height) } : "no panel");
    const hit = await hitEye(page);
    await pressEye(page);
    const closed = await panelBox(page);
    check(`error-${width}x${height}-eye-usable`, hit.hit && !closed, { hit: hit.hit });
    await page.close();
  }
  // the obsolete cap clears and reopening succeeds at 320x340
  {
    const page = await openPage(GUIDE_ROUTE, 320, 340);
    page.holdImages("hold");
    await page.evaluate(() => {
      document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(250);
    await pressEye(page);
    await wait(400);
    const pending = await panelBox(page);
    page.holdImages("fail");
    await wait(900);
    const failed = await panelBox(page);
    const capCleared = failed && failed.maxWidth === "";
    // the cap has to exist before the abort for its removal to mean anything:
    // an uncapped pending frame followed by an uncapped error frame is not the
    // transition this row claims
    const capHeld = !!pending && pending.maxWidth !== "";
    await pressEye(page);
    const closedBox = await panelBox(page);
    page.holdImages("continue");
    await pressEye(page);
    await waitVisible(page);
    const reopened = await panelBox(page);
    check(
      "error-320x340-cap-clears-and-reopens",
      capHeld && failed && capCleared && !closedBox && reopened && reopened.imageVisible === "true",
      { pendingMaxWidth: pending?.maxWidth, failedMaxWidth: failed?.maxWidth, reopened: !!reopened }
    );
    await page.close();
  }
};

// --- Group 4: the interaction controls on both surfaces.
const interactions = async (surface, route) => {
  const label = (name) => `interaction-${surface}-${name}`;
  {
    const page = await openPage(route, 1280, 800);
    await page.evaluate(() => {
      document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(250);
    const at = await eyeState(page, surface);
    if (surface === "expansion") {
      await page.mouse.move(at.x - 200, at.y + 160, { steps: 2 });
      await page.mouse.move(at.x, at.y, { steps: 3 });
    } else {
      await page.mouse.move(at.x, at.y - 160, { steps: 2 });
      await page.mouse.move(at.x, at.y, { steps: 3 });
    }
    await wait(300);
    const arrival = await panelBox(page);
    check(label("arrival-opens-nothing"), !arrival, { panel: arrival ? "open" : "closed" });
    // the first open is a real coordinate press at the eye's centre: a frame
    // covering the eye leaves the press on the cover and the panel stays shut
    const firstHit = await hitEye(page);
    await pressEyeReal(page);
    const first = await panelBox(page);
    check(label("first-press-opens"), firstHit.hit && !!first, { hit: firstHit.hit, hitAt: firstHit.at, panel: first ? "open" : "closed" });
    // the eye's aria-controls must name the panel that is live for it: an id
    // pointing at any other existing element would still resolve by lookup
    const ariaOk = await page.evaluate(() => {
      const eye = document.querySelector('[data-testid="card-preview-eye"]');
      const id = eye.getAttribute("aria-controls");
      const panel = document.querySelector('[data-testid="card-preview"]');
      return !!id && !!panel && panel.id === id;
    });
    check(label("aria-controls-resolves"), ariaOk, null);
    const secondHit = await hitEye(page);
    await pressEyeReal(page);
    const second = await panelBox(page);
    check(label("second-press-closes"), secondHit.hit && !second, { hit: secondHit.hit, panel: second ? "open" : "closed" });
    // keyboard coverage: with the pointer parked away, Tab reaches the first
    // card link (matched by its card-reference href, since the panel's open
    // state re-renders can replace the node), focus alone opens the transient
    // preview, and Escape closes it without moving focus off the link
    await page.mouse.move(10, 10);
    let tabReached = null;
    for (let i = 0; i < 120 && tabReached === null; i += 1) {
      await page.keyboard.press("Tab");
      await wait(60);
      tabReached = await page.evaluate(() => {
        const active = document.activeElement;
        if (!active || active.tagName !== "A") return null;
        // the card link is the anchor beside the preview toggle: the guide's
        // is a card reference, the expansion's is the deck route
        const toggle = active.nextElementSibling;
        if (!toggle || toggle.dataset.testid !== "card-preview-toggle") return null;
        // keep the exact node so the later Escape check can compare identity
        window.__tabbedCardLink = active;
        return active.getAttribute("href");
      });
    }
    await wait(500);
    const tabOpen = await panelBox(page);
    await page.keyboard.press("Escape");
    await wait(350);
    const tabEscaped = await panelBox(page);
    const tabFocusKept = await page.evaluate(() => {
      const active = document.activeElement;
      if (!active || active.tagName !== "A") return false;
      // the same link element must hold focus after Escape, not just any
      // card link: compare node identity with the Tab-reached anchor
      if (window.__tabbedCardLink !== active) return false;
      return active.nextElementSibling?.dataset?.testid === "card-preview-toggle";
    });
    check(
      label("tab-link-escape-keeps-focus"),
      tabReached !== null && !!tabOpen && !tabEscaped && tabFocusKept,
      { reached: tabReached, opened: !!tabOpen, escaped: tabEscaped ? "open" : "closed", focusKept: tabFocusKept }
    );
    // the link hover opens the preview
    const linkAt = await page.evaluate(() => {
      const scope = document.querySelector('[data-testid="pilot-guide-article"]') || document.querySelector("main");
      const link = scope ? scope.querySelector('[data-testid="card-preview-toggle"]')?.previousElementSibling : null;
      if (!link) return null;
      const r = link.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    if (linkAt) {
      await page.mouse.move(linkAt.x, linkAt.y, { steps: 3 });
      await wait(500);
      const hoverOpen = await panelBox(page);
      check(label("link-hover-opens"), !!hoverOpen, { panel: hoverOpen ? "open" : "closed" });
      await page.mouse.move(linkAt.x, linkAt.y - 300, { steps: 2 });
      await wait(700);
      const hoverClosed = await panelBox(page);
      check(label("hover-departure-closes"), !hoverClosed, { panel: hoverClosed ? "open" : "closed" });
    } else {
      check(label("link-hover-opens"), false, "link not found");
    }
    await page.close();
  }
  {
    // the keyboard focus path, Escape without reopening, outside dismissal,
    // one panel, and the link navigation
    const page = await openPage(route, 1280, 800);
    await page.evaluate(() => {
      document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(250);
    await page.evaluate(() => {
      const eye = document.querySelector('[data-testid="card-preview-eye"]');
      eye.focus();
    });
    await wait(300);
    const focusOpen = await panelBox(page);
    check(label("eye-focus-alone-no-open"), !focusOpen, { panel: focusOpen ? "open" : "closed" });
    // a hover-opened preview is transient: Escape dismisses it where it stands
    const linkAt = await page.evaluate(() => {
      const scope = document.querySelector('[data-testid="pilot-guide-article"]') || document.querySelector("main");
      const link = scope ? scope.querySelector('[data-testid="card-preview-toggle"]')?.previousElementSibling : null;
      if (!link) return null;
      const r = link.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.mouse.move(linkAt.x, linkAt.y, { steps: 3 });
    await wait(500);
    const hoverOpen = await panelBox(page);
    await page.keyboard.press("Escape");
    await wait(350);
    const escaped = await panelBox(page);
    await wait(500);
    const stayedClosed = await panelBox(page);
    check(label("escape-closes-without-reopen"), hoverOpen && !escaped && !stayedClosed, { hoverOpen: !!hoverOpen, escaped: escaped ? "open" : "closed" });
    // the transient outside dismissal on a touch surface
    const touchPage = await openPage(route, 390, 300, { touch: true });
    const eye = await touchPage.$(`[data-testid="${EYE_TESTID}"]`);
    await eye.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await wait(250);
    await eye.tap();
    await waitVisible(touchPage);
    const outside = await touchPage.evaluate(() => {
      for (let x = 20; x < 300; x += 30) {
        for (const y of [30, 60]) {
          const el = document.elementFromPoint(x, y);
          if (el && !el.closest('a, button, input, select, [data-testid="card-preview"], [inert]')) return { x, y };
        }
      }
      return null;
    });
    if (outside) {
      await touchPage.touchscreen.tap(outside.x, outside.y);
      await wait(450);
    }
    const dismissed = await panelBox(touchPage);
    check(label("outside-tap-dismisses"), !dismissed, { panel: dismissed ? "open" : "closed" });
    await touchPage.close();
    // one panel at a time across two real, owned activations: both eyes must
    // exist, both presses must land on the eye itself, and the second activation
    // must move the single panel to the second eye's card while the first eye
    // collapses. The panel is document-anchored and clamped into the viewport, so
    // on a short viewport it can cover the next eye; the pair is driven at the
    // shortest viewport where a second eye is still reachable, and the hit test
    // fails the case loudly rather than tapping the panel and reading the first
    // card back as an ownership result.
    const reachEye = async (page, eye) => {
      await eye.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await wait(250);
      return eye.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!hit && (hit === el || el.contains(hit));
      });
    };
    let twoEyes = null;
    let onePanel = null;
    let ownership = null;
    let firstReached = null;
    let secondReached = null;
    let secondIndex = null;
    let switchViewport = null;
    for (const height of [300, 844]) {
      const switchPage = await openPage(route, 390, height, { touch: true });
      const eyes = await switchPage.$$(`[data-testid="${EYE_TESTID}"]`);
      twoEyes = eyes.length;
      if (eyes.length < 2) {
        await switchPage.close();
        continue;
      }
      firstReached = await reachEye(switchPage, eyes[0]);
      // a real touch on the touch surface: the tap goes through the touch input
      // pipeline, not a synthetic DOM click
      await eyes[0].tap();
      await wait(450);
      const first = await switchPage.evaluate(() => document.querySelectorAll('[data-testid="card-preview"]').length);
      const firstSrc = await switchPage.evaluate(() => {
        const image = document.querySelector('[data-testid="card-preview-image"]');
        const src = image ? image.getAttribute("src") ?? "" : "";
        return src.slice(src.indexOf("/cards/"));
      });
      // the panel an activation opened can sit over the next eye, so the second
      // target is the first eye the hit test reaches, not a fixed index
      secondIndex = null;
      for (let index = 1; index < eyes.length && index < 12; index += 1) {
        if (await reachEye(switchPage, eyes[index])) {
          secondIndex = index;
          break;
        }
      }
      if (secondIndex === null) {
        await switchPage.close();
        continue;
      }
      switchViewport = height;
      const secondLinkHref = await switchPage.evaluate((index) => {
        const eye = document.querySelectorAll('[data-testid="card-preview-eye"]')[index];
        const link = eye.closest('[data-testid="card-preview-toggle"]')?.previousElementSibling;
        return link && link.tagName === "A" ? link.href : null;
      }, secondIndex);
      // the panel must answer for this eye, which a card swap cannot fake
      const secondCardName = await switchPage.evaluate((index) => {
        const eye = document.querySelectorAll('[data-testid="card-preview-eye"]')[index];
        const label = eye ? eye.getAttribute("aria-label") ?? "" : "";
        const open = /^(.*?) \((.*)\)$/.exec(label);
        return open ? open[2] : null;
      }, secondIndex);
      // a hub-route eye has no card href, so its card id comes from the tile thumbnail
      const secondTileCard = await switchPage.evaluate((index) => {
        const eye = document.querySelectorAll('[data-testid="card-preview-eye"]')[index];
        const link = eye.closest('[data-testid="card-preview-toggle"]')?.previousElementSibling;
        const thumb = link ? link.querySelector("img")?.getAttribute("src") ?? "" : "";
        const match = /\/thumbs\/v\d+\/cards\/([a-z0-9]+)-(\d+)-(\d+)\.webp/.exec(thumb);
        return match ? `${match[1]}-${match[2]}` : null;
      }, secondIndex);
      const cardHrefMatch = /^https:\/\/pocket\.limitlesstcg\.com\/cards\/([A-Za-z0-9-]+)\/(\d+)$/.exec(secondLinkHref ?? "");
      const tileMatch = secondTileCard ? /^(.+)-(\d+)$/.exec(secondTileCard) : null;
      const expectedImage = tileMatch
        ? `/cards/${tileMatch[1]}/${tileMatch[2]}.webp`
        : cardHrefMatch
          ? `/cards/${cardHrefMatch[1].toLowerCase()}/${cardHrefMatch[2].padStart(3, "0")}.webp`
          : null;
      secondReached = await reachEye(switchPage, eyes[secondIndex]);
      await eyes[secondIndex].tap();
      await wait(450);
      // the second panel's card must actually reach the screen: an image whose
      // src matches but which CSS hides still passes an identity check alone
      await switchPage
        .waitForFunction(
          () =>
            document.querySelector('[data-testid="card-preview-image"]')?.getAttribute("data-visible") === "true",
          { timeout: 5000 }
        )
        .catch(() => {});
      const second = await switchPage.evaluate(() => document.querySelectorAll('[data-testid="card-preview"]').length);
      ownership = await switchPage.evaluate((want) => {
        const panel = document.querySelector('[data-testid="card-preview"]');
        const image = panel ? panel.querySelector('[data-testid="card-preview-image"]') : null;
        const src = image ? image.getAttribute("src") ?? "" : "";
        const firstEye = document.querySelectorAll('[data-testid="card-preview-eye"]')[0];
        const trimmed = src.slice(src.indexOf("/cards/"));
        // the card is visible only if nothing up the tree hides it: an ancestor
        // opacity or visibility clamp reads visible on the image itself
        const paints = (element) => {
          let opacity = 1;
          for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
            const style = getComputedStyle(node);
            if (style.visibility === "hidden" || style.visibility === "collapse") return false;
            if (style.display === "none") return false;
            opacity *= Number(style.opacity);
            if (!(opacity > 0)) return false;
          }
          return true;
        };
        return {
          srcMatches: want ? trimmed.includes(want) : false,
          src: trimmed,
          alt: image ? image.getAttribute("alt") : null,
          panelLabel: panel ? panel.getAttribute("aria-label") : null,
          firstEyeOpen: firstEye ? firstEye.getAttribute("data-open") : null,
          imageVisible: image ? image.getAttribute("data-visible") : null,
          imagePainted: image ? paints(image) : false,
          imageBox: image ? { w: image.getBoundingClientRect().width, h: image.getBoundingClientRect().height } : null,
        };
      }, expectedImage);
      // the panel must move to the second activation's card, with the first
      // eye collapsed: one panel before and after, never two
      onePanel =
        firstReached &&
        first === 1 &&
        second === 1 &&
        ownership.firstEyeOpen === "false" &&
        ownership.src !== firstSrc &&
        ownership.imageVisible === "true" &&
        ownership.imagePainted === true &&
        !!ownership.imageBox &&
        ownership.imageBox.w > 0 &&
        ownership.imageBox.h > 0 &&
        (expectedImage
          ? ownership.srcMatches
          : !!secondCardName && ownership.alt === secondCardName && ownership.panelLabel === secondCardName);
      ownership.firstSrc = firstSrc;
      ownership.secondLinkHref = secondLinkHref;
      ownership.secondCardName = secondCardName;
      ownership.expectedImage = expectedImage;
      await switchPage.close();
      // a reachable pair was found at this height, so this attempt is the result:
      // only an unreachable second eye moves on to the taller viewport
      break;
    }
    check(
      label("one-panel-at-a-time"),
      twoEyes >= 2 && onePanel,
      { eyes: twoEyes, onePanel, firstReached, secondReached, secondIndex, viewport: switchViewport, ownership }
    );
    // the link navigation keeps working, proven by a real activation: the
    // expectation is bound to this case's agreed fixture, not to the anchor's
    // current scheme — the guide must reach the B2b/7 card reference and the
    // expansion the lucario deck route, so a guide link rewritten to the
    // expansion destination fails this row. For the external case the first
    // popup request is intercepted before it connects: the browser target
    // auto-attach pauses the new page before its loader starts, Fetch
    // interception is enabled there, and the attempted URL is recorded from
    // the interception event rather than inferred from a dead connection.
    const EXPECTED_HREF = surface === "guide" ? "https://pocket.limitlesstcg.com/cards/B2b/7" : `${origin}/deck/lucario/`;
    const EXPECTED_DESTINATION = surface === "guide" ? "https://pocket.limitlesstcg.com/cards/B2b/7" : "/deck/lucario/";
    // a fresh page keeps the navigation claim independent of the earlier
    // outside tap, which can land on a link after a data refresh.
    const linkPage = await openPage(route, 390, 300, { touch: true });
    const interception = { attemptedUrl: null, intercepted: false, blocked: false };
    const browserSession = await browser.target().createCDPSession();
    await browserSession.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    browserSession.on("Target.attachedToTarget", async ({ sessionId, targetInfo }) => {
      // every new page target is held before its loader starts: the Fetch
      // interception is enabled while it is paused, so the first request —
      // however fast the navigation runs — pauses before connecting
      if (targetInfo.type !== "page") return;
      const session = browserSession.connection().session(sessionId);
      await session
        .send("Fetch.enable", { patterns: [{ urlPattern: "*limitlesstcg*", requestStage: "Request" }] })
        .catch(() => {});
      session.on("Fetch.requestPaused", ({ requestId, request }) => {
        interception.attemptedUrl = request.url;
        interception.intercepted = true;
        session.send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => {});
      });
      await session.send("Runtime.runIfWaitingForDebugger").catch(() => {});
    });
    // the pointer can still sit over the link from the earlier page, so close
    // any panel its arrival opened before the press
    await linkPage.keyboard.press("Escape");
    await wait(300);
    const linkInfo = await linkPage.evaluate((forExpansion) => {
      const scope = document.querySelector('[data-testid="expansion-decks"], main');
      if (!scope) return null;
      // the expansion expectation is the lucario deck route, so the tile under
      // test is the one that names lucario: pressing whichever tile happened to
      // come first tied the expectation to the feed's ordering, and a refreshed
      // feed moved the first tile without moving the expectation. The guide
      // expectation is a card reference and its first toggle is that card.
      const toggles = [...scope.querySelectorAll('[data-testid="card-preview-toggle"]')];
      const toggle = forExpansion
        ? toggles.find((candidate) => /lucario/i.test(candidate.previousElementSibling?.textContent ?? ""))
        : toggles[0];
      const link = toggle ? toggle.previousElementSibling : null;
      if (!link || link.tagName !== "A") return { href: null, missing: "no matching tile" };
      // the tile may sit below the fold: bring it into view before probing
      link.scrollIntoView({ block: "center", behavior: "instant" });
      const r = link.getBoundingClientRect();
      // pick a point inside the link's own hit area: the tile's centre can be
      // covered by the preview toggle
      const candidates = [
        [r.left + r.width / 2, r.top + r.height / 2],
        [r.left + r.width / 2, r.top + 12],
        [r.left + 20, r.top + 12],
        [r.left + 20, r.bottom - 12],
        [r.right - 20, r.bottom - 12],
        [r.left + r.width / 2, r.bottom - 12],
      ];
      for (const [x, y] of candidates) {
        const el = document.elementFromPoint(x, y);
        if (el && el.closest("a") === link) return { href: link.href, x, y };
      }
      return { href: link.href, x: null, y: null };
    }, surface === "expansion");
    const href = linkInfo ? linkInfo.href : null;
    let navigated = null;
    let externalServed = null;
    if (href && linkInfo) {
      const at = { x: linkInfo.x, y: linkInfo.y };
      const external = /^https:/.test(href);
      const expected = EXPECTED_HREF;
      if (at && at.x !== null) {
        if (external) {
          // the press may open the destination even when its load is dead:
          // wait for the target whose URL names it, not the advertised href
          const popupPromise = browser
            .waitForTarget((target) => target.url() === expected, { timeout: 8000 })
            .catch(() => null);
          await linkPage.mouse.click(at.x, at.y);
          const target = await popupPromise;
          navigated = target ? target.url() : null;
          if (target) {
            // the auto-attach interception already holds the first request:
            // give the paused-request handler its moment, then read the
            // popup's served resource count with nothing from the host live
            await wait(1200);
            const popup = await target.page().catch(() => null);
            if (popup) {
              externalServed = await popup
                .evaluate(() =>
                  performance.getEntriesByType("resource").filter((entry) => /limitlesstcg/.test(entry.name)).length
                )
                .catch(() => null);
              await popup.close().catch(() => {});
            }
          }
        } else {
          // an internal destination: the real press drives the SPA route and
          // the address must land exactly on the expected deck route
          await linkPage.mouse.click(at.x, at.y);
          await wait(600);
          navigated = linkPage.url();
        }
      }
      const landed = navigated ? (external ? navigated : new URL(navigated).pathname) : null;
      check(
        label("link-href-resolves"),
        !!href &&
          href === expected &&
          landed === EXPECTED_DESTINATION &&
          (external ? interception.intercepted && interception.attemptedUrl === expected && externalServed === 0 : true),
        {
          href,
          expected,
          navigated,
          tile: linkInfo?.missing ?? "found",
          externalServed,
          intercepted: interception.intercepted,
          attemptedUrl: interception.attemptedUrl,
        }
      );
      await browserSession.send("Target.setAutoAttach", { autoAttach: false }).catch(() => {});
      await browserSession.detach().catch(() => {});
      await linkPage.close();
      await page.close();
      return;
    }
    check(label("link-href-resolves"), false, { href, expected: EXPECTED_HREF, navigated });
    await browserSession.send("Target.setAutoAttach", { autoAttach: false }).catch(() => {});
    await browserSession.detach().catch(() => {});
    await linkPage.close();
    await page.close();
  }
};

const scrollRide = async () => {
  const page = await openPage(GUIDE_ROUTE, 667, 280);
  const eye = await page.$(`[data-testid="${EYE_TESTID}"]`);
  await eye.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await wait(250);
  await eye.evaluate((el) => el.click());
  await waitVisible(page);
  const before = await panelBox(page);
  const scrolledFrom = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.scrollBy(0, 200));
  await wait(350);
  const scrolledTo = await page.evaluate(() => window.scrollY);
  const after = await panelBox(page);
  // the distance is asserted on its own, and the ride is judged against the
  // scroll the page actually made: a page that moves 180px and a panel that
  // jumps another 20px would otherwise pass as a 200px ride
  const moved = scrolledTo - scrolledFrom;
  check(
    "scroll-ride-200px",
    before && after && moved === 200 &&
      Math.abs(after.docTop - before.docTop) < 1.5 &&
      Math.abs(before.top - moved - after.top) < 1.5,
    {
      scrolled: moved,
      docShift: before && after ? r6(after.docTop - before.docTop) : null,
      drift: before && after ? r6(before.top - moved - after.top) : null,
    }
  );
  await page.close();
};

// --- Group 7: the placement changes must keep the eye clear.
const placementChanges = async () => {
  // the error flip with the eye near the viewport top at 320x280: the pinned
  // head's error frame took the eye's centre and the real press hit a span
  {
    const page = await openPage(GUIDE_ROUTE, 320, 280, { hold: "hold" });
    const eyeDocTop = await page.evaluate(() => {
      const eye = document.querySelector(
        '[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]'
      );
      return eye.getBoundingClientRect().top + scrollY;
    });
    await page.evaluate((y) => window.scrollTo(0, y), eyeDocTop - 50);
    await wait(300);
    await pressEye(page);
    await wait(300);
    const pending = await panelBox(page);
    await page.holdImages("fail");
    await page.waitForFunction(() => !!document.querySelector('[data-testid="card-preview-failed"]'), { timeout: 8000 });
    await wait(400);
    const failed = await panelBox(page);
    const hit = await hitEye(page);
    check(
      "error-eye-clear-320x280-eye-top-50",
      pending && failed && pending.eyeCentreInPanel === false && insetOk(failed, 320, 280) && !rectsOverlap(failed, failed.eyeBox) && hit.hit,
      { pending, failed, hit: hit.hit }
    );
    await pressEyeReal(page);
    const closed = !(await panelBox(page));
    check("error-eye-clear-320x280-real-press-closes", closed, { closed });
    await page.close();
  }
  // the capped beside frame grows uncapped into the above placement. The
  // viewport change is the single trusted resize: setViewport delivers one
  // browser resize event and nothing else is dispatched, so no second event
  // can rescue a bad first placement; the room above is measured against the
  // live eye rectangle before the side is asserted, and the frame must sit
  // wholly above the eye with the gap
  {
    const page = await openPage(GUIDE_ROUTE, 320, 340, { hold: "hold" });
    const eyeDocTop = await page.evaluate(() => {
      const eye = document.querySelector(
        '[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]'
      );
      return eye.getBoundingClientRect().top + scrollY;
    });
    // the eye centred in the fold: neither vertical side fits the pending
    // frame, so the opening resolves beside the eye with the width cap
    await page.evaluate((y) => window.scrollTo(0, y), eyeDocTop - 161.67);
    await wait(300);
    await pressEye(page);
    await wait(300);
    const pending = await panelBox(page);
    const pendingBeside = pending && pending.maxWidth !== "" && !rectsOverlap(pending, pending.eyeBox);
    await page.holdImages("continue");
    await waitVisible(page);
    // a real wheel scroll moves the eye down the viewport while the beside
    // frame rides with the article; the eye's new position gives the grown
    // frame room above, which the resize handler's re-placement can use
    const eyeTopMid = await page.evaluate(() => {
      const eye = document.querySelector(
        '[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]'
      );
      return eye.getBoundingClientRect().top;
    });
    // a negative wheel delta scrolls up and moves the eye down the viewport
    await page.mouse.wheel({ deltaY: eyeTopMid - 300 });
    await wait(400);
    // the single trusted resize: the viewport change fires the browser's own
    // resize event once; nothing else is dispatched afterwards
    await page.setViewport({ width: 320, height: 400 });
    await wait(700);
    const after = await panelBox(page);
    const room = after ? after.eyeBox.top - 8 - 6 : null;
    const hit = await hitEye(page);
    check(
      "resize-growth-above-fits",
      pendingBeside &&
        after &&
        after.viewportHeight === 400 &&
        after.maxWidth === "" &&
        insetOk(after, 320, 400) &&
        room !== null &&
        room >= after.height - 0.01 &&
        !rectsOverlap(after, after.eyeBox) &&
        Math.abs(after.eyeBox.top - after.bottom - 6) < 1 &&
        hit.hit,
      { pendingBeside, pending, after, room, hit: hit.hit }
    );
    await pressEyeReal(page);
    const closed = !(await panelBox(page));
    check("resize-growth-above-real-press-closes", closed, { closed });
    await page.close();
  }
  // the earlier overlap position, rechecked separately: with no room above
  // the requirement is a fitting frame and a reachable eye — the side is
  // free, so a capped beside placement satisfies it as before
  {
    const page = await openPage(GUIDE_ROUTE, 320, 340, { hold: "hold" });
    const eyeDocTop = await page.evaluate(() => {
      const eye = document.querySelector(
        '[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]'
      );
      return eye.getBoundingClientRect().top + scrollY;
    });
    await page.evaluate((y) => window.scrollTo(0, y), eyeDocTop - 200);
    await wait(300);
    await pressEye(page);
    await wait(300);
    const pending = await panelBox(page);
    await page.holdImages("continue");
    await waitVisible(page);
    // the single trusted resize: the viewport change fires the browser's own
    // resize event once; nothing else is dispatched afterwards
    await page.setViewport({ width: 320, height: 400 });
    await wait(700);
    const after = await panelBox(page);
    const hit = await hitEye(page);
    check(
      "resize-growth-no-room-fits",
      pending &&
        pending.maxWidth !== "" &&
        after &&
        after.maxWidth !== "" &&
        insetOk(after, 320, 400) &&
        !rectsOverlap(after, after.eyeBox) &&
        hit.hit,
      { pendingCap: pending?.maxWidth, after, hit: hit.hit }
    );
    await pressEyeReal(page);
    const closed = !(await panelBox(page));
    check("resize-growth-no-room-real-press-closes", closed, { closed });
    await page.close();
  }
  // the earlier overlap position with the grown frame measured: at 271.39 the
  // capped frame would fit above, but the box the cleared cap realizes does
  // not, so the placement must hold the capped beside — a capped fit alone is
  // insufficient to justify demotion
  {
    const page = await openPage(GUIDE_ROUTE, 320, 340, { hold: "hold" });
    const eyeDocTop = await page.evaluate(() => {
      const eye = document.querySelector(
        '[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]'
      );
      return eye.getBoundingClientRect().top + scrollY;
    });
    await page.evaluate((y) => window.scrollTo(0, y), eyeDocTop - 161.67);
    await wait(300);
    await pressEye(page);
    await wait(300);
    const pending = await panelBox(page);
    const pendingBeside = pending && pending.maxWidth !== "" && !rectsOverlap(pending, pending.eyeBox);
    await page.holdImages("continue");
    await waitVisible(page);
    const eyeTopMid = await page.evaluate(() => {
      const eye = document.querySelector(
        '[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]'
      );
      return eye.getBoundingClientRect().top;
    });
    // a negative wheel delta scrolls up and moves the eye down the viewport,
    // into the band where the capped box fits above but the grown box does
    // not: that band is what this row is about, and the boundary is asserted
    // below at the same settled geometry
    await page.mouse.wheel({ deltaY: eyeTopMid - 260.39 });
    await wait(400);
    // the single trusted resize: the viewport change fires the browser's own
    // resize event once; nothing else is dispatched afterwards
    await page.setViewport({ width: 320, height: 400 });
    await wait(700);
    const after = await panelBox(page);
    // measurement-only probe: the box the cleared cap realizes, restored
    // before anything else runs, so the detail can compare the room above
    // with the grown frame the placement had to judge. The layout can still
    // be settling right after the resize, so the probe repeats until two
    // consecutive measurements agree
    let grown = null;
    let grownMax = null;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const sample = await page.evaluate(() => {
        const panel = document.querySelector('[data-testid="card-preview"]');
        if (!panel) return null;
        const previous = panel.style.maxWidth;
        panel.style.maxWidth = "";
        const rect = panel.getBoundingClientRect();
        panel.style.maxWidth = previous;
        return { width: rect.width, height: rect.height };
      });
      // the image lays out progressively after the cap clears: the settled
      // height is the final measurement, and the largest transient frame is
      // kept only as detail
      if (sample) {
        grown = sample;
        if (!grownMax || sample.height > grownMax.height) grownMax = sample;
      }
      await wait(150);
    }
    const eyeTop = await page.evaluate(() => {
      const eye = document.querySelector(
        '[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]'
      );
      return eye.getBoundingClientRect().top;
    });
    const roomAbove = eyeTop - 8 - 6;
    const hit = await hitEye(page);
    // the scenario's defining boundary, at this same settled geometry: the
    // capped box fits above, the grown box does not — a run whose room above
    // swallows the grown box has not tested the overlap decision at all
    const boundaryOk =
      after && grown && roomAbove !== null && after.height <= roomAbove + 0.01 && roomAbove < grown.height - 0.01;
    // the grown measurement rides in the detail: the outcome that proves the
    // placement judged it is the capped beside surviving with a clear eye —
    // a capped-fit-only placement would have demoted above and covered the eye
    check(
      "resize-growth-overlap-fits",
      pendingBeside &&
        after &&
        after.maxWidth !== "" &&
        insetOk(after, 320, 400) &&
        !rectsOverlap(after, after.eyeBox) &&
        boundaryOk &&
        hit.hit,
      { pendingCap: pending?.maxWidth, after, grown, grownMax, roomAbove, boundaryOk, hit: hit.hit }
    );
    await pressEyeReal(page);
    const closed = !(await panelBox(page));
    check("resize-growth-overlap-real-press-closes", closed, { closed });
    await page.close();
  }
  // the width-change round trip: a loaded frame that survives two viewport
  // changes with one trusted event per transition and no intervening input.
  // The intermediate reflow re-measures the panel mid-layout, so the return
  // placement must judge the settled geometry, not the transient box
  const resizeRoundtrip = async (intermediate, tag) => {
    const page = await openPage(GUIDE_ROUTE, 320, 340, { hold: "hold" });
    const eyeDocTop = await page.evaluate(() => {
      const eye = document.querySelector(
        '[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]'
      );
      return eye.getBoundingClientRect().top + scrollY;
    });
    await page.evaluate((y) => window.scrollTo(0, y), eyeDocTop - 161.67);
    await wait(300);
    await pressEye(page);
    await wait(300);
    await page.holdImages("continue");
    await waitVisible(page);
    const eyeTopMid = await page.evaluate(() => {
      const eye = document.querySelector(
        '[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]'
      );
      return eye.getBoundingClientRect().top;
    });
    await page.mouse.wheel({ deltaY: eyeTopMid - 200.39 });
    await wait(400);
    const before = await panelBox(page);
    // one trusted event per transition; nothing else runs between them
    await page.setViewport({ width: intermediate.width, height: intermediate.height });
    await wait(700);
    // the intermediate placement must respect that viewport's insets too: a
    // frame that pokes past an edge mid-sequence is not survived
    // the narrower article reflows the eye far above this viewport, so the
    // reachability answer is the panel's cover state at the checkpoint rather
    // than a hit test: scrolling here would move the anchor the return leg
    // resolves against. Presence, clearance and insets come from one read, so
    // a panel that is missing here fails even if the return leg restores it.
    const checkpoint = await eyeUncovered(page);
    const mid = checkpoint.panel;
    const midInset = mid ? insetOk(mid, intermediate.width, intermediate.height) : false;
    // the card must survive the checkpoint, not just the frame: same src as
    // before the resize, loaded, painted and a real box
    const midImageOk =
      !!checkpoint.image &&
      !!before &&
      checkpoint.image.src === (before.imageSrc ?? checkpoint.image.src) &&
      checkpoint.image.visible === "true" &&
      checkpoint.image.painted === true &&
      !checkpoint.pendingShown &&
      !!checkpoint.image.box &&
      checkpoint.image.box.w > 0 &&
      checkpoint.image.box.h > 0;
    // the card must be wholly inside the frame at the checkpoint, not merely a
    // box of the right size: an overflow-clipping panel shows a cropped card
    // that keeps its src, width, height and paint flags
    const fitsInside = (box, frame) =>
      !!box && !!frame &&
      box.top >= frame.top - 1 &&
      box.bottom <= frame.bottom + 1 &&
      box.left >= frame.left - 1 &&
      box.right <= frame.right + 1;
    const midImageFits = fitsInside(checkpoint.image?.box, mid);
    const midOk = !!mid && midInset && checkpoint.uncovered && midImageOk && midImageFits;
    await page.setViewport({ width: 320, height: 400 });
    await wait(900);
    const after = await panelBox(page);
    const hit = await hitEye(page);
    // the return leg must end on the card it opened with: a panel that keeps
    // its bounds while the image goes transparent, swaps or collapses still
    // reports a fit, and the eye can still close it
    const afterImageOk =
      !!after &&
      !!before &&
      !!after.imageSrc &&
      after.imageSrc === before.imageSrc &&
      after.imagePainted === true &&
      !!after.imageBox &&
      after.imageBox.w > 0 &&
      after.imageBox.h > 0;
    check(
      `resize-roundtrip-${tag}-fits`,
      before && before.maxWidth !== "" &&
        mid &&
        midInset &&
        midOk &&
        after &&
        after.viewportWidth === 320 &&
        after.viewportHeight === 400 &&
        afterImageOk &&
        after.imageRect.fits &&
        insetOk(after, 320, 400) &&
        !rectsOverlap(after, after.eyeBox) &&
        hit.hit,
      { before, mid, midInset, midImageOk, midImageFits, checkpoint, after, afterImageOk, hit: hit.hit }
    );
    await pressEyeReal(page);
    const closed = !(await panelBox(page));
    check(`resize-roundtrip-${tag}-real-press-closes`, closed, { closed });
    await page.close();
  };
  await resizeRoundtrip({ width: 390, height: 300 }, "width-390");
  await resizeRoundtrip({ width: 667, height: 280 }, "width-667");
  // the onscreen midpoint: one trusted width change that leaves the eye inside
  // the viewport, so reachability at the checkpoint can be answered by a real
  // hit test rather than by the panel's cover state. Nothing scrolls or resizes
  // between the change and the probe.
  const resizeMidpointHit = async () => {
    const page = await openPage(GUIDE_ROUTE, 667, 280, { hold: "hold" });
    const eyeTopDoc = await page.evaluate(() => {
      const eye = document.querySelector('[data-testid="card-preview-eye"]');
      return eye.getBoundingClientRect().top + scrollY;
    });
    await page.evaluate((y) => window.scrollTo(0, y), eyeTopDoc - 40);
    await wait(300);
    await pressEye(page);
    await wait(300);
    await page.holdImages("continue");
    await waitVisible(page);
    const before = await panelBox(page);
    // the 1 px width change reflows the article by a few px, far less than the
    // 240 px of viewport below the eye: the checkpoint stays onscreen
    await page.setViewport({ width: 668, height: 280 });
    await wait(900);
    const mid = await panelBox(page);
    const midHit = await hitEyeReal(page);
    const midInset = mid ? insetOk(mid, 668, 280) : false;
    const midClear = mid ? !rectsOverlap(mid, mid.eyeBox) : false;
    check(
      "resize-midpoint-eye-is-hit-target",
      !!before &&
        before.viewportWidth === 667 &&
        !!mid &&
        mid.viewportWidth === 668 &&
        midInset &&
        midClear &&
        midHit.hit &&
        midHit.inViewport,
      { before, mid, midInset, midClear, midHit }
    );
    // cover control: an overlay exactly on the eye's own rectangle, touching
    // nothing else, must break the probe above while the panel's four edges are
    // untouched — a row that passes with this in place is not testing the eye
    const cover = await page.evaluate(() => {
      const eye = document.querySelector('[data-testid="card-preview-eye"]');
      const r = eye.getBoundingClientRect();
      const layer = document.createElement("div");
      layer.id = "midpoint-cover";
      layer.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:2147483647;background:rgba(255,0,0,0.4)`;
      document.body.append(layer);
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    });
    const coveredBox = await panelBox(page);
    const coveredHit = await hitEyeReal(page);
    const insetsUnchanged =
      !!mid &&
      !!coveredBox &&
      Math.abs(mid.left - coveredBox.left) < 0.01 &&
      Math.abs(mid.top - coveredBox.top) < 0.01 &&
      Math.abs(mid.right - coveredBox.right) < 0.01 &&
      Math.abs(mid.bottom - coveredBox.bottom) < 0.01;
    await page.evaluate(() => document.getElementById("midpoint-cover")?.remove());
    const restored = await hitEyeReal(page);
    await pressEyeReal(page);
    const closed = !(await panelBox(page));
    check(
      "resize-midpoint-cover-hides-eye",
      insetsUnchanged && coveredHit.hit === false && restored.hit && closed,
      { cover, insetsUnchanged, coveredHit: coveredHit.hit, restored: restored.hit, closed }
    );
    await page.close();
  };
  await resizeMidpointHit();
  // the shim overrides hover and pointer only: every other query is the
  // browser's own list, so its subscriptions keep firing across real resizes
  const mediaSubscriptions = async () => {
    const page = await openPage(GUIDE_ROUTE, 320, 568);
    await page.evaluate(() => {
      const list = matchMedia("(max-width: 900px)");
      const record = { initial: list.matches, events: [] };
      window.__mediaRecord = record;
      list.addEventListener("change", (event) => record.events.push(event.matches));
    });
    await page.setViewport({ width: 1280, height: 800 });
    await wait(500);
    await page.setViewport({ width: 320, height: 568 });
    await wait(500);
    const mouse = await page.evaluate(() => {
      const record = window.__mediaRecord;
      const value = (query) => matchMedia(query).matches;
      return {
        initial: record.initial,
        events: record.events,
        hoverHover: value("(hover: hover)"),
        hoverNone: value("(hover: none)"),
        fine: value("(pointer: fine)"),
        coarse: value("(pointer: coarse)"),
        wide: matchMedia("(min-width: 1000px)").matches,
      };
    });
    const twoChanges = JSON.stringify(mouse.events) === JSON.stringify([false, true]);
    check(
      "media-subscriptions-preserved",
      mouse.initial === true && twoChanges && mouse.hoverHover === true && mouse.hoverNone === false &&
        mouse.fine === true && mouse.coarse === false && mouse.wide === false,
      mouse
    );
    await page.close();
    const touchPage = await openPage(GUIDE_ROUTE, 320, 568, { touch: true });
    const touchValues = await touchPage.evaluate(() => {
      const value = (query) => matchMedia(query).matches;
      return { hoverHover: value("(hover: hover)"), hoverNone: value("(hover: none)"), fine: value("(pointer: fine)"), coarse: value("(pointer: coarse)") };
    });
    check(
      "media-pointer-touch-override",
      touchValues.hoverHover === false && touchValues.hoverNone === true && touchValues.fine === false && touchValues.coarse === true,
      touchValues
    );
    // the eye is the only way to open a preview on a touch surface, so the
    // pressable area must reach a thumb target there; the desktop hit area is
    // measured on the same page type so a coarse-only rule cannot shrink it
    const areaOf = (handle) =>
      handle.evaluate((el) => {
        const eye = el.getBoundingClientRect();
        const style = getComputedStyle(el, "::after");
        const grows = style.content !== "none" && style.position === "absolute";
        const w = Number.parseFloat(style.width) || 0;
        const h = Number.parseFloat(style.height) || 0;
        return {
          eye: { w: eye.width, h: eye.height },
          pressable: grows && w > 0 && h > 0 ? { w, h } : { w: eye.width, h: eye.height },
        };
      });
    const touchEye = await touchPage.$(`[data-testid="${EYE_TESTID}"]`);
    await touchEye.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await wait(250);
    const touchArea = await areaOf(touchEye);
    // the pressable area is measured, not read off the declaration: scan a grid
    // around the control and take the extent where the eye is the topmost hit.
    // Chrome's touch-target adjustment only affects taps, never elementFromPoint,
    // so a declared overlay that does not hit-test cannot pass this.
    const hitExtent = await touchEye.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const hits = (x, y) => {
        const owner = document.elementFromPoint(x, y);
        return !!owner && (owner === el || el.contains(owner));
      };
      if (!hits(cx, cy)) return null;
      const reach = (dx, dy) => {
        let n = 0;
        for (let i = 1; i <= 30; i += 1) {
          if (!hits(cx + dx * i, cy + dy * i)) break;
          n = i;
        }
        return n;
      };
      const left = reach(-1, 0);
      const right = reach(1, 0);
      const up = reach(0, -1);
      const down = reach(0, 1);
      return { w: left + right + 1, h: up + down + 1 };
    });
    // a real tap below the glyph still opens the preview
    const tapTarget = await touchEye.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.bottom + r.height / 2 };
    });
    await touchPage.touchscreen.tap(tapTarget.x, tapTarget.y);
    await wait(400);
    const openedFromOverlay = !!(await panelBox(touchPage));
    check(
      "touch-eye-target-is-aa-sized",
      // WCAG 2.5.8 sets the minimum at 24 by 24. The overlay is that square
      // and nothing larger: every extra pixel is a pixel the line must reserve
      // beside the eye, and reserving it is what breaks the paragraph rhythm.
      touchArea.pressable.w >= 24 &&
        touchArea.pressable.h >= 24 &&
        !!hitExtent &&
        hitExtent.w >= 24 &&
        hitExtent.h >= 24 &&
        openedFromOverlay,
      { ...touchArea, hitExtent, tapTarget, openedFromOverlay }
    );
    await touchPage.close();
    // the overlay must not take taps from the card link it sits after: a tap
    // on the last letters of that link has to reach the link, not the eye
    const clearancePage = await openPage(GUIDE_ROUTE, 320, 568, { touch: true });
    const clearance = await clearancePage.evaluate(() => {
      const eye = document.querySelector('[data-testid="card-preview-eye"]');
      // the card link is a sibling in the table cell, not inside the eye's
      // wrapper, so the cell is the container that holds both
      const cell = eye ? eye.closest("td") : null;
      const link = cell ? cell.querySelector("a[href]") : null;
      if (!eye || !link) return null;
      eye.scrollIntoView({ block: "center", behavior: "instant" });
      const linkRect = link.getBoundingClientRect();
      const eyeRect = eye.getBoundingClientRect();
      const style = getComputedStyle(eye, "::after");
      const overlayWidth = Number.parseFloat(style.width) || eyeRect.width;
      const overlayLeft = eyeRect.left + eyeRect.width / 2 - overlayWidth / 2;
      const overlayTop = eyeRect.top + eyeRect.height / 2 - (Number.parseFloat(style.height) || eyeRect.height) / 2;
      const probeY = linkRect.top + linkRect.height / 2;
      // only sample where the overlay actually exists: below it the link keeps
      // its own hit area, which is not the regression
      const overlapX = Math.min(linkRect.right - 2, overlayLeft + overlayWidth - 1);
      const overlapY = Math.max(probeY, overlayTop + 1);
      const owner = document.elementFromPoint(overlapX, overlapY);
      return {
        gap: Math.round((overlayLeft - linkRect.right) * 100) / 100,
        overlayLeft: Math.round(overlayLeft * 100) / 100,
        overlayTop: Math.round(overlayTop * 100) / 100,
        linkRight: Math.round(linkRect.right * 100) / 100,
        ownerIsLink: !!owner && (link === owner || link.contains(owner)),
        ownerIsEye: !!owner && (owner === eye || eye.contains(owner)),
      };
    });
    check(
      "touch-eye-overlay-clears-preceding-link",
      !!(clearance && clearance.gap >= 0 && clearance.ownerIsLink && !clearance.ownerIsEye),
      clearance
    );
    await clearancePage.close();
    // the mirror case: a card link that starts immediately after an eye owns
    // its own first letters even where that eye's overlay reaches under them
    const followerPage = await openPage(GUIDE_ROUTE, 320, 568, { touch: true });
    const followerDoc = await followerPage.evaluate(() => {
      const eyes = [...document.querySelectorAll('[data-testid="card-preview-eye"]')];
      const links = [...document.querySelectorAll("a[href]")];
      for (const eye of eyes) {
        const box = eye.getBoundingClientRect();
        for (const link of links) {
          if (link.contains(eye) || eye.contains(link)) continue;
          const rect = link.getBoundingClientRect();
          const sameLine = rect.bottom > box.top && rect.top < box.bottom;
          if (sameLine && rect.left - box.right >= -1 && rect.left - box.right < 4) {
            return box.top + window.scrollY;
          }
        }
      }
      return null;
    });
    await followerPage.evaluate((top) => {
      window.scrollTo(0, Math.max(0, top - 120));
    }, followerDoc ?? 0);
    await wait(300);
    const follower = await followerPage.evaluate(() => {
      const eyes = [...document.querySelectorAll('[data-testid="card-preview-eye"]')];
      const links = [...document.querySelectorAll("a[href]")];
      for (const eye of eyes) {
        const box = eye.getBoundingClientRect();
        if (box.top < 8 || box.bottom > window.innerHeight - 8) continue;
        for (const link of links) {
          if (link.contains(eye) || eye.contains(link)) continue;
          const rect = link.getBoundingClientRect();
          const sameLine = rect.bottom > box.top && rect.top < box.bottom;
          const dx = rect.left - box.right;
          if (!sameLine || dx < -1 || dx >= 4) continue;
          // the first letter of the link, at the link's own line height
          const owner = document.elementFromPoint(rect.left + 1, rect.top + rect.height / 2);
          return {
            dx: Math.round(dx * 100) / 100,
            text: (link.textContent || "").slice(0, 16),
            ownerIsLink: !!owner && (owner === link || link.contains(owner)),
            ownerIsEye: !!owner && (owner === eye || eye.contains(owner)),
          };
        }
      }
      return null;
    });
    check(
      "touch-eye-overlay-clears-following-link",
      !!follower && follower.ownerIsLink && !follower.ownerIsEye,
      follower
    );
    await followerPage.close();
    const mousePage = await openPage(GUIDE_ROUTE, 320, 568);
    const mouseEye = await mousePage.$(`[data-testid="${EYE_TESTID}"]`);
    const mouseArea = await areaOf(mouseEye);
    check(
      "fine-pointer-eye-target-stays-compact",
      mouseArea.pressable.w < 44 || mouseArea.pressable.h < 44,
      mouseArea
    );
    await mousePage.close();

    // one paragraph rhythm for every pointer type: the eye sits inline, so any
    // box it adds to the line changes the distance to the next line. A
    // paragraph carrying eyes keeps the pitch of one that carries none, and the
    // coarse pitch set matches the fine one.
    const rhythm = async (width, height, touch) => {
      const page = await openPage(GUIDE_ROUTE, width, height, { touch });
      await wait(700);
      const read = await page.evaluate(() => {
        const tops = (el) => {
          const seen = new Set();
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (!node.nodeValue.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const rect of range.getClientRects()) if (rect.height > 1) seen.add(+rect.top.toFixed(1));
          }
          return [...seen].sort((a, b) => a - b);
        };
        const collect = (withEye) => {
          const pitches = [];
          for (const paragraph of document.querySelectorAll('[data-testid="pilot-guide-article"] p')) {
            const carries = !!paragraph.querySelector('[data-testid="card-preview-eye"]');
            if (carries !== withEye) continue;
            const lines = tops(paragraph);
            for (let i = 1; i < lines.length; i += 1) pitches.push(+(lines[i] - lines[i - 1]).toFixed(1));
          }
          return pitches;
        };
        const withEye = collect(true);
        const without = collect(false);
        // two overlays that overlap open the wrong card, so the nearest pair in
        // one column has to stay at least one overlay apart
        const eyes = [...document.querySelectorAll('[data-testid="card-preview-eye"]')].map((eye) => {
          const box = eye.getBoundingClientRect();
          return { x: box.left + box.width / 2 + scrollX, y: box.top + box.height / 2 + scrollY };
        });
        let nearest = Infinity;
        for (const a of eyes) {
          for (const b of eyes) {
            if (a === b || Math.abs(a.x - b.x) > 40) continue;
            const gap = Math.abs(b.y - a.y);
            if (gap > 0.5 && gap < nearest) nearest = gap;
          }
        }
        const overlay = getComputedStyle(document.querySelector('[data-testid="card-preview-eye"]'), "::after");
        const spread = (values) => (values.length ? +(Math.max(...values) - Math.min(...values)).toFixed(1) : null);
        return {
          eyePitches: [...new Set(withEye)].sort((a, b) => a - b),
          controlPitches: [...new Set(without)].sort((a, b) => a - b),
          eyeSpread: spread(withEye),
          controlSpread: spread(without),
          nearestEye: Number.isFinite(nearest) ? +nearest.toFixed(1) : null,
          overlayHeight: Number.parseFloat(overlay.height) || null,
        };
      });
      await page.close();
      return read;
    };
    const coarseRhythm = await rhythm(390, 844, true);
    const fineRhythm = await rhythm(1280, 900, false);
    // line fronts land at fractional offsets, so the same 27.2px pitch reads
    // 27.1 or 27.2 wherever a paragraph starts. The invariant is a uniform
    // pitch: each group may spread by at most 1px, and the two groups must
    // share the same base pitch within that rounding, so the check compares
    // minimums, not the sampled sets.
    const samePitchSet = (sample) =>
      sample.eyeSpread !== null &&
      sample.controlSpread !== null &&
      sample.eyeSpread <= 1 &&
      sample.controlSpread <= 1 &&
      Math.abs(Math.min(...sample.eyePitches) - Math.min(...sample.controlPitches)) <= 1;
    check(
      "media-line-rhythm-uniform",
      samePitchSet(coarseRhythm) &&
        samePitchSet(fineRhythm) &&
        Math.abs(Math.min(...coarseRhythm.eyePitches) - Math.min(...fineRhythm.eyePitches)) <= 1,
      { coarse: coarseRhythm, fine: fineRhythm }
    );
    check(
      "touch-eye-overlays-take-no-shared-point",
      // the touch overlay is one square per eye; two of them may not share a
      // point, or a tap between two rows opens whichever paints last
      coarseRhythm.overlayHeight !== null &&
        coarseRhythm.nearestEye !== null &&
        coarseRhythm.nearestEye >= coarseRhythm.overlayHeight,
      { nearest: coarseRhythm.nearestEye, overlay: coarseRhythm.overlayHeight }
    );

    // the pinned fixtures answer the catalogue's own URLs only: a card image on
    // a foreign host has to fail, or a feed pointed at the wrong image host
    // would still load here while the deployed browser shows the error. The
    // probe is an image load, not a fetch: a cross-origin fetch fails its CORS
    // check whatever the response, which would hide a fixture being served
    const originPage = await openPage(GUIDE_ROUTE, 390, 844, { touch: true });
    const fixtureOrigins = await originPage.evaluate(async () => {
      const load = (url) =>
        new Promise((resolve) => {
          const image = new Image();
          const done = (ok) => resolve({ ok, w: image.naturalWidth, h: image.naturalHeight });
          image.onload = () => done(true);
          image.onerror = () => done(false);
          image.src = url;
          setTimeout(() => done(false), 4000);
        });
      return {
        local: await load("/cards/b2b/007.webp"),
        foreign: await load("https://wrong-image-host.invalid/cards/b2b/007.webp"),
      };
    });
    await originPage.close();
    const servedLocally = fixtureOrigins.local.ok && fixtureOrigins.local.w > 0;
    const servedForeign = fixtureOrigins.foreign.ok && fixtureOrigins.foreign.w > 0;
    check("media-fixture-rejects-foreign-origin", servedLocally && !servedForeign, fixtureOrigins);
  };
  await mediaSubscriptions();
};

// the complete expected set: a row that is missing, skipped or duplicated
// fails the run even when every recorded row passed
const INTERACTION_CHECKS = [
  "arrival-opens-nothing",
  "first-press-opens",
  "aria-controls-resolves",
  "second-press-closes",
  "tab-link-escape-keeps-focus",
  "link-hover-opens",
  "hover-departure-closes",
  "eye-focus-alone-no-open",
  "escape-closes-without-reopen",
  "outside-tap-dismisses",
  "one-panel-at-a-time",
  "link-href-resolves",
];
const REQUIRED_CHECKS = [
  ...[667, 390, 320].flatMap((w) => [
    `release-${w}-pending-inset`,
    `release-${w}-loaded-inset`,
    `release-${w}-card-whole-undistorted`,
    `release-${w}-eye-reaches-and-closes`,
  ]),
  "release-hidden-loading-lane",
  "release-clipped-loading-lane",
  "release-hidden-image-lane",
  ...["320x280", "390x300", "320x340"].flatMap((s) => [
    `error-${s}-full-message`,
    `error-${s}-inset`,
    `error-${s}-eye-usable`,
  ]),
  "error-320x340-cap-clears-and-reopens",
  "placement-clean-above-1280",
  "above-growth-pending-above-with-room",
  "above-growth-keeps-edge-nearest-eye",
  "placement-clean-below-1280",
  "placement-beside-667-eye-clear",
  "placement-follows-trigger-shift",
  "placement-corrects-shift-below-the-fold",
  "placement-narrow-fallback-cap-scoped",
  "resize-667-to-320x568-fit-and-close",
  "resize-667-to-320x568-contained-before-scroll",
  "scroll-loaded-anchor",
  "scroll-loaded-gap-to-eye",
  "scroll-held-request-anchor",
  "scroll-held-request-gap-to-eye",
  "scroll-excursion-600-release-below-fold",
  "scroll-excursion-600-anchor",
  "scroll-excursion-600-real-press-closes",
  "drift-then-resize-beside-anchored",
  "drift-then-resize-beside-real-press-closes",
  "drift-offscreen-precondition-lane",
  "trigger-shift-2px-anchor",
  "trigger-shift-2px-gap-to-eye",
  "scroll-ride-200px",
  "error-eye-clear-320x280-eye-top-50",
  "error-eye-clear-320x280-real-press-closes",
  "resize-growth-above-fits",
  "resize-growth-above-real-press-closes",
  "resize-growth-overlap-fits",
  "resize-growth-overlap-real-press-closes",
  "resize-roundtrip-width-390-fits",
  "resize-roundtrip-width-390-real-press-closes",
  "resize-roundtrip-width-667-fits",
  "resize-roundtrip-width-667-real-press-closes",
  "resize-midpoint-eye-is-hit-target",
  "resize-midpoint-cover-hides-eye",
  "media-subscriptions-preserved",
  "media-pointer-touch-override",
  "touch-eye-overlay-clears-preceding-link",
  "touch-eye-overlay-clears-following-link",
  "touch-eye-target-is-aa-sized",
  "touch-eye-overlays-take-no-shared-point",
  "media-line-rhythm-uniform",
  "media-fixture-rejects-foreign-origin",
  "fine-pointer-eye-target-stays-compact",
  "resize-growth-no-room-fits",
  "resize-growth-no-room-real-press-closes",
  ...["guide", "expansion"].flatMap((surface) => INTERACTION_CHECKS.map((name) => `interaction-${surface}-${name}`)),
];

const launchStart = performance.now();
try {
  try {
    // the remote card hosts are mapped dead at launch: the gate proves the
    // pinned fixtures and the local build alone are sufficient, and the
    // external popup press is observed to open its destination without any
    // request reaching that host
    browser = await puppeteer.launch({
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--host-resolver-rules=MAP raw.githubusercontent.com 127.0.0.1,MAP pocket.limitlesstcg.com 127.0.0.1,MAP wrong-image-host.invalid 127.0.0.1",
      ],
    });
  } catch (error) {
    // the launcher failure must fail the run with the original diagnostic: a
    // silent 0/0 pass would mask a broken Chromium install
    console.error(`preview-placement-check: browser launch failed: ${error}`);
  }
  timing("browser-launch", performance.now() - launchStart);
  if (browser) {
  const groups = [
    ["stationary-release", stationaryRelease],
    ["release-fault-lanes", releaseFaultLanes],
    ["placements", placements],
    ["error-states", errorStates],
    ["scroll-ride", scrollRide],
    ["placement-changes", placementChanges],
    ["interactions-guide", () => interactions("guide", GUIDE_ROUTE)],
    ["interactions-expansion", () => interactions("expansion", EXPANSION_ROUTE)],
  ];
  const only = onlyArg;
  for (const [name, group] of groups) {
    if (only && !name.includes(only)) continue;
    const groupStart = performance.now();
    try {
      await group();
    } catch (error) {
      // a crashed group is recorded as failed, never skipped silently
      check(`runner-error-${name}`, false, String(error));
    } finally {
      timing(`group-${name}`, performance.now() - groupStart);
    }
  }
  }
} finally {
  // completeness: every expected scenario id exactly once; a required row
  // that is missing, duplicated or skipped is a gate diagnostic, not a
  // scenario row. A --only run is a diagnostic, never a gate: the set
  // diagnostics are skipped and the exit code still reflects the rows run.
  if (!onlyArg) {
  for (const id of REQUIRED_CHECKS) {
    const count = seenCounts.get(id) ?? 0;
    if (count !== 1) gateRow(`required-${id}`, false, `expected exactly once, found ${count}`);
  }
  // set equality: every recorded scenario id must be one the gate expects,
  // whatever it is called — a required- prefix earns no exemption, because a
  // scenario id outside the expected set escapes the run's meaning entirely.
  // Gate diagnostics never enter seenCounts, so this walk is finite
  for (const [id, count] of seenCounts) {
    if (!REQUIRED_CHECKS.includes(id)) {
      gateRow(`required-unexpected-${id}`, false, `not in the required set (found ${count})`);
    }
  }
  // a required row that ran and failed is named here as well, so the gate
  // accounting alone identifies every broken scenario
  for (const id of REQUIRED_CHECKS) {
    const rows = results.filter((r) => r.name === id);
    if (rows.length === 1 && !rows[0].pass) {
      gateRow(`required-${id}`, false, "recorded exactly once but not passing");
    }
  }
  }
  const passed = results.filter((r) => r.pass).length;
  const gateFailed = gateRows.filter((r) => !r.pass);
  console.log(`\n${passed}/${results.length} checks passed`);
  console.log(
    gateFailed.length === 0
      ? "gate: all set diagnostics passed"
      : `gate: ${gateFailed.length} set diagnostic(s) failed`
  );
  if (outFile) writeFileSync(outFile, JSON.stringify(results, null, 2));
  if (outFile) writeFileSync(`${outFile.replace(/\.json$/, "")}-gate.json`, JSON.stringify(gateRows, null, 2));
  if (outFile) writeFileSync(`${outFile.replace(/\.json$/, "")}-timings.json`, JSON.stringify(timings, null, 2));
  await browser?.close();
  server.close();
  // zero checks is never success: a failed launch or a --only that selects no
  // group would otherwise report 0/0 and exit 0, hiding a runner that never ran
  const ranNothing = results.length === 0 || !browser;
  process.exit(!ranNothing && passed === results.length && gateFailed.length === 0 ? 0 : 1);
}
