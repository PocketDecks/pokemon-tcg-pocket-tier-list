// scripts/verify-dist-html/compare.js
// The comparison page must be captured with its head-to-head section already
// resolved from matchup data, never with a loading or error placeholder.
const { LOCALE_ENTRY_PREFIXES } = require("./shared");

const COMPARE_ENTRY = "compare/index.html";
const HEAD_TO_HEAD_ATTR = /data-compare-head-to-head=["']([^"']*)["']/i;

const comparePageIssues = (dist) =>
  LOCALE_ENTRY_PREFIXES.flatMap((prefix) => {
    const entry = `${prefix}${COMPARE_ENTRY}`;
    if (!dist.has(entry)) return [`${entry}: missing`];
    const state = dist.read(entry).match(HEAD_TO_HEAD_ATTR);
    if (state === null) return [`${entry}: no head-to-head section`];
    return state[1] === "ready" ? [] : [`${entry}: head-to-head captured as ${state[1]}`];
  });

module.exports = { comparePageIssues };
