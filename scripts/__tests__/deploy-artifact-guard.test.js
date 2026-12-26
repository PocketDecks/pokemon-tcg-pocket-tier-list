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

test("a current successful main CI build is trusted", () => {
  assert.deepEqual(validateArtifactCandidate(base()), { ok: true, reasons: [] });
});

test("stale, failed, superseded and non-main candidates are rejected", () => {
  const stale = base();
  stale.latestMainSha = "1111111111111111111111111111111111111111";
  assert.match(validateArtifactCandidate(stale).reasons.join("\n"), /superseded/);

  const failed = base();
  failed.conclusion = "failure";
  assert.match(validateArtifactCandidate(failed).reasons.join("\n"), /conclusion/);

  const fork = base();
  fork.branch = "perf/ci-speed-single-pr";
  assert.match(validateArtifactCandidate(fork).reasons.join("\n"), /not main/);

  const prEvent = base();
  prEvent.event = "pull_request";
  assert.match(validateArtifactCandidate(prEvent).reasons.join("\n"), /not a trusted CI trigger/);

  const mismatch = base();
  mismatch.buildSha = "2222222222222222222222222222222222222222";
  assert.match(validateArtifactCandidate(mismatch).reasons.join("\n"), /does not match/);

  const preview = base();
  preview.buildKind = "preview";
  assert.match(validateArtifactCandidate(preview).reasons.join("\n"), /not live/);

  const missingJob = base();
  missingJob.manifest.jobs.kofi = "failure";
  assert.match(validateArtifactCandidate(missingJob).reasons.join("\n"), /kofi/);

  const empty = base();
  empty.manifest.distDigest = "";
  assert.match(validateArtifactCandidate(empty).reasons.join("\n"), /digest/);
});
