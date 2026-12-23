const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");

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

module.exports = { root, runWorkflowCommand };
