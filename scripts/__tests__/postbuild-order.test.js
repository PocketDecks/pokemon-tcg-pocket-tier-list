const test = require("node:test");
const assert = require("node:assert/strict");
const { scripts } = require("../../package.json");

void test("deck hubs prerender from the shell before the route prerender overwrites index.html", () => {
  const steps = scripts["postbuild:site"].split("&&").map((step) => step.trim());
  const position = (script) => steps.findIndex((step) => step.endsWith(`scripts/${script}`));
  assert.ok(position("prerender-deck-hubs-cli.mjs") >= 0);
  assert.ok(position("prerender-deck-hubs-cli.mjs") < position("prerender-routes-cli.mjs"));
});
