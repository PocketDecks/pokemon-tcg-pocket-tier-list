// scripts/verify-dist-html/modulepreloads.js
// Modulepreload drift checks against the built template.
const { deckDetailEntries } = require("./shared");
const { byCodeUnit } = require("../compare");

const collectModulepreloads = (html) =>
  [...html.matchAll(/<link\b[^>]*>/gi)].flatMap((match) => {
    const tag = match[0];
    if (!/rel=["']modulepreload["']/i.test(tag)) return [];
    const href = (tag.match(/href=["']([^"']*)["']/i) || [])[1];
    return href !== undefined ? [href] : [];
  });

const templateModulepreloads = (dist) => {
  const template = deckDetailEntries(dist)[0] ?? (dist.has("index.html") ? "index.html" : undefined);
  return new Set(template === undefined ? [] : collectModulepreloads(dist.read(template)));
};

const sameSet = (a, b) =>
  a.length === b.length && a.every((value, index) => value === b[index]);

const modulepreloadDrift = (dist, templateHrefs = templateModulepreloads(dist)) => {
  const expected = [...templateHrefs].sort(byCodeUnit);
  return dist.htmlFiles().flatMap((entry) => {
    const actual = [...new Set(collectModulepreloads(dist.read(entry)))].sort(byCodeUnit);
    return sameSet(actual, expected)
      ? []
      : [`${entry}: ${actual.join(", ")}`];
  });
};

module.exports = {
  collectModulepreloads,
  templateModulepreloads,
  sameSet,
  modulepreloadDrift,
};
