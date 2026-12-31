const test = require("node:test");
const assert = require("node:assert/strict");
const { validateArtifactCandidate } = require("../deploy-artifact-guard.mjs");

const base = () => ({
  event: "push",
  conclusion: "success",
  headSha: "52a0e408b054e237c8e52501266ed822996d0d5b",
  branch: "main",
  buildSha: "52a0e408b054e237c8e52501266ed822996d0d5b",
  buildKind: "live",
  latestMainSha: "52a0e408b054e237c8e52501266ed822996d0d5b",
  manifest: {
    jobs: { frontend: "success", analysis: "success", kofi: "success", actionlint: "success" },
    distFiles: 4183,
    distDigest: "abc123",
  },
});

const rejects = (candidate, reason) => {
  const result = validateArtifactCandidate(candidate);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join("\n"), reason);
};

void test("a current successful main CI build is trusted", () => {
  assert.deepEqual(validateArtifactCandidate(base()), { ok: true, reasons: [] });
});

void test("stale, failed, superseded and non-main candidates are rejected", () => {
  const stale = base();
  stale.latestMainSha = "1111111111111111111111111111111111111111";
  rejects(stale, /superseded/);

  const failed = base();
  failed.conclusion = "failure";
  rejects(failed, /conclusion/);

  const fork = base();
  fork.branch = "perf/ci-speed-single-pr";
  rejects(fork, /not main/);

  const prEvent = base();
  prEvent.event = "pull_request";
  rejects(prEvent, /not a trusted CI trigger/);

  const mismatch = base();
  mismatch.buildSha = "2222222222222222222222222222222222222222";
  rejects(mismatch, /does not match/);

  const preview = base();
  preview.buildKind = "preview";
  rejects(preview, /not live/);

  const missingJob = base();
  missingJob.manifest.jobs.kofi = "failure";
  rejects(missingJob, /kofi/);

  const empty = base();
  empty.manifest.distDigest = "";
  rejects(empty, /digest/);
});
