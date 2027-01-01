import { isMainModule } from "./is-main-module.mjs";
import { main } from "./generate-deck-thumbs.mjs";

if (isMainModule(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(`generate-deck-thumbs: ${error.message}`);
    process.exit(1);
  }
}
