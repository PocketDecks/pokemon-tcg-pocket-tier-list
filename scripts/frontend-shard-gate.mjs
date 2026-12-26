import { pathToFileURL } from "node:url";

export const checkShardResults = (results) => {
  const expected = ["success", "success"];
  return (
    Array.isArray(results) &&
    results.length === expected.length &&
    results.every((result, index) => result === expected[index])
  );
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!checkShardResults(process.argv.slice(2))) {
    console.error(`Vitest shard outcomes did not both succeed: ${process.argv.slice(2).join(", ") || "none"}`);
    process.exit(1);
  }
}
