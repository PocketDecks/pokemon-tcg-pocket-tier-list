const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const yaml = require("js-yaml");
const { root, runWorkflowCommand } = require("./workflow-command");

const loadYaml = (...segments) =>
  yaml.load(fs.readFileSync(path.join(root, ...segments), "utf8"));

const jqBinary = spawnSync("sh", ["-c", "command -v jq"], { encoding: "utf8" }).stdout.trim();

void test("Dependabot auto-merge waits for green CI and excludes major or card-data updates", () => {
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
      actions: "write",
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
  assert.match(merge.run, /required='\["frontend","analysis","kofi","actionlint","preview"\]'/);
  assert.doesNotMatch(merge.run, /"premium"/);

  const ghShim = [
    String.raw`printf '%s\n' "gh $*" >> "$GH_LOG"`,
    'if [ "$1" = pr ] && [ "$2" = view ]; then',
    String.raw`  printf '%s\n' "$MOCK_HEAD_SHA"`,
    '  exit 0',
    'fi',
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
    '  if [ -n "$MOCK_CHECKS_ERROR" ]; then',
    String.raw`    printf '%s\n' "$MOCK_CHECKS_ERROR" >&2`,
    '    exit 1',
    '  fi',
    String.raw`  printf '%s\n' "$MOCK_CHECKS"`,
    '  exit 0',
    'fi',
    'if [ "$1" = api ]; then',
    String.raw`  printf '%s\n' "$MOCK_MERGE_SHA"`,
    '  exit 0',
    'fi',
  ].join("\n");

  const requiredNames = ["frontend", "analysis", "kofi", "actionlint", "preview"];
  const headSha = "1111111111111111111111111111111111111111";
  const mergeSha = "2222222222222222222222222222222222222222";
  const runMerge = (
    state,
    {
      requiredState = state,
      checks = requiredNames.map((name) => ({
        name,
        state: name === "frontend" ? requiredState : state,
      })),
      checksError = "",
      head = headSha,
    } = {}
  ) =>
    runWorkflowCommand({
      command: merge.run,
      commandShims: {
        gh: ghShim,
        jq: `exec "$JQ_BIN" "$@"`,
        sleep: `printf '%s\\n' "sleep $*" >> "$GH_LOG"`,
      },
      env: {
        PR_NUMBER: "42",
        PR_HEAD_SHA: headSha,
        GITHUB_REPOSITORY: "PocketDecks/pokemon-tcg-pocket-tier-list",
        JQ_BIN: jqBinary,
        VALID_FIELDS: "bucket completedAt description event link name startedAt state workflow",
        MOCK_CHECKS: JSON.stringify([
          ...checks,
          { name: "Deploy Preview", state: "SUCCESS" },
          { name: "CodeRabbit", state: "SKIPPED" },
        ]),
        MOCK_CHECKS_ERROR: checksError,
        MOCK_HEAD_SHA: head,
        MOCK_MERGE_SHA: mergeSha,
      },
    });

  const green = runMerge("SUCCESS");
  assert.strictEqual(green.status, 0, green.stderr);
  assert.match(green.ghLog, /gh pr checks 42 --repo PocketDecks\/pokemon-tcg-pocket-tier-list --json name,state/);
  assert.match(
    green.ghLog,
    new RegExp(`gh api -X PUT repos/PocketDecks/pokemon-tcg-pocket-tier-list/pulls/42/merge -f merge_method=squash -f sha=${headSha} --jq \\.sha`)
  );
  assert.match(
    green.ghLog,
    /gh workflow run ci\.yml --repo PocketDecks\/pokemon-tcg-pocket-tier-list --ref main/
  );

  const withoutPremium = runMerge("SUCCESS", {
    checks: [...requiredNames.map((name) => ({ name, state: "SUCCESS" })), { name: "premium", state: "SKIPPED" }],
  });
  assert.strictEqual(withoutPremium.status, 0, withoutPremium.stderr);
  assert.match(withoutPremium.ghLog, /gh api -X PUT/);

  const pending = runMerge("SUCCESS", { requiredState: "IN_PROGRESS" });
  assert.strictEqual(pending.status, 0, pending.stderr);
  assert.doesNotMatch(pending.ghLog, /gh api/);
  assert.match(pending.ghLog, /sleep 30/);

  const failed = runMerge("FAILURE");
  assert.strictEqual(failed.status, 0, failed.stderr);
  assert.doesNotMatch(failed.ghLog, /gh api/);

  const skippedRequired = runMerge("SUCCESS", { requiredState: "SKIPPED" });
  assert.strictEqual(skippedRequired.status, 0, skippedRequired.stderr);
  assert.doesNotMatch(skippedRequired.ghLog, /gh api/);

  const noChecksYet = runMerge("SUCCESS", { checksError: "no checks reported" });
  assert.strictEqual(noChecksYet.status, 0, noChecksYet.stderr);
  assert.match(noChecksYet.ghLog, /sleep 30/);
  assert.doesNotMatch(noChecksYet.ghLog, /gh api/);

  const cliFailure = runMerge("SUCCESS", { checksError: "HTTP 401: Bad credentials" });
  assert.notStrictEqual(cliFailure.status, 0);
  assert.match(cliFailure.stderr, /Could not read checks: HTTP 401: Bad credentials/);
  assert.doesNotMatch(cliFailure.ghLog, /gh api/);

  const changedHead = runMerge("SUCCESS", { head: "3333333333333333333333333333333333333333" });
  assert.strictEqual(changedHead.status, 0, changedHead.stderr);
  assert.doesNotMatch(changedHead.ghLog, /gh api/);
});

void test("Deploy accepts the CI dispatch that follows an auto-merge", () => {
  const condition = loadYaml(".github", "workflows", "deploy.yml").jobs.deploy.if;
  assert.match(condition, /github\.event\.workflow_run\.conclusion == 'success'/);
  const events = [...condition.matchAll(/github\.event\.workflow_run\.event == '([^']+)'/g)].map(
    (match) => match[1]
  );
  assert.deepEqual(events, ["push", "workflow_dispatch"]);
});
