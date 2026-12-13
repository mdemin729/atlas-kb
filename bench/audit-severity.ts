// Sorts the claims an audit found contradicted by how much the error matters. One model call per
// ten claims, without tools: it reads the claim and what the verifier found, not the code.
//   node --disable-warning=ExperimentalWarning bench/audit-severity.ts <name> [--model <id>]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { HOME, WORKDIR } from "./paths.ts";
import { rows } from "./audit-summary.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { model: { type: "string", default: "claude-opus-5-5" } } });
const [name] = positionals;
process.env.ATLAS_DATA_DIR = path.join(HOME, "app");
const { runAgent } = await import("../server/agent.ts");
const cwd = path.join(WORKDIR, "audit-empty");
mkdirSync(cwd, { recursive: true });

export type Severity = "substantive" | "detail" | "nitpick";
const INSTRUCTIONS = `A wiki page about a source repository made a statement, and a reviewer who read the code found it contradicted. For each case say how much the error matters to an engineer who relies on the page:

- "substantive": the page is wrong about what the code does, how parts depend on each other, or when something applies. An engineer acting on it would be misled.
- "detail": the main point holds, but a name, path, artifact, number, default or condition in it is wrong. An engineer would lose time or copy a wrong identifier.
- "nitpick": the statement is true in substance; the reviewer objects to an order of listing, a wording, or something the statement did not really claim.

Judge from the statement and the reviewer's finding alone. Do not use any tool. Reply with one JSON object and nothing else, mapping every label to its class, for example {"E1": "detail"}.`;

const file = path.join(HOME, "audit", `${name}.severity.json`);
const done: Record<string, Severity> = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
const key = (r: { kb: string; page: string; id: string }) => `${r.kb}/${r.page}#${r.id}`;
const open = rows(name).filter((r) => r.verdict === "contradicted" && !done[key(r)]);
for (let i = 0; i < open.length; i += 10) {
  const batch = open.slice(i, i + 10);
  const prompt = batch.map((r, j) => `E${j + 1}. Statement: ${r.text}\n    Reviewer: ${r.note} (${r.evidence})`).join("\n\n");
  for (let attempt = 0; attempt < 4; attempt++) {
    const result = await runAgent({ prompt, cwd, instructions: INSTRUCTIONS, plainSystemPrompt: true, backend: "claude", model: values.model, maxTurns: 4, signal: new AbortController().signal, onEvent() {} });
    try {
      const parsed = JSON.parse(result.text.slice(result.text.indexOf("{"), result.text.lastIndexOf("}") + 1)) as Record<string, Severity>;
      if (batch.every((_, j) => ["substantive", "detail", "nitpick"].includes(parsed[`E${j + 1}`]))) {
        batch.forEach((r, j) => (done[key(r)] = parsed[`E${j + 1}`]));
        writeFileSync(file, JSON.stringify(done, null, 2));
        break;
      }
    } catch {}
  }
}
const all = rows(name);
const bad = all.filter((r) => r.verdict === "contradicted");
const count = (s: Severity) => bad.filter((r) => done[key(r)] === s).length;
console.log(`${name}: ${all.length} claims, contradicted ${bad.length}: substantive ${count("substantive")}, detail ${count("detail")}, nitpick ${count("nitpick")}`);
console.log(`share of all claims: substantive ${((100 * count("substantive")) / all.length).toFixed(1)}%, detail ${((100 * count("detail")) / all.length).toFixed(1)}%, nitpick ${((100 * count("nitpick")) / all.length).toFixed(1)}%`);
process.exit(0);
