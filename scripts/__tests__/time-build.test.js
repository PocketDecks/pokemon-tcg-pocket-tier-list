const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const runner = path.resolve(__dirname, "../time-build.mjs");

const runTimedBuild = (scripts) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "time-build-"));
  fs.mkdirSync(path.join(dir, "scripts"));
  fs.copyFileSync(runner, path.join(dir, "scripts", "time-build.mjs"));
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ scripts }));
  fs.writeFileSync(
    path.join(dir, "record.mjs"),
    [
      'import { appendFileSync } from "node:fs";',
      String.raw`appendFileSync(process.env.TIME_BUILD_LOG, process.argv[2] + "\n");`,
      'if (process.argv[2].startsWith("fail")) process.exit(1);',
      "",
    ].join("\n")
  );
  const log = path.join(dir, "stages.log");
  fs.writeFileSync(log, "");
  const result = spawnSync(process.execPath, [path.join(dir, "scripts", "time-build.mjs")], {
    cwd: dir,
    env: { ...process.env, TIME_BUILD_LOG: log, GITHUB_STEP_SUMMARY: "" },
    encoding: "utf8",
  });
  const recorded = fs.readFileSync(log, "utf8").split("\n").filter(Boolean);
  fs.rmSync(dir, { recursive: true, force: true });
  return { status: result.status, recorded };
};

void test("timed build runs the manifest stages in order", () => {
  const { status, recorded } = runTimedBuild({
    "prebuild:site": "node record.mjs pre-1 && node record.mjs pre-2",
    "build:site": "build-vite",
    "postbuild:site": "node record.mjs post-1 && node record.mjs post-2",
    "build-vite": "node record.mjs vite",
  });
  assert.equal(status, 0);
  assert.deepEqual(recorded, ["pre-1", "pre-2", "vite", "post-1", "post-2"]);
});

void test("timed build stops after a failing stage and exits non-zero", () => {
  const { status, recorded } = runTimedBuild({
    "prebuild:site": "node record.mjs pre-1 && node record.mjs fail-prebuild && node record.mjs pre-2",
    "build:site": "build-vite",
    "postbuild:site": "node record.mjs post-1",
    "build-vite": "node record.mjs vite",
  });
  assert.notEqual(status, 0);
  assert.deepEqual(recorded, ["pre-1", "fail-prebuild"]);
});
