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
  assert.equal(
    workflow.jobs.frontend.steps[0].run,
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
