const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const yaml = require("js-yaml");

const root = path.resolve(__dirname, "../..");

const loadYaml = (...segments) =>
  yaml.load(fs.readFileSync(path.join(root, ...segments), "utf8"));

const runWorkflowCommand = ({ command, commandShims = {}, env = {} }) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "workflow-policy-"));
  const bin = path.join(directory, "bin");
  const ghLog = path.join(directory, "gh.log");
  const workflowOutput = path.join(directory, "workflow-output");
  fs.mkdirSync(bin);
  try {
    for (const [name, script] of Object.entries(commandShims)) {
      fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${script}\n`, {
        mode: 0o755,
      });
    }
    const result = spawnSync("bash", ["-e", "-o", "pipefail", "-c", command], {
      cwd: root,
      encoding: "utf8",
      env: {
        ...process.env,
        ...env,
        GH_LOG: ghLog,
        GITHUB_OUTPUT: workflowOutput,
        PATH: `${bin}${path.delimiter}${process.env.PATH}`,
      },
    });
    return {
      ...result,
      ghLog: fs.existsSync(ghLog) ? fs.readFileSync(ghLog, "utf8") : "",
      workflowOutput: fs.existsSync(workflowOutput)
        ? fs.readFileSync(workflowOutput, "utf8")
        : "",
    };
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
};

const freshnessGitShim = `ref="$GITHUB_OUTPUT.ref"
if [ ! -f "$ref" ]; then
  printf '%s\\n' "$INITIAL_MAIN_SHA" > "$ref"
fi
case "$*" in
  "fetch --no-tags origin +refs/heads/main:refs/remotes/origin/main")
    if [ "$FETCH_FAIL" = "true" ]; then exit 17; fi
    printf '%s\\n' "$FETCHED_MAIN_SHA" > "$ref"
    ;;
  "rev-parse refs/remotes/origin/main")
    cat "$ref"
    ;;
  *)
    printf 'unexpected git command: %s\\n' "$*" >&2
    exit 97
    ;;
