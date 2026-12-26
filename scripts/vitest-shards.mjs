import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const SHARDS = 2;
const SHARD_TIMEOUT_MS = 8 * 60 * 1000;

export const collectShardReports = (reports) => {
  const errors = [];
  const tagged = [];
  for (const [index, report] of reports.entries()) {
    const cases = [];
    for (const result of report?.testResults ?? []) {
      const file = result.name.replaceAll("\\", "/").split("/").slice(-2).join("/");
      for (const assertion of result.assertionResults ?? []) {
        cases.push(`${file}\t${assertion.fullName}\t${assertion.status}`);
      }
    }
    if (cases.length === 0) errors.push(`shard-${index + 1}: missing or empty report`);
    for (const row of cases) {
      if (!row.endsWith("\tpassed")) errors.push(`shard-${index + 1}: ${row}`);
      tagged.push(`${index + 1}\t${row}`);
    }
  }
  const owners = new Map();
  for (const row of tagged) {
    const parts = row.split("\t");
    const shard = parts[0];
    const identity = parts.slice(1).join("\t");
    const set = owners.get(identity) ?? new Set();
    set.add(shard);
    owners.set(identity, set);
  }
  for (const [identity, set] of owners) {
    if (set.size > 1) errors.push(`duplicate case across shards: ${identity}`);
  }
  const digestRows = tagged.map((row) => row.split("\t").slice(1).join("\t")).sort();
  const digest = createHash("sha256").update(digestRows.join("\n")).digest("hex");
  return { ok: errors.length === 0, errors, count: digestRows.length, digest };
};

const readSupervisorPid = (dir) => {
  try {
    return JSON.parse(readFileSync(join(dir, "pids.json"), "utf8")).supervisor;
  } catch {
    return 0;
  }
};

export const clearPreviousResults = (dir) => {
  const names = ["done.json", "pids.json"];
  for (let shard = 1; shard <= SHARDS; shard += 1) {
    names.push(`shard-${shard}.json`, `shard-${shard}.log`);
  }
  for (const name of names) rmSync(join(dir, name), { force: true });
};

const main = async () => {
  const mode = process.argv[2];
  const dir = resolve(process.argv[3] ?? join(ROOT, ".vitest-shards"));

  if (mode === "--start") {
    mkdirSync(dir, { recursive: true });
    clearPreviousResults(dir);
    const child = spawn(process.execPath, [resolve(import.meta.dirname, "vitest-shards.mjs"), "--supervise", dir], {
      cwd: ROOT,
      env: process.env,
      detached: true,
      stdio: "ignore",
    });
    child.unref();
    writeFileSync(join(dir, "pids.json"), JSON.stringify({ supervisor: child.pid }));
    console.log(`VITEST-SHARDS started supervisor=${child.pid}`);
  } else if (mode === "--supervise") {
    mkdirSync(dir, { recursive: true });
    const started = performance.now();
    const processes = Array.from({ length: SHARDS }, (_, index) => {
      const shard = index + 1;
      const outFd = openSync(join(dir, `shard-${shard}.log`), "w");
      const child = spawn(
        process.execPath,
        [
          "node_modules/vitest/vitest.mjs",
          "run",
          `--shard=${shard}/${SHARDS}`,
          "--maxWorkers=2",
          "--reporter=json",
          `--outputFile=${join(dir, `shard-${shard}.json`)}`,
        ],
        { cwd: ROOT, env: process.env, stdio: ["ignore", outFd, outFd] }
      );
      return new Promise((resolveExit) => {
        child.on("close", (code) => {
          closeSync(outFd);
          resolveExit(code);
        });
      });
    });
    const exitCodes = await Promise.all(processes);
    writeFileSync(
      join(dir, "done.json"),
      JSON.stringify({ exitCodes, ms: Math.round(performance.now() - started) })
    );
  } else if (mode === "--collect") {
    const deadline = Date.now() + SHARD_TIMEOUT_MS;
    const supervisorPid = readSupervisorPid(dir);
    while (!existsSync(join(dir, "done.json"))) {
      if (Date.now() > deadline) {
        console.error(`VITEST-SHARDS timed out waiting for ${dir}/done.json`);
        process.exit(1);
      }
      if (supervisorPid) {
        try {
          process.kill(supervisorPid, 0);
        } catch {
          console.error(`VITEST-SHARDS supervisor ${supervisorPid} exited without a result`);
          process.exit(1);
        }
      }
      await new Promise((resolveWait) => { setTimeout(resolveWait, 1000); });
    }
    const done = JSON.parse(readFileSync(join(dir, "done.json"), "utf8"));
    const reports = Array.from({ length: SHARDS }, (_, index) => {
      try {
        return JSON.parse(readFileSync(join(dir, `shard-${index + 1}.json`), "utf8"));
      } catch {
        return null;
      }
    });
    const collected = collectShardReports(reports);
    console.log(`VITEST-SHARDS exit=${done.exitCodes.join(",")} ms=${done.ms} cases=${collected.count} digest=${collected.digest}`);
    for (const error of collected.errors) console.log(`VITEST-SHARDS ERROR ${error}`);
    process.exit(done.exitCodes.every((code) => code === 0) && collected.ok ? 0 : 1);
  } else {
    console.error("usage: node scripts/vitest-shards.mjs --start|--supervise|--collect <dir>");
    process.exit(1);
  }
};

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(import.meta.filename)) main();
