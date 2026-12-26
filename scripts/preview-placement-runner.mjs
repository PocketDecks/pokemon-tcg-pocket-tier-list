#!/usr/bin/env node
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { collectPlacementResults } from "./preview-placement-collect.mjs";
import { REQUIRED_CHECKS } from "./preview-placement-required.mjs";

const GROUPS = [
  "stationary-release",
  "release-fault-lanes",
  "placements",
  "error-states",
  "scroll-ride",
  "placement-changes",
  "interactions-guide",
  "interactions-expansion",
];
const root = resolve(import.meta.dirname, "..");
const check = resolve(import.meta.dirname, "preview-placement-check.mjs");
const workersArg = process.argv.find((arg) => arg.startsWith("--workers="));
const workers = Math.max(1, Math.min(GROUPS.length, Number(workersArg?.split("=")[1] ?? 2) || 2));
const outArg = process.argv.find((arg) => arg.startsWith("--out="));
const outFile = outArg ? resolve(process.cwd(), outArg.slice("--out=".length)) : null;
const workDir = mkdtempSync(join(tmpdir(), "placement-parallel-"));
const started = performance.now();

const runGroup = (name) =>
  new Promise((resolveGroup) => {
    const resultPath = join(workDir, `${name}.json`);
    const child = spawn(process.execPath, [check, "--only", name, "--out", resultPath], {
      cwd: root,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    let stdout = "";
    child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    child.on("close", (exitCode) => {
      let rows;
      let timings;
      try {
        rows = JSON.parse(readFileSync(resultPath, "utf8"));
        timings = JSON.parse(readFileSync(resultPath.replace(/\.json$/, "-timings.json"), "utf8"));
      } catch {
        rows = [];
        timings = [];
      }
      for (const line of stdout.split("\n")) {
        if (line.startsWith("TIMING group-") || line.startsWith("FAIL ")) console.log(`[${name}] ${line}`);
      }
      if (exitCode !== 0) console.error(`[${name}] ${stdout.trim().split("\n").slice(-8).join("\n")}`);
      if (stderr.trim()) console.error(`[${name}] stderr: ${stderr.trim().slice(0, 500)}`);
      resolveGroup({ name, exitCode, rows, timings, stderr });
    });
    child.on("error", (error) => {
      resolveGroup({ name, exitCode: 1, rows: null, timings: null, stderr: String(error) });
    });
  });

const reports = [];
const queue = [...GROUPS];
await Promise.all(
  Array.from({ length: workers }, async () => {
    while (queue.length > 0) {
      reports.push(await runGroup(queue.shift()));
    }
  })
);

const collected = collectPlacementResults(reports, REQUIRED_CHECKS);
const totalMs = Math.round(performance.now() - started);
console.log(`TIMING parallel-workers=${workers} total-ms=${totalMs}`);
console.log(`${collected.rows.filter((row) => row.pass).length}/${collected.count} checks passed (expected ${collected.expectedCount})`);
if (collected.errors.length > 0) {
  for (const error of collected.errors) console.log(`GATE FAIL ${error}`);
  console.log(`gate: ${collected.errors.length} set diagnostic(s) failed`);
} else {
  console.log("gate: all set diagnostics passed");
}
if (outFile) {
  const base = outFile.replace(/\.json$/, "");
  writeFileSync(outFile, JSON.stringify(collected.rows, null, 2));
  writeFileSync(`${base}-gate.json`, JSON.stringify(collected.errors, null, 2));
  writeFileSync(`${base}-timings.json`, JSON.stringify(collected.timings, null, 2));
}
rmSync(workDir, { recursive: true, force: true });
process.exit(collected.ok ? 0 : 1);
