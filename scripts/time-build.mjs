import { spawnSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const { scripts } = JSON.parse(
  (await import("node:fs")).readFileSync(resolve(import.meta.dirname, "../package.json"), "utf8")
);
const split = (value) => value.split("&&").map((part) => part.trim());
const stages = [
  ...split(scripts["prebuild:site"]).map((command) => ({ phase: "prebuild", command })),
  { phase: "vite", command: `yarn ${scripts["build:site"]}` },
  ...split(scripts["postbuild:site"]).map((command) => ({ phase: "postbuild", command })),
];

const outputIndex = process.argv.indexOf("--out");
const outFile = outputIndex >= 0 ? process.argv[outputIndex + 1] : null;
const platform = process.platform;
const rows = [];
const started = performance.now();

for (const stage of stages) {
  const begin = performance.now();
  const result = spawnSync(stage.command, { stdio: "inherit", shell: true, env: process.env });
  const ms = Math.round(performance.now() - begin);
  rows.push({ phase: stage.phase, command: stage.command, ms, exitCode: result.status });
  console.log(`TIMING stage=${stage.command} phase=${stage.phase} ms=${ms} exit=${result.status}`);
  if (result.error) console.error(result.error);
  if (result.status !== 0) break;
}

const totalMs = Math.round(performance.now() - started);
const summary = { platform, totalMs, stages: rows };
if (outFile) writeFileSync(outFile, JSON.stringify(summary, null, 2) + "\n");
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [
    "## Build stage timings",
    "",
    `- total: ${(totalMs / 1000).toFixed(2)}s`,
    ...rows.map((row) => `- ${(row.ms / 1000).toFixed(2)}s ${row.phase} ${row.command}`),
    "",
  ];
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n"));
}
process.exit(rows.length === stages.length && rows.every((row) => row.exitCode === 0) ? 0 : 1);
