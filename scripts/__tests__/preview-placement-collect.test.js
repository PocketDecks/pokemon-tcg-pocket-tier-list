const test = require("node:test");
const assert = require("node:assert/strict");
const { collectPlacementResults } = require("../preview-placement-collect.mjs");
const { REQUIRED_CHECKS } = require("../preview-placement-required.mjs");

const PASS = (name, group = "g1") => ({ name, pass: true, detail: null, group });
const base = (rows = REQUIRED_CHECKS.map((name) => PASS(name))) => [
  { name: "g1", exitCode: 0, rows, timings: [], stderr: "" },
];

const rejects = (reports, pattern) => {
  const result = collectPlacementResults(reports, REQUIRED_CHECKS);
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), pattern);
};

void test("full required set passes exactly once", () => {
  assert.ok(REQUIRED_CHECKS.length >= 90);
  const result = collectPlacementResults(base(), REQUIRED_CHECKS);
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assert.equal(result.count, REQUIRED_CHECKS.length);
});

void test("missing, duplicate and extra scenario ids fail", () => {
  const missing = REQUIRED_CHECKS.slice(1).map((name) => PASS(name));
  rejects(base(missing), /required-.*expected exactly once, found 0/);

  const duplicate = [...REQUIRED_CHECKS.map((name) => PASS(name)), PASS(REQUIRED_CHECKS[0], "g2")];
  rejects(base(duplicate), /expected exactly once, found 2/);

  const extra = [...REQUIRED_CHECKS.map((name) => PASS(name)), PASS("unexpected-check", "g2")];
  rejects(base(extra), /required-unexpected-unexpected-check/);
});

void test("failed rows, group crashes and browser errors fail", () => {
  const failed = REQUIRED_CHECKS.map((name) => ({ ...PASS(name), pass: name === REQUIRED_CHECKS[0] ? false : true }));
  rejects(base(failed), /failed-/);

  const crash = [{ name: "g1", exitCode: 0, rows: [PASS("runner-error-g1")], timings: [], stderr: "" }];
  rejects(crash, /runner-error-g1/);

  const browser = base();
  browser[0].stderr = "preview-placement-check: browser launch failed: spawn ENOENT";
  rejects(browser, /browser or runner error/);

  const badExit = base();
  badExit[0].exitCode = 1;
  rejects(badExit, /exit 1/);
});
