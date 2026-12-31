import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

interface PermittedCrossings {
  [file: string]: { specifier: string; reason: string };
}

const PERMITTED_CROSSINGS: PermittedCrossings = {
  "src/__tests__/refresh-job-locale.test.ts": {
    specifier: "../../scripts/refresh-job",
    reason: "the locale guard sits at the runner's spawn boundary, so the test calls the real defaultRunner against a throwaway git repository",
  },
  "src/__tests__/refresh-job-fetch.test.ts": {
    specifier: "../../scripts/refresh-job",
    reason: "the forced-update fetch must run against a real git repository, so the test calls the runner's defaultRunner and runJob at that boundary",
  },
  "src/__tests__/refresh-job-fixture.ts": {
    specifier: "../../scripts/refresh-job",
    reason: "the shared harness names the canonical repository in its fake remote output, so the fixture imports the same constant the runner uses",
  },
  "src/__tests__/refresh-job-silent-day.test.ts": {
    specifier: "../../scripts/refresh-job",
    reason: "the silent-day decisions live in the script, so the focused test calls the exported runJob and uses the same subject constant",
  },
  "src/__tests__/refresh-job.test.ts": {
    specifier: "../../scripts/refresh-job",
    reason: "the job decisions live in the script, so the test calls the exported functions the runner uses",
  },
  "src/__tests__/deck-name-golden.test.ts": {
    specifier: "../../scripts/generate-deck-name-golden",
    reason:
      "replays the golden by calling the generator that produced it, so the " +
      "fixture and the code cannot drift. The generator is a script by " +
      "convention, not by dependency direction.",
  },
  "src/__tests__/golden-byte-stability.test.ts": {
    specifier: "../../scripts/generate-deck-name-golden",
    reason:
      "byte stability and committed-file equality are checked by calling the " +
      "generator's build function the way the CLI serialises it.",
  },
  "src/__tests__/generate-deck-name-golden-guard.test.ts": {
    specifier: "../../scripts/generate-deck-name-golden",
    reason:
      "the guard that stops the golden shrinking must be tested on the " +
      "generator that writes it.",
  },
  "src/__tests__/verify-deck-store.test.ts": {
    specifier: "../../scripts/verify-deck-store",
    reason:
      "the test must call the script itself, so the store checks are " +
      "exercised as they run in CI. The script is a script by convention, " +
      "not by dependency direction.",
  },
  "src/__tests__/sync-pairings-guard.test.ts": {
    specifier: "../../scripts/sync-pairings",
    reason:
      "the exit code is the only signal the refresh job reads, so the test " +
      "must call the guard the script runs. The script is a script by " +
      "convention, not by dependency direction.",
  },
  "src/__tests__/sync-pairings.invalid-page.test.ts": {
    specifier: "../../scripts/sync-pairings",
    reason:
      "the scrape's snapshot-preservation lives in the script's loop, so the " +
      "regression must run the script itself against a fixture store. The " +
      "script is a script by convention, not by dependency direction.",
  },
  "src/__tests__/purge-nonstandard-tournaments.test.ts": {
    specifier: "../../scripts/purge-nonstandard-tournaments",
    reason:
      "the purge rewrites shards and the manifest, so the test must call the " +
      "script itself against a fixture store. The script is a script by " +
      "convention, not by dependency direction.",
  },
  "src/__tests__/power-report.test.ts": {
    specifier: "../../scripts/power-report",
    reason:
      "the report must read the same published files the CLI reads, so the " +
      "test calls the script against a fixture data directory. The script is " +
      "a script by convention, not by dependency direction.",
  },
  "src/__tests__/premium-entrypoints.test.ts": {
    specifier: "../../scripts/publish-premium",
    reason:
      "the publish script is the entry point the refresh job runs, so the " +
      "entry-point test must call it with an injected database. The script " +
      "is a script by convention, not by dependency direction.",
  },
  "src/__tests__/premium-retention.test.ts": {
    specifier: "../../scripts/publish-premium",
    reason:
      "retention discovery feeds the publisher, so HTTP and Git fakes must " +
      "exercise that script boundary.",
  },
  "src/__tests__/validate-refresh-entrypoint.test.ts": {
    specifier: "../../scripts/validate-refresh",
    reason:
      "the validate script is the entry point the refresh job runs, so the " +
      "entry-point test must call it with an injected git runner. The script " +
      "is a script by convention, not by dependency direction.",
  },
  "src/__tests__/verify-premium-entrypoint.test.ts": {
    specifier: "../../scripts/verify-premium",
    reason:
      "the verify script is the entry point the refresh job runs, so the " +
      "entry-point test must call it with an injected database. The script " +
      "is a script by convention, not by dependency direction.",
  },
  "src/utils/premium-grant.ts": {
    specifier: "../../../scripts/entitlement-contract.mjs",
    reason:
      "the uid pattern and collection name are shared with the app and the " +
      "Ko-fi Worker, so one module in the root scripts folder owns them.",
  },
  "src/__tests__/refresh-job-lists.test.ts": {
    specifier: "../../scripts/refresh-outputs",
    reason:
      "the job contract must match the output allowlist used by classifying and staging. The script is a script by convention, not by dependency direction.",
  },
  "src/__tests__/refresh-outputs.test.ts": {
    specifier: "../../scripts/refresh-outputs",
    reason:
      "the recovery and staging behaviour must be exercised against temporary Git repositories. The script is a script by convention, not by dependency direction.",
  },
};

describe("analysis/src/ import layering", () => {
  const srcDir = join(__dirname, "..");
  const analysisDir = join(srcDir, "..");

  const tsFiles = readdirSync(srcDir, { recursive: true })
    .filter((p): p is string => typeof p === "string" && p.endsWith(".ts"))
    .map((p) => join(srcDir, p));

  it("only imports from analysis/scripts/ where the allowlist says so", () => {
    const offenders: string[] = [];

    for (const file of tsFiles) {
      const rel = relative(analysisDir, file).replaceAll("\\", "/");
      const permitted = PERMITTED_CROSSINGS[rel];

      const source = readFileSync(file, "utf8");
      const importSpecifiers = [
        ...source.matchAll(
          /(?:from|import\s*\(|import)\s*['"]([^'"]*scripts\/[^'"]*)['"]/g
        ),
      ].map((m) => m[1]);
      if (!importSpecifiers.length) continue;

      if (!permitted) {
        offenders.push(`${rel}: ${importSpecifiers.join(", ")}`);
        continue;
      }

      for (const specifier of importSpecifiers) {
        if (specifier !== permitted.specifier) {
          offenders.push(`${rel}: ${specifier} (permitted: ${permitted.specifier})`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it("names a reason for every permitted crossing", () => {
    for (const [file, { reason }] of Object.entries(PERMITTED_CROSSINGS)) {
      expect(reason.length).toBeGreaterThan(20);
      expect(tsFiles.some((f) => relative(analysisDir, f).replaceAll("\\", "/") === file))
        .toBe(true);
    }
  });
});
