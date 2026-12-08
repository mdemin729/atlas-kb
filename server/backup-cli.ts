import { DATA_DIR, HOST, INSTANCE_ID, PORT } from "./config.ts";
import { createBackup, restoreBackup } from "./backup.ts";

// npm run backup  -- [folder]              writes a backup; the server may be running
// npm run restore -- <folder> [--replace]  restores one; the server must be stopped

/** Whether a server is running on this data directory, as far as its own address tells. */
async function serverRuns(): Promise<boolean> {
  const host = ["0.0.0.0", "::"].includes(HOST) ? "127.0.0.1" : HOST.includes(":") ? `[${HOST}]` : HOST;
  try {
    // A route that answers anyone: the server may have accounts, and this command has none.
    const response = await fetch(`http://${host}:${PORT}/api/health`, { signal: AbortSignal.timeout(2000) });
    const info = (await response.json()) as { instance?: string };
    return info.instance === INSTANCE_ID;
  } catch {
    return false;
  }
}

const [command, ...rest] = process.argv.slice(2);
const flags = rest.filter((arg) => arg.startsWith("--"));
const [folder] = rest.filter((arg) => !arg.startsWith("--"));
const unknown = flags.filter((flag) => flag !== "--replace");

try {
  if (unknown.length > 0) throw new Error(`Unknown option: ${unknown.join(", ")}`);
  if (command === "backup") {
    const { dir, manifest, warnings } = await createBackup(folder);
    const files = manifest.kbs.reduce((sum, kb) => sum + Object.keys(kb.files).length, 0);
    console.log(`Backup written to ${dir}`);
    console.log(`  ${manifest.records.kbs} knowledge bases (${files} files), ${manifest.records.chats} chats, ${manifest.records.jobs} jobs`);
    console.log("  Connections are not in a backup: it holds no access token.");
    if (manifest.records.users > 0) console.log(`  It holds ${manifest.records.users} accounts with the hashes of their passwords: keep it where the data folder may be kept.`);
    for (const warning of warnings) console.warn(`  Warning: ${warning}`);
  } else if (command === "restore") {
    if (!folder) throw new Error("Name the folder of the backup: npm run restore -- <folder> [--replace]");
    if (await serverRuns()) throw new Error(`An Atlas server is running on ${DATA_DIR}. Stop it, restore, and start it again.`);
    const result = await restoreBackup(folder, { replace: flags.includes("--replace") });
    console.log(`Restored the backup of ${result.manifest.createdAt} into ${DATA_DIR}`);
    console.log(`  ${result.kbs} knowledge bases, ${result.chats} chats`);
    if (result.previous) console.log(`  What was here before is backed up in ${result.previous}`);
    if (result.jobsStopped > 0) console.log(`  ${result.jobsStopped} jobs were unfinished in the backup; they are marked as failed and were not started again.`);
    if (result.accounts > 0) console.log(`  ${result.accounts} accounts. Nobody is signed in; if none of them is yours, make one with: npm run admin -- create <name>`);
    if (result.accountsDisabled.length > 0) {
      console.log(`  These accounts came from the backup and are disabled until an administrator enables them: ${result.accountsDisabled.join(", ")}`);
    }
    if (result.sessionsDropped > 0) console.log(`  ${result.sessionsDropped} chats keep their messages, but their agent starts without the memory of them.`);
    if (result.withoutConnection.length > 0) {
      console.log("  No connection of this installation has a token for these repositories; add one in Settings if they are private:");
      for (const url of result.withoutConnection) console.log(`    ${url}`);
    }
  } else {
    throw new Error("Usage: npm run backup -- [folder]   or   npm run restore -- <folder> [--replace]");
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
