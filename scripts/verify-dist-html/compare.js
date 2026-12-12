// scripts/verify-dist-html/compare.js
// The comparison page must be captured with its head-to-head section already
// resolved from matchup data, never with a loading or error placeholder, and
// with at least one usable sample behind the selected decks.
const { LOCALE_ENTRY_PREFIXES } = require("./shared");

const COMPARE_ENTRY = "compare/index.html";
const HEAD_TO_HEAD_ATTR = /data-compare-head-to-head=["']([^"']*)["']/i;
const SAMPLE_COUNT_ATTR = /data-compare-samples=["'](\d+)["']/i;

const comparePageIssues = (dist) =>
  LOCALE_ENTRY_PREFIXES.flatMap((prefix) => {
    const entry = `${prefix}${COMPARE_ENTRY}`;
    if (!dist.has(entry)) return [`${entry}: missing`];
    const html = dist.read(entry);
    const state = html.match(HEAD_TO_HEAD_ATTR);
    if (state === null) return [`${entry}: no head-to-head section`];
    if (state[1] !== "ready") return [`${entry}: head-to-head captured as ${state[1]}`];
    const samples = html.match(SAMPLE_COUNT_ATTR);
    if (samples === null) return [`${entry}: no recorded sample count`];
    if (Number(samples[1]) < 1) return [`${entry}: no usable samples`];
    return [];
  });

module.exports = { comparePageIssues };
