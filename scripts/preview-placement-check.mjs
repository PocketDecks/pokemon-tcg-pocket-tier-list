#!/usr/bin/env node
// Checked-in Chromium assertions for the card preview placement.
//
// Serves the built dist/ locally and drives the pilot-guide and expansion-list
// surfaces with real browser input. Every control is a named assertion; the
// runner exits 1 when any of them fails and prints a JSON summary. Run after
// `yarn build:site`:
//
//   yarn build:site && yarn check:preview-placement
//
// The controls are regression-tied: the stationary-release group rejects the
// loaded frame clipping past a viewport edge (the beside placement losing its
// stored position), the scroll-anchor groups reject an ordinary scroll or a
// scroll-delayed image load re-placing the open panel, and the interaction
// group rejects press, hover, focus, Escape, dismissal, single-panel,
// aria-controls and navigation regressions on both surfaces.

import puppeteer from "puppeteer";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve, extname } from "node:path";

const outIndex = process.argv.indexOf("--out");
const outFile = outIndex >= 0 ? process.argv[outIndex + 1] : null;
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
    if (!file.startsWith(dist + "/") && file !== dist) throw new Error("path traversal");
    if (statSync(file, { throwIfNoEntry: false })?.isDirectory()) file = resolve(file, "index.html");
    if (!statSync(file, { throwIfNoEntry: false })) file = resolve(dist, "index.html");
    res.setHeader("content-type", mime[extname(file)] ?? "application/octet-stream");
    res.end(readFileSync(file));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve_) => server.listen(0, "127.0.0.1", resolve_));
const origin = `http://127.0.0.1:${server.address().port}`;

