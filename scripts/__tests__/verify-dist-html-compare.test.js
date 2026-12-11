const test = require("node:test");
const assert = require("node:assert");
const { comparePageIssues } = require("../verify-dist-html/compare");

const fakeDist = (pages) => ({
  has: (entry) => Object.hasOwn(pages, entry),
  read: (entry) => pages[entry],
});

const page = (state) => `<html><body><section data-compare-head-to-head="${state}"></section></body></html>`;

test("passes when both locales captured the head-to-head section as ready", () => {
  const dist = fakeDist({
    "compare/index.html": page("ready"),
    "ja/compare/index.html": page("ready"),
  });
  assert.deepStrictEqual(comparePageIssues(dist), []);
});

test("flags a locale captured while the matchup data was still loading", () => {
  const dist = fakeDist({
    "compare/index.html": page("ready"),
    "ja/compare/index.html": page("loading"),
  });
  assert.deepStrictEqual(comparePageIssues(dist), [
    "ja/compare/index.html: head-to-head captured as loading",
  ]);
});

test("flags a locale captured after the matchup request failed", () => {
  const dist = fakeDist({
    "compare/index.html": page("error"),
    "ja/compare/index.html": page("ready"),
  });
  assert.deepStrictEqual(comparePageIssues(dist), [
    "compare/index.html: head-to-head captured as error",
  ]);
});

test("flags a captured page with no head-to-head marker", () => {
  const dist = fakeDist({
    "compare/index.html": "<html><body></body></html>",
    "ja/compare/index.html": page("ready"),
  });
  assert.deepStrictEqual(comparePageIssues(dist), [
    "compare/index.html: no head-to-head section",
  ]);
});

test("flags a locale whose comparison page was never written", () => {
  const dist = fakeDist({ "compare/index.html": page("ready") });
  assert.deepStrictEqual(comparePageIssues(dist), ["ja/compare/index.html: missing"]);
});
