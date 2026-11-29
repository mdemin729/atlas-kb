import path from "node:path";
import { HOME } from "./paths.ts";

// The entry point of `npm run bench`. The application modules the benchmark borrows (the path rule,
// the agent backends a judge runs on) read the environment when they are imported, so the benchmark's
// own data directory is named before any of them is loaded: nothing here touches the real `data/`
// except the commands that copy knowledge bases out of it.

process.env.ATLAS_DATA_DIR = path.join(HOME, "app");

const { main } = await import("./main.ts");
try {
  await main(process.argv.slice(2));
  // A backend may keep a server or a worker alive; the command is done when `main` returns.
  process.exit(process.exitCode ?? 0);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