const GUIDE_ROUTE = "/deck/mega-charizard-y-ex-b1a-014&charizard-c1-018/";
const EXPANSION_ROUTE = "/expansion-list/a2/";
const EYE_TESTID = "card-preview-eye";
const NATURAL_RATIO = 367 / 512;
const INSET_TOLERANCE = 1;
const results = [];
const seenCounts = new Map();
const gateRows = [];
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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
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
const openPage = async (route, width, height, { touch = false, hold = null } = {}) => {
  const page = await browser.newPage();
  await page.setViewport(touch ? { width, height, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width, height });
  await page.setRequestInterception(true);
  const held = [];
  page.holdImages = (mode) => {
    for (const request of held.splice(0)) {
      if (mode === "fail") request.abort("failed");
      else request.continue();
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
    } else {
      request.continue();
    }
  });
  await page.evaluateOnNewDocument((touch) => {
    const native = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const media = native(query);
      const shimmed = {
        matches: media.matches,
        media: media.media,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      };
      const hoverHover = /hover:\s*hover/.test(query);
      const noneHover = /hover:\s*none/.test(query);
      const coarse = /pointer:\s*coarse/.test(query);
      const fine = /pointer:\s*fine/.test(query);
      if (touch) {
        if (hoverHover || fine) shimmed.matches = false;
        if (noneHover || coarse) shimmed.matches = true;
      } else {
        if (hoverHover || fine) shimmed.matches = true;
        if (noneHover || coarse) shimmed.matches = false;
      }
      return shimmed;
    };
  }, touch);
  await page.goto(origin + route, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(`[data-testid="${EYE_TESTID}"]`);
  await page.evaluate(() => document.fonts.ready);
  await wait(400);
  // the consent banner renders asynchronously and overlays the viewport when
  // it survives: accept it, wait for the accept control to go, and remove any
  // surviving banner root — it is app chrome, not the feature under test
  await page
    .waitForFunction(
      () => [...document.querySelectorAll("button")].some((b) => /Accept All/i.test(b.textContent ?? "")),
      { timeout: 8000 }
    )
    .catch(() => {});
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((b) => /Accept All/i.test(b.textContent ?? ""));
    if (button) button.click();
  });
  await page
    .waitForFunction(
      () => ![...document.querySelectorAll("button")].some((b) => /Accept All/i.test(b.textContent ?? "")),
      { timeout: 8000 }
    )
    .catch(() => {});
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((b) => /Accept All/i.test(b.textContent ?? ""));
    if (!button) return;
    let node = button;
    while (node.parentElement && node.parentElement !== document.body) node = node.parentElement;
    node.remove();
  });
  await wait(300);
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
      imageBox: imageBox ? { w: imageBox.width, h: imageBox.height } : null,
      failedText: failed ? failed.textContent : null,
      pendingText: pending ? pending.textContent : null,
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
const waitVisible = async (page) => {
  await page.waitForFunction(
    () => {
      const image = document.querySelector('[data-testid="card-preview-image"]');
      return image && image.getAttribute("data-visible") === "true";
    },
    { timeout: 30000 }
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
    check(
      `release-${width}-pending-inset`,
      pendingBox && pendingBox.pendingText && insetOk(pendingBox, width, height),
      pendingBox ? { box: pendingBox, insetOk: insetOk(pendingBox, width, height) } : "no panel"
    );
    page.holdImages("continue");
    await waitVisible(page);
    const loadedBox = await panelBox(page);
    check(
      `release-${width}-loaded-inset`,
      loadedBox && loadedBox.imageVisible === "true" && insetOk(loadedBox, width, height),
      loadedBox ? { box: loadedBox, insetOk: insetOk(loadedBox, width, height) } : "no panel"
    );
    const whole =
      loadedBox &&
      loadedBox.imageBox &&
      Math.abs(loadedBox.imageBox.w / loadedBox.imageBox.h - NATURAL_RATIO) < 0.02 &&
      loadedBox.imageBox.w <= loadedBox.width + 0.5 &&
      loadedBox.imageBox.h <= loadedBox.height + 0.5;
    check(`release-${width}-card-whole-undistorted`, whole, loadedBox ? { imageBox: loadedBox.imageBox, ratio: NATURAL_RATIO } : "no panel");
    const hit = await hitEye(page);
    await pressEye(page);
    const closed = await panelBox(page);
    check(`release-${width}-eye-reaches-and-closes`, hit.hit && !closed, { hit: hit.hit, panelAfterPress: closed ? "open" : "closed" });
    await page.close();
  }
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
    check(
      "above-growth-keeps-edge-nearest-eye",
      loadedAbove && Math.abs(loadedAbove.docTop + loadedAbove.height - (eyeTopDoc - 6)) < 1,
      loadedAbove ? { box: loadedAbove, eyeTopDoc } : "no panel"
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
    await page.evaluate(() => {
      document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(400);
    const wide = await panelBox(page);
    check(
      "placement-narrow-fallback-cap-scoped",
      narrow && wide && capped && insetOk(narrow, 320, 568) && wide.maxWidth === "" && insetOk(wide, 1280, 800),
      { narrow, wide }
    );
    await page.close();
  }
  // the panel follows a genuine document shift of its trigger
  {
    const page = await openPage(GUIDE_ROUTE, 1280, 800);
    await page.evaluate(() => {
      document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]').scrollIntoView({ block: "center", behavior: "instant" });
    });
    await wait(250);
    await pressEye(page);
    await waitVisible(page);
    await page.evaluate(() => {
      const wrap = document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-toggle"]');
      const spacer = document.createElement("div");
      spacer.style.height = "120px";
      wrap.parentNode.insertBefore(spacer, wrap);
    });
    await wait(900);
    const after = await panelBox(page);
    const eyeDocBottom = await page.evaluate(() => {
      const eye = document.querySelector('[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"]');
      return eye.getBoundingClientRect().bottom + scrollY;
    });
    check(
      "placement-follows-trigger-shift",
      after && Math.abs(after.docTop - (eyeDocBottom + 6)) < 2,
      { panelDocTop: after ? after.docTop : null, eyeDocBottom, expected: eyeDocBottom + 6 }
    );
    await page.close();
  }
  // the open resize containment and close, before any scroll
  {
    const page = await openPage(GUIDE_ROUTE, 667, 280);
    const eye = await page.$(`[data-testid="${EYE_TESTID}"]`);
    await eye.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await wait(250);
    await eye.evaluate((el) => el.click());
    await waitVisible(page);
    await page.setViewport({ width: 320, height: 568 });
    await wait(600);
    const box = await panelBox(page);
    const hit = await hitEye(page);
    await pressEye(page);
    const closed = await panelBox(page);
    check(
      "resize-667-to-320x568-fit-and-close",
      box && hit.hit && insetOk(box, 320, 568) && !closed,
      box ? { box, hit: hit.hit } : "no panel"
    );
    await page.close();
  }
  // the loaded scroll anchor: the document top rides and returns. The
  // baseline is the measured opening document top — a hard-coded constant
  // breaks on a 2 px trigger shift between environments — so the gap to the
  // eye is asserted separately against the measured eye rectangle
  {
    const page = await openPage(GUIDE_ROUTE, 1280, 800);
    await page.evaluate((y) => window.scrollTo(0, y), 2712);
    await wait(250);
    const eyeDoc = await eyeDocRect(page);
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
      "scroll-loaded-anchor",
      opened && up && back && baseline !== null && Math.abs(up.docTop - baseline) < 1 && Math.abs(back.docTop - baseline) < 1,
      { baseline, up: up?.docTop, back: back?.docTop }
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
    await page.evaluate((y) => window.scrollTo(0, y), 2712);
    await wait(250);
    const eyeDoc = await eyeDocRect(page);
    await pressEye(page);
    await wait(300);
    const pendingOpen = await panelBox(page);
    const baseline = pendingOpen?.docTop ?? null;
    await page.mouse.wheel({ deltaY: -300 });
    await wait(600);
    page.holdImages("continue");
    await waitVisible(page);
    const loadedUp = await panelBox(page);
    await page.mouse.wheel({ deltaY: 300 });
    await wait(700);
    await wait(800);
    const back = await panelBox(page);
    check(
      "scroll-held-request-anchor",
      pendingOpen && loadedUp && back && baseline !== null && Math.abs(loadedUp.docTop - baseline) < 1 && Math.abs(back.docTop - baseline) < 1,
      { baseline, loadedUp: loadedUp?.docTop, back: back?.docTop }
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
    await page.evaluate((y) => window.scrollTo(0, y), 2712);
    await wait(250);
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
  // a harmless 2 px trigger shift must not fail the anchors: the baseline is
  // measured in the same run after the shift and the gap is asserted against
  // the shifted eye, so an environment-level 2 px offset stays green while
  // genuine drift of the frame goes red
  {
    const page = await openPage(GUIDE_ROUTE, 1280, 800);
    await page.evaluate((y) => window.scrollTo(0, y), 2712);
    await wait(250);
    await page.evaluate(() => {
      const article = document.querySelector('[data-testid="pilot-guide-article"]');
      const spacer = document.createElement("div");
      spacer.style.height = "2px";
      article.parentNode.insertBefore(spacer, article);
    });
    await wait(300);
    const eyeDoc = await eyeDocRect(page);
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
      opened && up && back && baseline !== null && Math.abs(up.docTop - baseline) < 1 && Math.abs(back.docTop - baseline) < 1,
      { baseline, up: up?.docTop, back: back?.docTop }
    );
    check(
      "trigger-shift-2px-gap-to-eye",
      opened && eyeDoc && Math.abs(opened.docTop - (eyeDoc.bottom + 6)) < 1,
      { openedDocTop: opened?.docTop, eyeDocBottom: eyeDoc?.bottom }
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
      box && box.failedText === "Card image could not be loaded.",
      box ? { text: box.failedText } : "no panel"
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
    await pressEye(page);
    const closedBox = await panelBox(page);
    page.holdImages("continue");
    await pressEye(page);
    await waitVisible(page);
    const reopened = await panelBox(page);
    check(
      "error-320x340-cap-clears-and-reopens",
      pending && failed && capCleared && !closedBox && reopened && reopened.imageVisible === "true",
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
    await pressEye(page);
    const first = await panelBox(page);
    check(label("first-press-opens"), !!first, { panel: first ? "open" : "closed" });
    const ariaOk = await page.evaluate(() => {
      const eye = document.querySelector('[data-testid="card-preview-eye"]');
      const id = eye.getAttribute("aria-controls");
      return !!id && !!document.getElementById(id);
    });
    check(label("aria-controls-resolves"), ariaOk, null);
    await pressEye(page);
    const second = await panelBox(page);
    check(label("second-press-closes"), !second, { panel: second ? "open" : "closed" });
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
    // one panel at a time across two eyes
    const twoEyes = await touchPage.evaluate(() => document.querySelectorAll('[data-testid="card-preview-eye"]').length);
    let onePanel = null;
    if (twoEyes >= 2) {
      const eyes = await touchPage.$$(`[data-testid="${EYE_TESTID}"]`);
      await eyes[0].evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await wait(200);
      await eyes[0].evaluate((el) => el.click());
      await wait(400);
      const first = await touchPage.evaluate(() => document.querySelectorAll('[data-testid="card-preview"]').length);
      await eyes[1].evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await wait(200);
      await eyes[1].evaluate((el) => el.click());
      await wait(400);
      const second = await touchPage.evaluate(() => document.querySelectorAll('[data-testid="card-preview"]').length);
      onePanel = first === 1 && second === 1;
    }
    check(label("one-panel-at-a-time"), twoEyes < 2 ? true : onePanel, { eyes: twoEyes, onePanel });
    // the link navigation keeps working
    const href = await touchPage.evaluate(() => {
      const scope = document.querySelector('[data-testid="expansion-decks"], main');
      const toggle = scope ? scope.querySelector('[data-testid="card-preview-toggle"]') : null;
      const link = toggle ? toggle.previousElementSibling : null;
      return link && link.tagName === "A" ? link.href : null;
    });
    check(label("link-href-resolves"), !!href, { href });
    await touchPage.close();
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
  await page.evaluate(() => window.scrollBy(0, 200));
  await wait(350);
  const after = await panelBox(page);
  check(
    "scroll-ride-200px",
    before && after && Math.abs(before.top - 200 - after.top) < 1.5,
    { drift: before && after ? r6(before.top - 200 - after.top) : null }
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
    // a negative wheel delta scrolls up and moves the eye down the viewport
    await page.mouse.wheel({ deltaY: eyeTopMid - 271.39 });
    await wait(400);
    // the single trusted resize: the viewport change fires the browser's own
    // resize event once; nothing else is dispatched afterwards
    await page.setViewport({ width: 320, height: 400 });
    await wait(700);
    const after = await panelBox(page);
    // measurement-only probe: the box the cleared cap realizes, restored
    // before anything else runs, so the detail can compare the room above
    // with the grown frame the placement had to judge
    const grown = await page.evaluate(() => {
      const panel = document.querySelector('[data-testid="card-preview"]');
      if (!panel) return null;
      const previous = panel.style.maxWidth;
      panel.style.maxWidth = "";
      const rect = panel.getBoundingClientRect();
      panel.style.maxWidth = previous;
      return { width: rect.width, height: rect.height };
    });
    const eyeTop = await page.evaluate(() => {
      const eye = document.querySelector(
        '[data-testid="pilot-guide-article"] [data-testid="card-preview-eye"], [data-testid="card-preview-eye"]'
      );
      return eye.getBoundingClientRect().top;
    });
    const roomAbove = eyeTop - 8 - 6;
    const hit = await hitEye(page);
    check(
      "resize-growth-overlap-fits",
      pendingBeside &&
        after &&
        after.maxWidth !== "" &&
        grown &&
        roomAbove < grown.height - 0.01 &&
        insetOk(after, 320, 400) &&
        !rectsOverlap(after, after.eyeBox) &&
        hit.hit,
      { pendingCap: pending?.maxWidth, after, grown, roomAbove, hit: hit.hit }
    );
    await pressEyeReal(page);
    const closed = !(await panelBox(page));
    check("resize-growth-overlap-real-press-closes", closed, { closed });
    await page.close();
  }
};

// the complete expected set: a row that is missing, skipped or duplicated
// fails the run even when every recorded row passed
const INTERACTION_CHECKS = [
  "arrival-opens-nothing",
  "first-press-opens",
  "aria-controls-resolves",
  "second-press-closes",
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
  "placement-narrow-fallback-cap-scoped",
  "resize-667-to-320x568-fit-and-close",
  "scroll-loaded-anchor",
  "scroll-loaded-gap-to-eye",
  "scroll-held-request-anchor",
  "scroll-held-request-gap-to-eye",
  "scroll-excursion-600-release-below-fold",
  "scroll-excursion-600-anchor",
  "scroll-excursion-600-real-press-closes",
  "trigger-shift-2px-anchor",
  "trigger-shift-2px-gap-to-eye",
  "scroll-ride-200px",
  "error-eye-clear-320x280-eye-top-50",
  "error-eye-clear-320x280-real-press-closes",
  "resize-growth-above-fits",
  "resize-growth-above-real-press-closes",
  "resize-growth-overlap-fits",
  "resize-growth-overlap-real-press-closes",
  "resize-growth-no-room-fits",
  "resize-growth-no-room-real-press-closes",
  ...["guide", "expansion"].flatMap((surface) => INTERACTION_CHECKS.map((name) => `interaction-${surface}-${name}`)),
];

try {
  try {
    browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  } catch (error) {
    // the launcher failure must fail the run with the original diagnostic: a
    // silent 0/0 pass would mask a broken Chromium install
    console.error(`preview-placement-check: browser launch failed: ${error}`);
  }
  if (browser) {
  const groups = [
    ["stationary-release", stationaryRelease],
    ["placements", placements],
    ["error-states", errorStates],
    ["scroll-ride", scrollRide],
    ["placement-changes", placementChanges],
    ["interactions-guide", () => interactions("guide", GUIDE_ROUTE)],
    ["interactions-expansion", () => interactions("expansion", EXPANSION_ROUTE)],
  ];
  for (const [name, group] of groups) {
    try {
      await group();
    } catch (error) {
      // a crashed group is recorded as failed, never skipped silently
      check(`runner-error-${name}`, false, String(error));
    }
  }
  }
} finally {
  // completeness: every expected scenario id exactly once; a required row
  // that is missing, duplicated or skipped is a gate diagnostic, not a
  // scenario row
  for (const id of REQUIRED_CHECKS) {
    const count = seenCounts.get(id) ?? 0;
    if (count !== 1) gateRow(`required-${id}`, false, `expected exactly once, found ${count}`);
  }
  // set equality: every recorded scenario id must be one the gate expects,
  // whatever it is called — a required- prefix earns no exemption, because a
  // scenario id outside the expected set escapes the run's meaning entirely.
  // Gate diagnostics never enter seenCounts, so this walk is finite
  for (const [id, count] of [...seenCounts]) {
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
  await browser?.close();
  server.close();
  process.exit(passed === results.length && gateFailed.length === 0 ? 0 : 1);
}
