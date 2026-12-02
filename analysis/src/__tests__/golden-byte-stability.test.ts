import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { buildGolden } from "../../scripts/generate-deck-name-golden";

describe("golden generation byte stability", () => {
  it(
    "produces identical bytes on repeated generation",
    () => {
      const first = `${JSON.stringify(buildGolden(), null, 2)}\n`;
      const second = `${JSON.stringify(buildGolden(), null, 2)}\n`;
      expect(first).toBe(second);
    },
    30_000
  );

  it(
    "matches the committed golden byte for byte",
    () => {
      const committed = readFileSync(
        resolve(__dirname, "../__fixtures__/deck-name-golden.json"),
        "utf8"
      );
      expect(`${JSON.stringify(buildGolden(), null, 2)}\n`).toBe(committed);
    },
    30_000
  );
});
