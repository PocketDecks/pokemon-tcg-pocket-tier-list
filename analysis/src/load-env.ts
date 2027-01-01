import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { moduleDir } from "./utils/module-paths";

export const createLoadEnv = (dir = moduleDir(import.meta.url)) =>
  (repoRoot = path.resolve(dir, "..", "..")) => {
    config({ path: path.join(repoRoot, ".env"), quiet: true });

    const analysisEnvPath = path.join(repoRoot, "analysis", ".env");
    if (fs.existsSync(analysisEnvPath)) {
      console.warn("analysis/.env is ignored; move its values to the root .env");
    }
  };

export const loadEnv = createLoadEnv();
