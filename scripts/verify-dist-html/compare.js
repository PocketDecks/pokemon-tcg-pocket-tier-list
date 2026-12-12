const { JSDOM } = require("jsdom");
const { LOCALE_ENTRY_PREFIXES } = require("./shared");

const COMPARE_ENTRY = "compare/index.html";
const HEAD_TO_HEAD_SELECTOR = "[data-compare-head-to-head]";

const comparePageIssues = (dist) =>
  LOCALE_ENTRY_PREFIXES.flatMap((prefix) => {
    const entry = `${prefix}${COMPARE_ENTRY}`;
    if (!dist.has(entry)) return [`${entry}: missing`];
    const html = dist.read(entry);
    const section = new JSDOM(html).window.document.querySelector(HEAD_TO_HEAD_SELECTOR);
    if (section === null) return [`${entry}: no head-to-head section`];
    const state = section.getAttribute("data-compare-head-to-head");
    if (state !== "ready") return [`${entry}: head-to-head captured as ${state}`];
    const samples = section.getAttribute("data-compare-samples");
    if (samples === null) return [`${entry}: no recorded sample count`];
    if (!/^\d+$/.test(samples) || Number(samples) < 1) return [`${entry}: no usable samples`];
    const ranking = section.getAttribute("data-compare-ranking");
    if (ranking !== "share" && ranking !== "samples") return [`${entry}: no recorded ranking source`];
    return [];
  });

module.exports = { comparePageIssues };
