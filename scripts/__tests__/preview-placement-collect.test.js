const test = require("node:test");
const assert = require("node:assert/strict");
const { collectPlacementResults } = require("../preview-placement-collect.mjs");
const { REQUIRED_CHECKS } = require("../preview-placement-required.mjs");

const PASS = (name, group = "g1") => ({ name, pass: true, detail: null, group });
const base = (rows = REQUIRED_CHECKS.map((name) => PASS(name))) => [
  { name: "g1", exitCode: 0, rows, timings: [], stderr: "" },
];

test("full required set passes exactly once", () => {
  assert.ok(REQUIRED_CHECKS.length >= 90);
  const result = collectPlacementResults(base(), REQUIRED_CHECKS);
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assert.equal(result.count, REQUIRED_CHECKS.length);
});

test("missing, duplicate and extra scenario ids fail", () => {
  const missing = REQUIRED_CHECKS.slice(1).map((name) => PASS(name));
  assert.match(collectPlacementResults(base(missing), REQUIRED_CHECKS).errors.join("\n"), /required-.*expected exactly once, found 0/);

  const duplicate = [...REQUIRED_CHECKS.map((name) => PASS(name)), PASS(REQUIRED_CHECKS[0], "g2")];
  assert.match(collectPlacementResults(base(duplicate), REQUIRED_CHECKS).errors.join("\n"), /expected exactly once, found 2/);

  const extra = [...REQUIRED_CHECKS.map((name) => PASS(name)), PASS("unexpected-check", "g2")];
  assert.match(collectPlacementResults(base(extra), REQUIRED_CHECKS).errors.join("\n"), /required-unexpected-unexpected-check/);
});

test("failed rows, group crashes and browser errors fail", () => {
  const failed = REQUIRED_CHECKS.map((name) => ({ ...PASS(name), pass: name === REQUIRED_CHECKS[0] ? false : true }));
  assert.match(collectPlacementResults(base(failed), REQUIRED_CHECKS).errors.join("\n"), /failed-/);

  const crash = [{ name: "g1", exitCode: 0, rows: [PASS("runner-error-g1")], timings: [], stderr: "" }];
  assert.match(collectPlacementResults(crash, REQUIRED_CHECKS).errors.join("\n"), /runner-error-g1/);

  const browser = base();
  browser[0].stderr = "preview-placement-check: browser launch failed: spawn ENOENT";
  assert.match(collectPlacementResults(browser, REQUIRED_CHECKS).errors.join("\n"), /browser or runner error/);

  const badExit = base();
  badExit[0].exitCode = 1;
  assert.match(collectPlacementResults(badExit, REQUIRED_CHECKS).errors.join("\n"), /exit 1/);
});
