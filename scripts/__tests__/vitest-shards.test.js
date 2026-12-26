const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createHash } = require("node:crypto");
const yaml = require("js-yaml");
const { collectShardReports, clearPreviousResults } = require("../vitest-shards.mjs");

const workflow = yaml.load(
  fs.readFileSync(path.resolve(__dirname, "../../.github/workflows/ci.yml"), "utf8")
);

const report = (cases, file = "/repo/src/app/__tests__/sample.test.ts") => ({
  testResults: [
    {
      name: file,
      assertionResults: cases.map(([fullName, status]) => ({ fullName, status })),
    },
  ],
});

test("frontend starts Vitest shards before other checks and always collects them", () => {
  assert.deepStrictEqual(Object.keys(workflow.jobs).sort(), [
    "actionlint",
    "analysis",
    "frontend",
    "kofi",
    "premium",
  ]);
  const steps = workflow.jobs.frontend.steps;
  const startIndex = steps.findIndex((step) => step.name === "Start Vitest shards");
  const collectIndex = steps.findIndex((step) => step.name === "Collect Vitest shards");
  assert.ok(startIndex > 0);
  assert.equal(collectIndex, steps.length - 1);
  assert.equal(steps[collectIndex].if, "always()");
  assert.match(steps[startIndex].run, /--start/);
  assert.match(steps[collectIndex].run, /--collect/);
});

test("two-shard union preserves file, case name and outcome", () => {
  const shard1 = report([["case A", "passed"]], "/repo/src/app/__tests__/sample.test.ts");
  const shard2 = report([["case A", "passed"]], "/repo/src/lib/__tests__/other.test.ts");
  const collected = collectShardReports([shard1, shard2]);
  assert.equal(collected.ok, true);
  assert.equal(collected.count, 2);
  const expectedRows = [
    "__tests__/sample.test.ts\tcase A\tpassed",
    "__tests__/other.test.ts\tcase A\tpassed",
  ];
  const expectedDigest = createHash("sha256").update([...expectedRows].sort().join("\n")).digest("hex");
  assert.equal(collected.digest, expectedDigest);
});

test("failed, missing, duplicate and extra shard controls fail collection", () => {
  const good = report([["case A", "passed"]]);
  const second = report([["case B", "passed"]]);
  assert.equal(collectShardReports([good, second]).ok, true);
  assert.match(collectShardReports([good, null]).errors.join("\n"), /missing or empty report/);
  assert.match(collectShardReports([good, good]).errors.join("\n"), /duplicate case across shards/);
  assert.match(
    collectShardReports([good, report([["case B", "failed"]])]).errors.join("\n"),
    /case B/
  );
});

test("clearing a shard directory removes previous reports and completion marker", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vitest-shards-"));
  for (const name of ["done.json", "pids.json", "shard-1.json", "shard-2.log"]) {
    fs.writeFileSync(path.join(dir, name), "{}");
  }
  fs.writeFileSync(path.join(dir, "keep.txt"), "keep");
  clearPreviousResults(dir);
  assert.deepEqual(fs.readdirSync(dir), ["keep.txt"]);
  fs.rmSync(dir, { recursive: true, force: true });
});