esac`;

const runFreshnessCheck = (
  step,
  { githubSha, initialMainSha, fetchedMainSha, fetchFail = false }
) =>
  runWorkflowCommand({
    command: step.run,
    commandShims: { git: freshnessGitShim },
    env: {
      GITHUB_SHA: "unrelated-sha",
      HEAD_SHA: githubSha,
      INITIAL_MAIN_SHA: initialMainSha,
      FETCHED_MAIN_SHA: fetchedMainSha,
      FETCH_FAIL: fetchFail ? "true" : "false",
    },
  });

const runPairingsPullRequestStep = (step, openPr, outcomes = {}) =>
  runWorkflowCommand({
    command: step.run,
    commandShims: {
      git: `if [ "$1" = status ]; then printf '%s\\n' ' M analysis/src/data/limitless-decks.json' ' M analysis/src/__fixtures__/deck-name-golden.json'; fi`,
      gh: `printf '%s\\n' "$*" >> "$GH_LOG"\nif [ "$1" = pr ] && [ "$2" = list ]; then printf '%s\\n' "$MOCK_PRS"; fi`,
    },
    env: {
      BRANCH: "automated/pairings-2026-11-22",
      TYPECHECK: outcomes.typecheck ?? "success",
      TESTS: outcomes.tests ?? "success",
      MOCK_PRS: JSON.stringify(openPr ? [openPr] : []),
      GITHUB_SERVER_URL: "https://github.com",
      GITHUB_REPOSITORY: "PocketDecks/pokemon-tcg-pocket-tier-list",
      GITHUB_RUN_ID: "1",
    },
  });

test("shared setup action reads .nvmrc and caches the install lockfiles", () => {
  const actionPath = path.join(root, ".github", "actions", "setup", "action.yml");
  assert.ok(fs.existsSync(actionPath));
  const action = loadYaml(".github", "actions", "setup", "action.yml");
  assert.strictEqual(action.runs.using, "composite");
  const nodeSetup = action.runs.steps.find((step) =>
    step.uses?.startsWith("actions/setup-node@")
  );
  assert.ok(nodeSetup);
  assert.strictEqual(nodeSetup.with["node-version-file"], ".nvmrc");
  assert.strictEqual(nodeSetup.with.cache, "yarn");
  assert.strictEqual(
    nodeSetup.with["cache-dependency-path"],
    "${{ inputs.workspace == 'root' && 'yarn.lock' || inputs.workspace == 'analysis' && 'analysis/yarn.lock' || 'workers/kofi/yarn.lock' }}"
  );
  const install = action.runs.steps.find(
    (step) => step.name === "Install dependencies"
  );
  assert.ok(install);
  assert.strictEqual(install.env.WORKSPACE, "${{ inputs.workspace }}");
  const runInstall = (workspace) =>
    runWorkflowCommand({
      command: install.run,
      commandShims: {
        yarn: String.raw`printf "%s\n" "$*" >> "$GH_LOG"`,
      },
      env: { WORKSPACE: workspace },
    });
  for (const [workspace, command] of [
    ["root", "install --frozen-lockfile"],
    ["analysis", "--cwd analysis install --frozen-lockfile"],
    ["kofi", "--cwd workers/kofi install --frozen-lockfile"],
  ]) {
    const result = runInstall(workspace);
    assert.strictEqual(result.status, 0, result.stderr);
    assert.strictEqual(result.ghLog.trim(), command);
  }
  const invalid = runInstall("other");
  assert.notStrictEqual(invalid.status, 0);
  assert.strictEqual(invalid.ghLog, "");
});

test("every job uses shared setup after checkout", () => {
  const expected = {
    "ci.yml": {
      frontend: ["root"],
      analysis: ["analysis"],
      kofi: ["kofi"],
      premium: ["analysis"],
    },
    "preview.yml": { preview: ["root"] },
    "deploy.yml": { deploy: ["root", "analysis"] },
    "sync-pairings.yml": { sync: ["analysis"] },
    "dependabot-auto-merge.yml": { "auto-merge": [] },
  };
  for (const [file, jobs] of Object.entries(expected)) {
    const workflow = loadYaml(".github", "workflows", file);
    for (const [jobId, workspaces] of Object.entries(jobs)) {
      const steps = workflow.jobs[jobId]?.steps ?? [];
      const checkoutIndex = steps.findIndex((step) =>
        step.uses?.startsWith("actions/checkout@")
      );
      const setupIndexes = steps
        .map((step, index) =>
          step.uses === "./.github/actions/setup" ? index : -1
        )
        .filter((index) => index >= 0);
      if (workspaces.length === 0) {
        assert.strictEqual(setupIndexes.length, 0, `${file}/${jobId} setup`);
        continue;
      }
      assert.ok(checkoutIndex >= 0, `${file}/${jobId} checkout`);
      assert.deepStrictEqual(
        setupIndexes.map((index) => steps[index].with?.workspace),
        workspaces,
        `${file}/${jobId} setup`
      );
      assert.ok(
        setupIndexes.every((index) => index > checkoutIndex),
        `${file}/${jobId} setup after checkout`
      );
      if (file === "deploy.yml") {
        for (const index of setupIndexes) {
          assert.strictEqual(
            steps[index].if,
            "steps.early_latest.outputs.is_latest == 'true'"
          );
        }
      }
    }
  }
});

test("workflow names and job IDs match the layout", () => {
  const workflows = [
    { file: "ci.yml", name: "CI", jobs: ["actionlint", "analysis", "frontend", "kofi", "premium"] },
    { file: "preview.yml", name: "Preview", jobs: ["preview"] },
    { file: "deploy.yml", name: "Deploy", jobs: ["deploy"] },
    { file: "sync-pairings.yml", name: "Sync pairings", jobs: ["sync"] },
    { file: "dependabot-auto-merge.yml", name: "Dependabot auto-merge", jobs: ["auto-merge"] },
  ];
  for (const { file, name, jobs } of workflows) {
    const workflow = loadYaml(".github", "workflows", file);
    assert.strictEqual(workflow.name, name, `${file} name`);
    assert.deepStrictEqual(Object.keys(workflow.jobs).sort(), jobs);
  }
});

test("CI runs the analysis checks with read-only permissions", () => {
  const workflow = loadYaml(".github", "workflows", "ci.yml");
  const analysis = workflow.jobs.analysis;
  assert.ok(analysis, "ci.yml must contain the analysis job");
  assert.deepStrictEqual(workflow.permissions, { contents: "read" });
  const setup = analysis.steps.find(
    (step) => step.uses === "./.github/actions/setup"
  );
  assert.strictEqual(setup?.with?.workspace, "analysis");
  const runBodies = analysis.steps.map((step) => String(step.run ?? "")).join("\n");
  assert.match(runBodies, /yarn typecheck/);
  assert.match(runBodies, /yarn test/);
});

test("CI cancels only pull request runs", () => {
  assert.deepStrictEqual(loadYaml(".github", "workflows", "ci.yml").concurrency, {
    group: "ci-${{ github.event_name == 'pull_request' && github.ref || github.sha }}",
    "cancel-in-progress": "${{ github.event_name == 'pull_request' }}",
  });
});

test("Preview cancels older runs for the same pull request", () => {
  assert.deepStrictEqual(
    loadYaml(".github", "workflows", "preview.yml").concurrency,
    {
      group: "preview-${{ github.event.pull_request.number }}",
      "cancel-in-progress": true,
    }
  );
});

test("Deploy keeps the live run queue", () => {
  assert.deepStrictEqual(
    loadYaml(".github", "workflows", "deploy.yml").concurrency,
    {
      group: "deploy-live",
      "cancel-in-progress": false,
      queue: "max",
    }
  );
});

test("live deploys check freshness after checkout and gate later steps", () => {
  const steps = loadYaml(".github", "workflows", "deploy.yml")
    .jobs.deploy.steps;
  const checkoutIndex = steps.findIndex((step) =>
    step.uses?.startsWith("actions/checkout@")
  );
  const earlyIndex = steps.findIndex((step) => step.id === "early_latest");
  const latestIndex = steps.findIndex((step) => step.id === "latest");
  const deployIndex = steps.findIndex((step) =>
    step.uses?.startsWith("FirebaseExtended/action-hosting-deploy@")
  );
  assert.strictEqual(earlyIndex, checkoutIndex + 1);
  assert.ok(earlyIndex < latestIndex);
  const earlyIf = "steps.early_latest.outputs.is_latest == 'true'";
  const deployIf =
    "${{ steps.early_latest.outputs.is_latest == 'true' && steps.latest.outputs.is_latest == 'true' }}";
  for (const step of steps.slice(earlyIndex + 1, deployIndex + 1)) {
    assert.strictEqual(step.if, step === steps[deployIndex] ? deployIf : earlyIf);
  }

  const runEarlyCheck = (githubSha, initialMainSha, fetchedMainSha) =>
    runFreshnessCheck(steps[earlyIndex], {
      githubSha,
      initialMainSha,
      fetchedMainSha,
    });
  const stale = runEarlyCheck("sha-a", "sha-a", "sha-b");
  assert.strictEqual(stale.status, 0, stale.stderr);
  assert.strictEqual(stale.workflowOutput.trim(), "is_latest=false");
  const current = runEarlyCheck("sha-b", "sha-a", "sha-b");
  assert.strictEqual(current.status, 0, current.stderr);
  assert.strictEqual(current.workflowOutput.trim(), "is_latest=true");
  assert.ok(deployIndex > latestIndex);
});

test("live deploys queue pending runs and skip commits that are no longer latest", () => {
  const steps = loadYaml(".github", "workflows", "deploy.yml")
    .jobs.deploy.steps;
  const latestIndex = steps.findIndex((step) => step.id === "latest");
  const deployIndex = steps.findIndex((step) =>
    step.uses?.startsWith("FirebaseExtended/action-hosting-deploy@")
  );
  assert.ok(latestIndex >= 0);
  assert.strictEqual(deployIndex, latestIndex + 1);
  assert.ok(steps[latestIndex].run.includes("HEAD_SHA"));
  assert.ok(steps[latestIndex].run.includes("refs/remotes/origin/main"));
  const runLatestCheck = (githubSha, initialMainSha, fetchedMainSha) =>
    runFreshnessCheck(steps[latestIndex], {
      githubSha,
      initialMainSha,
      fetchedMainSha,
    });
  const current = runLatestCheck("sha-b", "sha-a", "sha-b");
  assert.strictEqual(current.status, 0, current.stderr);
  assert.strictEqual(current.workflowOutput.trim(), "is_latest=true");
  const stale = runLatestCheck("sha-a", "sha-a", "sha-b");
  assert.strictEqual(stale.status, 0, stale.stderr);
  assert.strictEqual(stale.workflowOutput.trim(), "is_latest=false");
});

test("freshness checks fail closed when git fetch fails", () => {
  const steps = loadYaml(".github", "workflows", "deploy.yml")
    .jobs.deploy.steps;
  for (const id of ["early_latest", "latest"]) {
    const step = steps.find((entry) => entry.id === id);
    const result = runFreshnessCheck(step, {
      githubSha: "sha-a",
      initialMainSha: "sha-a",
      fetchedMainSha: "sha-b",
      fetchFail: true,
    });
    assert.doesNotMatch(result.workflowOutput, /is_latest=true/);
    assert.notStrictEqual(result.status, 0, `${id} must fail when git fetch fails`);
  }
});

const workflowDirectory = path.join(root, ".github", "workflows");

test("third-party actions use lowercase commit SHAs", () => {
  const offenders = fs
    .readdirSync(workflowDirectory)
    .filter((name) => name.endsWith(".yml"))
    .flatMap((name) => {
      const workflow = loadYaml(".github", "workflows", name);
      return Object.values(workflow.jobs ?? {}).flatMap((job) =>
        (job.steps ?? [])
          .filter((step) => {
            const uses = step.uses;
            if (typeof uses !== "string" || uses.startsWith("./")) return false;
            return uses.split("/")[0] !== "actions" && !/@[0-9a-f]{40}$/.test(uses);
          })
          .map((step) => step.uses)
      );
    });
  const actionOffenders = loadYaml(
    ".github",
    "actions",
    "setup",
    "action.yml"
  ).runs.steps
    .filter((step) => {
      const uses = step.uses;
      if (typeof uses !== "string" || uses.startsWith("./")) return false;
      return uses.split("/")[0] !== "actions" && !/@[0-9a-f]{40}$/.test(uses);
    })
    .map((step) => step.uses);
  assert.deepStrictEqual(
    [...offenders, ...actionOffenders],
    [],
    `Unpinned references: ${[...offenders, ...actionOffenders].join(", ")}`
  );
});

test("Firebase deploy actions use full commit SHAs and match across workflows", () => {
  const actionUse = (file, prefix) => {
    const workflow = loadYaml(".github", "workflows", file);
    return Object.values(workflow.jobs ?? {})
      .flatMap((job) => job.steps ?? [])
      .find((step) => step.uses?.startsWith(prefix))?.uses;
  };
  const mergeDeploy = actionUse(
    "deploy.yml",
    "FirebaseExtended/action-hosting-deploy@"
  );
  const pullRequestDeploy = actionUse(
    "preview.yml",
    "FirebaseExtended/action-hosting-deploy@"
  );
  assert.match(
    mergeDeploy ?? "",
    /^FirebaseExtended\/action-hosting-deploy@[0-9a-f]{40}$/
  );
  assert.strictEqual(pullRequestDeploy, mergeDeploy);
});

test("Dependabot has one weekly grouped GitHub Actions update", () => {
  const dependabot = loadYaml(".github", "dependabot.yml");
  const entries = dependabot.updates.filter(
    (entry) => entry["package-ecosystem"] === "github-actions"
  );
  assert.strictEqual(entries.length, 1);
  const [entry] = entries;
  assert.deepStrictEqual(entry.directories, ["/", "/.github/actions/setup"]);
  assert.strictEqual(entry["commit-message"]?.prefix, "build(deps)");
  assert.strictEqual(entry.schedule?.interval, "weekly");
  assert.strictEqual(entry["open-pull-requests-limit"], 1);
  const group = entry.groups?.["github-actions"];
  assert.ok(group);
  const includes = (dependency) => {
    const matches = (pattern) => pattern === "*" || pattern === dependency;
    return (
      group.patterns.some(matches) &&
      !(group["exclude-patterns"] ?? []).some(matches)
    );
  };
  assert.ok(includes("actions/checkout"));
  assert.ok(includes("google-github-actions/auth"));
});

test("root and analysis npm updates target main and allow card data", () => {
  const dependabot = loadYaml(".github", "dependabot.yml");
  const entry = dependabot.updates.find(
    (update) =>
      update["package-ecosystem"] === "npm" &&
      update.directories?.includes("/") &&
      update.directories?.includes("/analysis")
  );
  assert.ok(entry);
  assert.deepStrictEqual(entry.directories, ["/", "/analysis"]);
  assert.strictEqual(entry["target-branch"], "main");
  assert.deepStrictEqual(entry.allow, [
    { "dependency-name": "pokemon-tcg-pocket-cards" },
  ]);
});

test("non-pushing workflows disable checkout credentials", () => {
  const offenders = fs
    .readdirSync(workflowDirectory)
    .filter((name) => name.endsWith(".yml") && name !== "sync-pairings.yml")
    .flatMap((name) => {
      const workflow = loadYaml(".github", "workflows", name);
      return Object.values(workflow.jobs ?? {}).flatMap((job) =>
        (job.steps ?? [])
          .filter(
            (step) =>
              typeof step.uses === "string" &&
              step.uses.split("@")[0] === "actions/checkout" &&
              step.with?.["persist-credentials"] !== false
          )
          .map((step) => `${name}: ${step.uses}`)
      );
    });
  assert.deepStrictEqual(offenders, [], `Credentials persist in: ${offenders.join(", ")}`);
});

test("only same-repository human pull requests can deploy a preview", () => {
  const workflow = loadYaml(".github", "workflows", "preview.yml");
  const job = Object.values(workflow.jobs)[0];
  const deploy = job.steps.find((step) =>
    step.uses?.startsWith("FirebaseExtended/action-hosting-deploy@")
  );
  const evaluate = (condition, context) => {
    const expression = condition.replaceAll(/^\$\{\{\s*|\s*\}\}$/g, "").trim();
    return expression.split(/\s*&&\s*/).every((term) => {
      const match = term.match(/^([a-zA-Z0-9_.]+)\s*(==|!=)\s*([a-zA-Z0-9_.]+|'[^']*')$/);
      assert.ok(match, `Unsupported condition term: ${term}`);
      const right = match[3].startsWith("'")
        ? match[3].slice(1, -1)
        : context[match[3]];
      return match[2] === "=="
        ? context[match[1]] === right
        : context[match[1]] !== right;
    });
  };
  const repository = "PocketDecks/pokemon-tcg-pocket-tier-list";
  const events = [
    { repo: repository, actor: "octocat", job: true, deploy: true },
    { repo: "octocat/pokemon-tcg-pocket-tier-list", actor: "octocat", job: false, deploy: false },
    { repo: repository, actor: "dependabot[bot]", job: true, deploy: false },
  ];
  for (const event of events) {
    const context = {
      "github.event.pull_request.head.repo.full_name": event.repo,
      "github.repository": repository,
      "github.actor": event.actor,
    };
    const jobAllowed = evaluate(job.if, context);
    assert.strictEqual(jobAllowed, event.job, `${event.actor} job condition`);
    assert.strictEqual(
      jobAllowed && evaluate(deploy.if, context),
      event.deploy,
      `${event.actor} deploy condition`
    );
  }
});

test("pairings syncs share one non-cancelling concurrency group", () => {
  assert.deepStrictEqual(
    loadYaml(".github", "workflows", "sync-pairings.yml").concurrency,
    {
      group: "sync-pairings",
      "cancel-in-progress": false,
      queue: "max",
    }
  );
});

test("pairings workflow tests its changes and preserves failed checks", () => {
  const steps = loadYaml(".github", "workflows", "sync-pairings.yml").jobs.sync.steps;
  const typecheckIndex = steps.findIndex((step) => step.id === "typecheck");
  const testsIndex = steps.findIndex((step) => step.id === "tests");
  const pullRequestIndex = steps.findIndex((step) => step.run?.includes("gh pr create"));
  assert.ok(typecheckIndex >= 0 && typecheckIndex < pullRequestIndex);
  assert.ok(testsIndex >= 0 && testsIndex < pullRequestIndex);
  assert.strictEqual(steps[typecheckIndex].workingDirectory ?? steps[typecheckIndex]["working-directory"], "analysis");
  assert.strictEqual(steps[testsIndex].workingDirectory ?? steps[testsIndex]["working-directory"], "analysis");
  assert.strictEqual(steps[typecheckIndex]["continue-on-error"], true);
  assert.strictEqual(steps[testsIndex]["continue-on-error"], true);
  assert.ok(steps[typecheckIndex].run.includes("yarn typecheck"));
  assert.ok(steps[testsIndex].run.includes("yarn test"));
  const pullRequest = steps[pullRequestIndex];
  assert.ok(pullRequest.run.includes("--draft"));
  const stagedPaths = pullRequest.run
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("git add "));
  assert.deepStrictEqual(stagedPaths, [
    "git add analysis/src/data/limitless-decks.json analysis/src/__fixtures__/deck-name-golden.json",
  ]);
  assert.strictEqual(pullRequest.env.TYPECHECK, "${{ steps.typecheck.outcome }}");
  assert.strictEqual(pullRequest.env.TESTS, "${{ steps.tests.outcome }}");
  assert.ok(pullRequest.run.includes('gh pr ready "$PR_NUMBER"'));
  assert.ok(pullRequest.run.includes("any(.labels[]; .name == \"automated\")"));
  assert.ok(pullRequest.run.includes("GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"));
  assert.ok(pullRequest.run.includes("Analysis $FAILED_CHECKS failed."));
  assert.ok(pullRequest.run.includes("Analysis typecheck and tests ran in this job before the PR opened."));
  const titles = [...pullRequest.run.matchAll(/--title "([^"]+)"/g)].map(
    (match) => match[1]
  );
  assert.strictEqual(titles.length, 2);
  assert.ok(titles.every((title) => title.startsWith("chore(data): Sync deck pairings (")));
  assert.ok(titles.every((title) => title.includes("$(date -u +%F)")));
  const failureIndex = steps.findIndex(
    (step) =>
      step.if?.includes("steps.typecheck.outcome") &&
      step.if?.includes("steps.tests.outcome")
  );
  assert.ok(failureIndex > pullRequestIndex);
  const failure = runWorkflowCommand({
    command: steps[failureIndex].run,
    env: { TYPECHECK: "failure", TESTS: "failure" },
  });
  assert.strictEqual(failure.status, 1, failure.stderr);
});

test("pairings reruns ready an automated draft and preserve a human draft", () => {
  const step = loadYaml(".github", "workflows", "sync-pairings.yml").jobs.sync.steps.find(
    (entry) => entry.run?.includes("gh pr create")
  );
  const automated = runPairingsPullRequestStep(step, {
    number: 42,
    isDraft: true,
    labels: [{ name: "automated" }],
  });
  assert.strictEqual(automated.status, 0, automated.stderr);
  assert.match(automated.ghLog, /pr ready 42/);
  assert.doesNotMatch(automated.ghLog, /pr create/);

  const humanDraft = runPairingsPullRequestStep(step, {
    number: 43,
    isDraft: true,
    labels: [{ name: "review-needed" }],
  });
  assert.strictEqual(humanDraft.status, 0, humanDraft.stderr);
  assert.doesNotMatch(humanDraft.ghLog, /pr ready/);
  assert.doesNotMatch(humanDraft.ghLog, /pr create/);
});

test("pairings failures draft new PRs and undo ready automated PRs", () => {
  const step = loadYaml(".github", "workflows", "sync-pairings.yml").jobs.sync.steps.find(
    (entry) => entry.run?.includes("gh pr create")
  );
  const failedNewPr = runPairingsPullRequestStep(step, null, {
    typecheck: "failure",
    tests: "success",
  });
  assert.strictEqual(failedNewPr.status, 0, failedNewPr.stderr);
  assert.match(failedNewPr.ghLog, /pr create --draft/);
  assert.match(failedNewPr.ghLog, /Analysis typecheck failed\./);

  const failedReadyPr = runPairingsPullRequestStep(step, {
    number: 44,
    isDraft: false,
    labels: [{ name: "automated" }],
  }, {
    typecheck: "success",
    tests: "failure",
  });
  assert.strictEqual(failedReadyPr.status, 0, failedReadyPr.stderr);
  assert.match(failedReadyPr.ghLog, /pr ready --undo 44/);
  assert.doesNotMatch(failedReadyPr.ghLog, /pr create/);
});

const syncSteps = loadYaml(".github", "workflows", "sync-pairings.yml").jobs.sync.steps;
const syncStepIndex = (predicate, label) => {
  const index = syncSteps.findIndex(predicate);
  assert.ok(index >= 0, label);
  return index;
};
const baselineGoldenIndex = syncStepIndex(
  (step) => step.run?.includes("deck-name-golden.test.ts"),
  "baseline golden check step"
);
const scrapeIndex = syncStepIndex((step) => step.run?.includes("yarn sync-pairings"), "scrape step");
const regenerateIndex = syncStepIndex((step) => step.run?.includes("yarn golden:generate"), "regenerate step");
const pullRequestStepIndex = syncStepIndex(
  (step) => step.run?.includes("gh pr create"),
  "pull request step"
);

test("pairings runs a strict baseline golden check before the scrape", () => {
  const baseline = syncSteps[baselineGoldenIndex];
  assert.ok(baselineGoldenIndex < scrapeIndex);
  assert.strictEqual(baseline["working-directory"], "analysis");
  assert.ok(baseline.run.includes("yarn vitest run"));
  assert.strictEqual(baseline["continue-on-error"], undefined);
  assert.strictEqual(baseline.if, undefined);
  assert.doesNotMatch(baseline.run, /golden:generate/);
});

test("the paired golden regenerates after the scrape and before the full checks", () => {
  assert.ok(regenerateIndex > scrapeIndex);
  assert.ok(regenerateIndex < pullRequestStepIndex);
  const regenerate = syncSteps[regenerateIndex];
  assert.strictEqual(regenerate["working-directory"], "analysis");
  const typecheckIndex = syncSteps.findIndex((step) => step.id === "typecheck");
  const testsIndex = syncSteps.findIndex((step) => step.id === "tests");
  assert.ok(regenerateIndex < typecheckIndex);
  assert.ok(regenerateIndex < testsIndex);
  assert.ok(testsIndex < pullRequestStepIndex);
  const stagedLine = syncSteps[pullRequestStepIndex].run
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.startsWith("git add "));
  assert.ok(stagedLine.includes("analysis/src/data/limitless-decks.json"));
  assert.ok(stagedLine.includes("analysis/src/__fixtures__/deck-name-golden.json"));
});

const asChainSegment = (step) => {
  const body = step.run.trim().replaceAll(/\n\s*/g, " && ");
  return step["working-directory"] === "analysis" ? `cd "$ROOT_DIR/analysis" && ${body}` : `cd "$ROOT_DIR" && ${body}`;
};

const runGoldenChain = ({ baselineFail = false, scrapeFail = false } = {}) =>
  runWorkflowCommand({
    command: [
      asChainSegment(syncSteps[baselineGoldenIndex]),
      asChainSegment(syncSteps[scrapeIndex]),
      asChainSegment(syncSteps[regenerateIndex]),
    ].join(" && "),
    commandShims: {
      yarn: `printf '%s\\n' "yarn $*" >> "$GH_LOG"
