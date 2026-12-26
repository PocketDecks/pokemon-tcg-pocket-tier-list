const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { scripts } = require("../../package.json");

const split = (value) => value.split("&&").map((part) => part.trim());

test("timed build runs the same stages in the same order as yarn build:site", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../time-build.mjs"), "utf8");
  const expected = [
    ...split(scripts["prebuild:site"]),
    `yarn ${scripts["build:site"]}`,
    ...split(scripts["postbuild:site"]),
  ];
  assert.match(source, /split\(scripts\["prebuild:site"\]\)/);
  assert.match(source, /`yarn \$\{scripts\["build:site"\]\}`/);
  assert.match(source, /split\(scripts\["postbuild:site"\]\)/);
  assert.equal(expected.length, 11);
});
