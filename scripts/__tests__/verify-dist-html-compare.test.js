const test = require("node:test");
const assert = require("node:assert");
const { comparePageIssues } = require("../verify-dist-html/compare");

const fakeDist = (pages) => ({
  has: (entry) => Object.hasOwn(pages, entry),
  read: (entry) => pages[entry],
});

const page = (state, samples = 3, ranking = "share") =>
  `<html><body><section data-compare-head-to-head="${state}" data-compare-samples="${samples}" data-compare-ranking="${ranking}"></section></body></html>`;

void test("passes when both locales captured the head-to-head section as ready", () => {
  const dist = fakeDist({
    "compare/index.html": page("ready"),
    "ja/compare/index.html": page("ready"),
  });
  assert.deepStrictEqual(comparePageIssues(dist), []);
});

void test("flags a locale captured while the matchup data was still loading", () => {
  const dist = fakeDist({
    "compare/index.html": page("ready"),
    "ja/compare/index.html": page("loading", 0),
  });
  assert.deepStrictEqual(comparePageIssues(dist), [
    "ja/compare/index.html: head-to-head captured as loading",
  ]);
});

void test("flags a locale captured after the matchup request failed", () => {
  const dist = fakeDist({
    "compare/index.html": page("error", 0),
    "ja/compare/index.html": page("ready"),
  });
  assert.deepStrictEqual(comparePageIssues(dist), [
    "compare/index.html: head-to-head captured as error",
  ]);
});

void test("flags a captured page with no head-to-head marker", () => {
  const dist = fakeDist({
    "compare/index.html": "<html><body></body></html>",
    "ja/compare/index.html": page("ready"),
  });
  assert.deepStrictEqual(comparePageIssues(dist), [
    "compare/index.html: no head-to-head section",
  ]);
});

void test("flags a locale whose comparison page was never written", () => {
  const dist = fakeDist({ "compare/index.html": page("ready") });
  assert.deepStrictEqual(comparePageIssues(dist), ["ja/compare/index.html: missing"]);
});

void test("flags a snapshot captured from a request that carried no usable samples", () => {
  const dist = fakeDist({
    "compare/index.html": page("ready", 0),
    "ja/compare/index.html": page("ready", 4),
  });
  assert.deepStrictEqual(comparePageIssues(dist), [
    "compare/index.html: no usable samples",
  ]);
});

void test("flags a snapshot that records the resolved section but no sample count", () => {
  const dist = fakeDist({
    "compare/index.html":
      '<html><body><section data-compare-head-to-head="ready"></section></body></html>',
    "ja/compare/index.html": page("ready"),
  });
  assert.deepStrictEqual(comparePageIssues(dist), [
    "compare/index.html: no recorded sample count",
  ]);
});

void test("flags markers split across two elements", () => {
  const dist = fakeDist({
    "compare/index.html":
      '<html><body><section data-compare-head-to-head="ready"></section><aside data-compare-samples="3"></aside></body></html>',
    "ja/compare/index.html": page("ready"),
  });
  assert.deepStrictEqual(comparePageIssues(dist), [
    "compare/index.html: no recorded sample count",
  ]);
});

void test("flags markers that only exist inside a comment", () => {
  const dist = fakeDist({
    "compare/index.html":
      '<html><body><!-- <section data-compare-head-to-head="ready" data-compare-samples="3"></section> --></body></html>',
    "ja/compare/index.html": page("ready"),
  });
  assert.deepStrictEqual(comparePageIssues(dist), [
    "compare/index.html: no head-to-head section",
  ]);
});

void test("flags a ready snapshot with no ranking source recorded", () => {
  const dist = fakeDist({
    "compare/index.html":
      '<html><body><section data-compare-head-to-head="ready" data-compare-samples="3"></section></body></html>',
    "ja/compare/index.html": page("ready"),
  });
  assert.deepStrictEqual(comparePageIssues(dist), [
    "compare/index.html: no recorded ranking source",
  ]);
});

void test("accepts a samples-ranked snapshot with usable samples", () => {
  const dist = fakeDist({
    "compare/index.html": page("ready", 3, "samples"),
    "ja/compare/index.html": page("ready", 3, "samples"),
  });
  assert.deepStrictEqual(comparePageIssues(dist), []);
});

void test("accepts a comparison with no mutual games but usable opponent samples", () => {
  const dist = fakeDist({
    "compare/index.html": page("ready", 2),
    "ja/compare/index.html": page("ready", 6),
  });
  assert.deepStrictEqual(comparePageIssues(dist), []);
});