if [ "$1" = vitest ] && [ "$BASELINE_FAIL" = true ]; then exit 19; fi
if [ "$1" = sync-pairings ] && [ "$SCRAPE_FAIL" = true ]; then exit 7; fi`,
    },
    env: {
      ROOT_DIR: root,
      BASELINE_FAIL: baselineFail ? "true" : "false",
      SCRAPE_FAIL: scrapeFail ? "true" : "false",
    },
  });

test("a broken naming implementation stops before the scrape and regeneration", () => {
  const result = runGoldenChain({ baselineFail: true });
  assert.notStrictEqual(result.status, 0);
  assert.match(result.ghLog, /yarn vitest run .*deck-name-golden\.test\.ts/);
  assert.doesNotMatch(result.ghLog, /yarn sync-pairings/);
  assert.doesNotMatch(result.ghLog, /yarn golden:generate/);
});

test("a scrape failure stops the job before the golden regenerates", () => {
  const result = runGoldenChain({ scrapeFail: true });
  assert.notStrictEqual(result.status, 0);
  assert.match(result.ghLog, /yarn sync-pairings/);
  assert.doesNotMatch(result.ghLog, /yarn golden:generate/);
});

test("a passing baseline and scrape run the paired regeneration", () => {
  const result = runGoldenChain();
  assert.strictEqual(result.status, 0, result.stderr);
  assert.match(result.ghLog, /yarn sync-pairings/);
  assert.match(result.ghLog, /yarn golden:generate/);
});

test("unchanged listings open no pull request and stage nothing", () => {
  const unchanged = runWorkflowCommand({
    command: syncSteps[pullRequestStepIndex].run,
    commandShims: {
      git: `if [ "$1" = status ]; then printf '%s\\n' ''; fi`,
      gh: `printf '%s\\n' "$*" >> "$GH_LOG"
