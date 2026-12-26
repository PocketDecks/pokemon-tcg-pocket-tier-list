const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const yaml = require("js-yaml");
const { checkShardResults } = require("../frontend-shard-gate.mjs");

const workflow = yaml.load(
  fs.readFileSync(path.resolve(__dirname, "../../.github/workflows/ci.yml"), "utf8")
);

test("frontend gates on both Vitest shards and always reports their outcome", () => {
  assert.deepStrictEqual(workflow.jobs.frontend.needs, ["frontend-vitest-1", "frontend-vitest-2"]);
  assert.equal(workflow.jobs.frontend.if, "always()");
  const steps = workflow.jobs.frontend.steps;
  const gateIndex = steps.findIndex((step) => step.name === "Check Vitest shard outcomes");
  assert.ok(gateIndex > 0);
  assert.ok(steps.slice(0, gateIndex).some((step) => step.uses?.startsWith("actions/checkout@")));
  assert.equal(
    steps[gateIndex].run,
    "node scripts/frontend-shard-gate.mjs \"$SHARD_1\" \"$SHARD_2\""
  );
  for (const id of ["frontend", "frontend-vitest-1", "frontend-vitest-2"]) {
    assert.equal(workflow.jobs[id]["timeout-minutes"] > 0, true);
  }
});

test("failed, cancelled, skipped and missing shards fail the frontend gate", () => {
  assert.equal(checkShardResults(["success", "success"]), true);
  for (const results of [
    ["failure", "success"],
    ["success", "cancelled"],
    ["success", "skipped"],
    ["success"],
    [],
    ["success", "success", "success"],
  ]) {
    assert.equal(checkShardResults(results), false, JSON.stringify(results));
  }
});
