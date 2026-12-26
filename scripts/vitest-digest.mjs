import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const paths = process.argv.slice(2);
if (paths.length === 0) {
  console.error("usage: node scripts/vitest-digest.mjs <report.json> [...]");
  process.exit(1);
}
const rows = [];
for (const file of paths) {
  const report = JSON.parse(readFileSync(file, "utf8"));
  for (const result of report.testResults ?? []) {
    const name = result.name.replaceAll("\\", "/").split("/").slice(-2).join("/");
    for (const assertion of result.assertionResults ?? []) {
      rows.push(`${name}\t${assertion.fullName}\t${assertion.status}`);
    }
  }
}
rows.sort();
const digest = createHash("sha256").update(rows.join("\n")).digest("hex");
console.log(`VITEST-DIGEST ${digest} ${rows.length}`);
console.log(`VITEST-COUNTS total=${rows.length} passed=${rows.filter((r) => r.endsWith("\tpassed")).length} failed=${rows.filter((r) => r.endsWith("\tfailed")).length} skipped=${rows.filter((r) => r.endsWith("\tpending") || r.endsWith("\tskipped")).length}`);
process.exit(rows.length > 0 && rows.every((row) => row.endsWith("\tpassed")) ? 0 : 1);
