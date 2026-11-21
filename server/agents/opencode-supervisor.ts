import { spawn, spawnSync } from "node:child_process";

// Started by opencode.ts in place of OpenCode itself: `node opencode-supervisor.ts <opencode> <args…>`.
// It runs OpenCode, passes its output through, and stops it when the Atlas server goes away. A child
// process gets no signal when its parent is killed outright (always the case on Windows, and what
// `node --watch` does on a restart), but its stdin pipe closes — that is what this process waits for.
// Without it every such restart would leave an `opencode serve` running. It must be started detached:
// on Windows Node kills its ordinary children together with itself, which would end this process
// before it has stopped OpenCode, while OpenCode itself, started through a shell, would survive.

const [bin, ...args] = process.argv.slice(2);

// An npm-installed OpenCode is a .cmd shim on Windows, which only a shell can start.
const child =
  process.platform === "win32"
    ? spawn(`"${bin}" ${args.join(" ")}`, { shell: true, windowsHide: true, stdio: ["ignore", "inherit", "inherit"] })
    : spawn(bin, args, { stdio: ["ignore", "inherit", "inherit"] });

let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  if (child.exitCode !== null || child.signalCode !== null) return;
  // On Windows the server is a grandchild of the shell; only a tree kill reaches it.
  if (process.platform === "win32" && child.pid) {
    const out = spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
    if (!out.error && out.status === 0) return;
  }
  child.kill();
}

child.once("error", (e) => {
  console.error(e.message);
  process.exit(127);
});
child.once("exit", (code) => process.exit(code ?? (stopping ? 0 : 1)));

process.stdin.once("end", stop).once("close", stop).once("error", stop);
process.stdin.resume();
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.once(signal, stop);