if [ "$1" = pr ] && [ "$2" = list ]; then printf '%s\\n' "$MOCK_PRS"; fi`,
    },
    env: {
      BRANCH: "automated/pairings-2026-11-22",
      TYPECHECK: "success",
      TESTS: "success",
      MOCK_PRS: "[]",
      GITHUB_SERVER_URL: "https://github.com",
      GITHUB_REPOSITORY: "PocketDecks/pokemon-tcg-pocket-tier-list",
      GITHUB_RUN_ID: "1",
    },
  });
  assert.strictEqual(unchanged.status, 0, unchanged.stderr);
  assert.doesNotMatch(unchanged.ghLog, /pr create/);
  assert.doesNotMatch(unchanged.ghLog, /git add/);
});
const jqBinary = spawnSync("sh", ["-c", "command -v jq"], { encoding: "utf8" }).stdout.trim();

const evaluateCondition = (condition, context) => {
  const expression = condition.replaceAll(/^\$\{\{\s*|\s*\}\}$/g, "").trim();
  return expression.split(/\s*&&\s*/).every((term) => {
    const match = term.match(/^([a-zA-Z0-9_.]+)\s*(==|!=)\s*([a-zA-Z0-9_.]+|'[^']*')$/);
    assert.ok(match, `Unsupported condition term: ${term}`);
    const right = match[3].startsWith("'") ? match[3].slice(1, -1) : context[match[3]];
    return match[2] === "==" ? context[match[1]] === right : context[match[1]] !== right;
  });
};

const resolveExpression = (value, context) =>
  String(value).replaceAll(/\$\{\{\s*([^}]+?)\s*\}\}/g, (_, key) => context[key.trim()] ?? "");

const runSyncDispatchProbe = (step, { workflowFail = false } = {}) =>
  runWorkflowCommand({
    command: step.run,
    commandShims: {
      git: `printf '%s\\n' "git $*" >> "$GH_LOG"\nif [ "$1" = status ]; then printf '%s\\n' ' M analysis/src/data/limitless-decks.json' ' M analysis/src/__fixtures__/deck-name-golden.json'; fi`,
      gh: `printf '%s\\n' "gh $*" >> "$GH_LOG"\nif [ "$1" = pr ] && [ "$2" = list ]; then printf '%s\\n' "$MOCK_PRS"; fi\nif [ "$1" = workflow ] && [ "$2" = run ] && [ "$WORKFLOW_FAIL" = true ]; then printf '%s\\n' 'simulated dispatch failure' >&2; exit 42; fi`,
      jq: `printf '%s\\n' "jq $*" >> "$GH_LOG"\nexec "$JQ_BIN" "$@"`,
      sleep: `printf '%s\\n' "sleep $*" >> "$GH_LOG"`,
    },
    env: {
      BRANCH: "automated/pairings-2026-11-23",
      TYPECHECK: "success",
      TESTS: "success",
      WORKFLOW_FAIL: workflowFail ? "true" : "false",
      JQ_BIN: jqBinary,
      MOCK_PRS: "[]",
      GITHUB_SERVER_URL: "https://github.com",
      GITHUB_REPOSITORY: "PocketDecks/pokemon-tcg-pocket-tier-list",
      GITHUB_RUN_ID: "1",
    },
  });

test("Deploy starts only after a successful push CI run on main", () => {
  const workflow = loadYaml(".github", "workflows", "deploy.yml");
  const trigger = workflow.on.workflow_run;
  assert.deepStrictEqual(trigger.workflows, ["CI"]);
  assert.deepStrictEqual(trigger.types, ["completed"]);
  assert.deepStrictEqual(trigger.branches, ["main"]);
  const condition = workflow.jobs.deploy.if;
  const base = {
    "github.event.workflow_run.conclusion": "success",
    "github.event.workflow_run.event": "push",
  };
  assert.strictEqual(evaluateCondition(condition, base), true);
  assert.strictEqual(
    evaluateCondition(condition, { ...base, "github.event.workflow_run.conclusion": "failure" }),
    false
  );
  assert.strictEqual(
    evaluateCondition(condition, { ...base, "github.event.workflow_run.event": "workflow_dispatch" }),
    false
  );
});

test("Deploy freshness uses the CI run head SHA rather than the default branch SHA", () => {
  const workflow = loadYaml(".github", "workflows", "deploy.yml");
  const steps = workflow.jobs.deploy.steps;
  const expression = workflow.jobs.deploy.env.HEAD_SHA;
  assert.strictEqual(expression, "${{ github.event.workflow_run.head_sha }}");
  const event = {
    "github.event.workflow_run.head_sha": "head-sha",
    "github.sha": "main-sha",
  };
  const resolved = resolveExpression(expression, event);
  assert.strictEqual(resolved, event["github.event.workflow_run.head_sha"]);
  assert.notStrictEqual(resolved, event["github.sha"]);
  const checkout = steps.find((step) => step.uses?.startsWith("actions/checkout@"));
  assert.strictEqual(checkout.with.ref, expression);
  for (const id of ["early_latest", "latest"]) {
    const step = steps.find((entry) => entry.id === id);
    const result = runFreshnessCheck(step, {
      githubSha: resolved,
      initialMainSha: "old-sha",
      fetchedMainSha: event["github.event.workflow_run.head_sha"],
    });
    assert.strictEqual(result.status, 0, result.stderr);
    assert.strictEqual(result.workflowOutput.trim(), "is_latest=true", `${id} verdict`);
  }
});

test("CI accepts manual dispatch", () => {
  const workflow = loadYaml(".github", "workflows", "ci.yml");
  assert.ok(Object.hasOwn(workflow.on, "workflow_dispatch"));
  assert.deepStrictEqual(workflow.on.push.branches, ["main"]);
  assert.deepStrictEqual(workflow.on.pull_request.branches, ["main"]);
});

test("pairings syncs dispatch CI after opening the PR and retry a failed dispatch", () => {
  assert.ok(jqBinary, "jq must be installed for the dispatch probe");
  const step = loadYaml(".github", "workflows", "sync-pairings.yml").jobs.sync.steps.find(
    (entry) => entry.run?.includes("gh pr create")
  );
  const ok = runSyncDispatchProbe(step);
  assert.strictEqual(ok.status, 0, ok.stderr);
  const okLines = ok.ghLog.trim().split("\n");
  const okPr = okLines.findIndex((line) => line.startsWith("gh pr create"));
  const okDispatch = okLines.findIndex((line) => line.startsWith("gh workflow run"));
  assert.ok(okPr >= 0 && okPr < okDispatch, okLines.join("\n"));
  assert.strictEqual(okLines.filter((line) => line.startsWith("gh workflow run")).length, 1);
  assert.match(okLines[okDispatch], /gh workflow run ci\.yml --ref automated\/pairings-2026-11-23/);

  const failed = runSyncDispatchProbe(step, { workflowFail: true });
  assert.notStrictEqual(failed.status, 0);
  const failLines = failed.ghLog.trim().split("\n");
  const failPr = failLines.findIndex((line) => line.startsWith("gh pr create"));
  const failDispatch = failLines.findIndex((line) => line.startsWith("gh workflow run"));
  assert.ok(failPr >= 0 && failPr < failDispatch, failLines.join("\n"));
  assert.strictEqual(failLines.filter((line) => line.startsWith("gh workflow run")).length, 3);
  assert.match(failed.stderr, /Could not dispatch CI for .* after three attempts\./);
});

test("pairings job can dispatch workflows", () => {
  const workflow = loadYaml(".github", "workflows", "sync-pairings.yml");
  assert.strictEqual(workflow.permissions.actions, "write");
});

test("every job and the Firestore rules step set timeout-minutes", () => {
  const expected = {
    "ci.yml": { frontend: 15, analysis: 10, kofi: 10, actionlint: 5, premium: 5 },
    "preview.yml": { preview: 25 },
    "deploy.yml": { deploy: 25 },
    "sync-pairings.yml": { sync: 15 },
    "dependabot-auto-merge.yml": { "auto-merge": 25 },
  };
  for (const [file, jobs] of Object.entries(expected)) {
    const workflow = loadYaml(".github", "workflows", file);
    for (const [jobId, minutes] of Object.entries(jobs)) {
      assert.strictEqual(workflow.jobs[jobId]["timeout-minutes"], minutes, `${file}/${jobId}`);
    }
  }
  const rules = loadYaml(".github", "workflows", "ci.yml").jobs.frontend.steps.find(
    (step) => step.name === "Test Firestore rules"
  );
  assert.strictEqual(rules["timeout-minutes"], 5);
});

test("analysis runs tests under a symlinked temporary directory", () => {
  const steps = loadYaml(".github", "workflows", "ci.yml").jobs.analysis.steps;
  const step = steps.find((entry) => entry.run?.includes("ln -s"));
  assert.ok(step, "a step must create a symlink");
  assert.match(step.run, /mktemp -d/);
  assert.match(step.run, /ln -s "\$real_tmp" "\$link_tmp"/);
  assert.match(step.run, /TMPDIR="\$link_tmp" yarn test/);
});

test("build runs typecheck and lint before build:site", () => {
  const scripts = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).scripts;
  assert.strictEqual(scripts.build, "yarn typecheck && yarn lint && yarn build:site");
  assert.strictEqual(scripts["build:site"], "vite build");
  assert.match(scripts["prebuild:site"], /generate-sitemap\.js/);
  assert.match(scripts["postbuild:site"], /verify-dist-html\.js/);
});
test("Dependabot auto-merge waits for green CI and excludes major or card-data updates", () => {
  const workflow = loadYaml(".github", "workflows", "dependabot-auto-merge.yml");
  assert.strictEqual(workflow.name, "Dependabot auto-merge");
  assert.deepEqual(Object.keys(workflow.jobs), ["auto-merge"]);
  const job = workflow.jobs["auto-merge"];
  assert.strictEqual(
    job.if,
    "github.event.pull_request.user.login == 'dependabot[bot]' && github.event.pull_request.draft == false"
  );
  assert.deepEqual(
    { ...workflow.permissions },
    {
      checks: "read",
      contents: "write",
      "pull-requests": "write",
    }
  );
  const metadata = job.steps.find((step) =>
    step.uses?.startsWith("dependabot/fetch-metadata@")
  );
  assert.strictEqual(
    metadata.uses,
    "dependabot/fetch-metadata@25dd0e34f4fe68f24cc83900b1fe3fe149efef98"
  );
  assert.strictEqual(metadata.with["compat-lookup"], true);

  const eligibility = job.steps.find((step) => step.id === "eligible");
  const decide = ({ updateType, dependencies = "semver", score = "0" }) =>
    runWorkflowCommand({
      command: eligibility.run,
      env: {
        UPDATE_TYPE: updateType,
        DEPENDENCY_NAMES: dependencies,
        COMPATIBILITY_SCORE: score,
      },
    });
  assert.strictEqual(decide({ updateType: "version-update:semver-patch" }).workflowOutput.trim(), "merge=true");
  assert.strictEqual(decide({ updateType: "version-update:semver-minor", score: "95" }).workflowOutput.trim(), "merge=true");
  assert.strictEqual(decide({ updateType: "version-update:semver-major", score: "100" }).workflowOutput.trim(), "merge=false");
  assert.strictEqual(decide({ updateType: "" }).workflowOutput.trim(), "merge=false");
  assert.strictEqual(
    decide({ updateType: "version-update:semver-patch", dependencies: "pokemon-tcg-pocket-cards" }).workflowOutput.trim(),
    "merge=false"
  );
  assert.strictEqual(
    decide({ updateType: "security-update:semver-patch", score: "79" }).workflowOutput.trim(),
    "merge=false"
  );

  const merge = job.steps.find((step) => step.name === "Merge after required checks pass");
  const ghChecksShim = [
    String.raw`printf '%s\n' "gh $*" >> "$GH_LOG"`,
    'if [ "$1" = pr ] && [ "$2" = checks ]; then',
    '  json_fields=""',
    '  while [ "$#" -gt 0 ]; do',
    '    if [ "$1" = --json ]; then json_fields="$2"; fi',
    '    shift',
    '  done',
    '  for field in $(printf "%s" "$json_fields" | tr "," " "); do',
    '    case " $VALID_FIELDS " in',
    '      *" $field "*) ;;',
    String.raw`      *) echo "Unknown JSON field: \"$field\"" >&2; exit 1 ;;`,
    '    esac',
    '  done',
    String.raw`  printf '%s\n' "$MOCK_CHECKS"`,
    "fi",
  ].join("\n");
  const requiredNames = ["frontend", "analysis", "kofi", "actionlint", "premium", "preview"];
  const runMerge = (state, requiredState = state) =>
    runWorkflowCommand({
      command: merge.run,
      commandShims: {
        gh: ghChecksShim,
        jq: `exec "$JQ_BIN" "$@"`,
        sleep: `printf '%s\\n' "sleep $*" >> "$GH_LOG"`,
      },
      env: {
        PR_NUMBER: "42",
        GITHUB_REPOSITORY: "PocketDecks/pokemon-tcg-pocket-tier-list",
        JQ_BIN: jqBinary,
        VALID_FIELDS: "bucket completedAt description event link name startedAt state workflow",
        MOCK_CHECKS: JSON.stringify([
          ...requiredNames.map((name) => ({
            name,
            state: name === "frontend" ? requiredState : state,
          })),
          { name: "Deploy Preview", state: "SUCCESS" },
          { name: "CodeRabbit", state: "SKIPPED" },
        ]),
      },
    });
  const green = runMerge("SUCCESS");
  assert.strictEqual(green.status, 0, green.stderr);
  assert.match(green.ghLog, /gh pr checks 42 --repo PocketDecks\/pokemon-tcg-pocket-tier-list --json name,state/);
  assert.match(green.ghLog, /gh pr merge 42 --repo PocketDecks\/pokemon-tcg-pocket-tier-list --squash/);
  const pending = runMerge("SUCCESS", "IN_PROGRESS");
  assert.strictEqual(pending.status, 0, pending.stderr);
  assert.doesNotMatch(pending.ghLog, /gh pr merge/);
  const failed = runMerge("FAILURE");
  assert.strictEqual(failed.status, 0, failed.stderr);
  assert.doesNotMatch(failed.ghLog, /gh pr merge/);
  const skippedRequired = runMerge("SUCCESS", "SKIPPED");
  assert.strictEqual(skippedRequired.status, 0, skippedRequired.stderr);
  assert.doesNotMatch(skippedRequired.ghLog, /gh pr merge/);
});

test("actionlint install checks the pinned archive hash with sha256sum", () => {
  const workflow = loadYaml(".github", "workflows", "ci.yml");
  const job = workflow.jobs.actionlint;
  assert.ok(job, "ci.yml must contain the actionlint job");
  const install = job.steps.find((step) => step.name === "Install actionlint");
  assert.ok(install, "actionlint install step");
  const hashLine = install.run
    .split("\n")
    .find((line) => line.includes("8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8"));
  assert.ok(hashLine, "pinned archive hash line");
  assert.match(hashLine, /printf '%s {2}%s/);
  assert.match(hashLine, /actionlint_1\.7\.12_linux_amd64\.tar\.gz/);
  assert.match(hashLine, /\| sha256sum -c -$/);
  assert.doesNotMatch(install.run, /checksums\.txt/);
});

test("CI verifies the committed premium version before merge", () => {
  const ci = loadYaml(".github", "workflows", "ci.yml");
  const job = ci.jobs.premium;
  assert.ok(job, "ci.yml must contain the premium job");
  const condition = job.if;
  const repository = "PocketDecks/pokemon-tcg-pocket-tier-list";
  const groups = condition.split(" && ");
  assert.strictEqual(groups.length, 2, "the condition must have an actor guard and a repository guard");
  const actorGuard = groups[0].match(/^([a-zA-Z0-9_.]+) != '([^']+)'$/);
  assert.ok(actorGuard, `Unsupported actor guard: ${groups[0]}`);
  assert.strictEqual(groups[1].startsWith("(") && groups[1].endsWith(")"), true);
  const terms = groups[1].slice(1, -1).split(" || ");
  assert.strictEqual(terms.length, 2, "the repository guard must have exactly two terms");
  const notPr = terms[0].trim().match(/^([a-zA-Z0-9_.]+) != '([^']+)'$/);
  const sameRepo = terms[1].trim().match(/^([a-zA-Z0-9_.]+) == ([a-zA-Z0-9_.]+)$/);
  assert.ok(notPr, `Unsupported condition term: ${terms[0]}`);
  assert.ok(sameRepo, `Unsupported condition term: ${terms[1]}`);
  const evaluate = (context) =>
    (context[actorGuard[1]] ?? "") !== actorGuard[2] &&
    ((context[notPr[1]] ?? "") !== notPr[2] ||
      (context[sameRepo[1]] ?? "") === (context[sameRepo[2]] ?? sameRepo[2]));
  assert.strictEqual(
    evaluate({
      "github.actor": "leonid-dalin",
      "github.event_name": "pull_request",
      "github.event.pull_request.head.repo.full_name": repository,
      "github.repository": repository,
    }),
    true
  );
  assert.strictEqual(
    evaluate({
      "github.actor": "leonid-dalin",
      "github.event_name": "pull_request",
      "github.event.pull_request.head.repo.full_name": "fork/repo",
      "github.repository": repository,
    }),
    false
  );
  assert.strictEqual(
    evaluate({
      "github.actor": "dependabot[bot]",
      "github.event_name": "pull_request",
      "github.event.pull_request.head.repo.full_name": repository,
      "github.repository": repository,
    }),
    false
  );
  assert.strictEqual(
    evaluate({ "github.actor": "leonid-dalin", "github.event_name": "push" }),
    true
  );
  assert.strictEqual(
    evaluate({ "github.actor": "leonid-dalin", "github.event_name": "workflow_dispatch" }),
    true
  );
  const auth = job.steps.find((step) => step.uses?.startsWith("google-github-actions/auth@"));
  assert.strictEqual(auth?.with?.credentials_json, "${{ secrets.FIREBASE_PREMIUM_VERIFIER }}");
  const verify = job.steps.find((step) => step.run?.includes("yarn verify:premium"));
  assert.strictEqual(verify?.["working-directory"], "analysis");
  const ok = runWorkflowCommand({
    command: verify.run,
    commandShims: { yarn: `printf '%s\\n' "$*" >> "$GH_LOG"` },
  });
  assert.strictEqual(ok.status, 0, ok.stderr);
  assert.strictEqual(ok.ghLog.trim(), "verify:premium");
  const fail = runWorkflowCommand({
    command: verify.run,
    commandShims: { yarn: `printf '%s\\n' "$*" >> "$GH_LOG"\nexit 7` },
  });
  assert.notStrictEqual(fail.status, 0);
  assert.strictEqual(fail.ghLog.trim(), "verify:premium");
});
