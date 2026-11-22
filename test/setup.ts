import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

// Loaded before every test file (see the "test" script in package.json), which is before any
// application module reads the environment. Each test file runs in its own process, so each gets
// a data directory of its own, and none of them sees the real one.

const dataDir = mkdtempSync(path.join(os.tmpdir(), "atlas-test-data-"));
process.env.ATLAS_DATA_DIR = dataDir;

// The tests must give the same result whatever the machine is set up for: no model provider, no
// model default and no harness options from the shell that runs them.
for (const name of Object.keys(process.env)) {
  if (/^(GOOGLE_|GEMINI_|ANTHROPIC_|CLAUDE_CODE_USE_|OPENCODE_)/.test(name) || (name.startsWith("ATLAS_") && name !== "ATLAS_DATA_DIR")) {
    delete process.env[name];
  }
}

process.on("exit", () => {
  try {
    rmSync(dataDir, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // An open database file cannot be removed on Windows; the directory is in the temp folder.
  }
});
