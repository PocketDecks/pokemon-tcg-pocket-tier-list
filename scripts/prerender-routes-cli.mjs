import { isMainModule } from "./is-main-module.mjs";
import { main } from "./prerender-routes.js";

if (isMainModule(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
