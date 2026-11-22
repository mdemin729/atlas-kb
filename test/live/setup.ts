import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

// Loaded before the live tests (see the "test:live" script). They call real models, so unlike
// test/setup.ts this keeps the environment as it is, with whatever provider the machine and `.env`
// are set up for. Only the data directory is replaced, so that the real one is never touched.

const dataDir = mkdtempSync(path.join(os.tmpdir(), "atlas-live-data-"));
process.env.ATLAS_DATA_DIR = dataDir;

process.on("exit", () => {
  try {
    rmSync(dataDir, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // Best effort: the directory is in the temp folder.
  }
});
