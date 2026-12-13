// Audit of the wiki pages against the code they were written from. Not a benchmark of sessions: it
// asks how much of what a page states is true.
//
//   node --disable-warning=ExperimentalWarning bench/audit.ts <data dir> <name> [options]
//
//   --pages <n>        component pages sampled per repository beside architecture.md and interfaces.md (default 2)
//   --claims <n>       claims taken from one page (default 8)
//   --extract <model>  the model that takes claims out of a page (default claude-sonnet-5-5)
//   --verify <model>   the model that checks them in the clone (default claude-opus-5-5)
//   --second <model>   a second verifier, to see how far two verifiers agree
//   --second-every <n> the second verifier checks every n-th page (default 5; 1 for every page)
//   --only <ids>       knowledge bases to audit (default: every repository knowledge base)
//   --parallel <n>     pages under way at a time (default 4)
//
// Two steps per page, each recorded in bench/data/audit/<name>/ and skipped when it is there:
// 1. A model without tools reads the page and takes out claims about the code that can be checked.
// 2. A model with read access to the clone, and without the page, says of each claim whether the
//    code supports it, contradicts it, or does not let it be decided.
// A system knowledge base is not audited here: its claims span repositories.
//
// Every call costs usage. The verifier is a model, so its verdicts are evidence, not ground truth:
// the record keeps the file and line it names for each verdict, so that a person can check a sample.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { HOME, WORKDIR } from "./paths.ts";
import { shuffled } from "./stats.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    pages: { type: "string", default: "2" },
    claims: { type: "string", default: "8" },
    extract: { type: "string", default: "claude-sonnet-5-5" },
    verify: { type: "string", default: "claude-opus-5-5" },
    second: { type: "string" },
    "second-every": { type: "string", default: "5" },
    only: { type: "string" },
    parallel: { type: "string", default: "4" },
  },
});
const [dataArg, name] = positionals;
if (!dataArg || !name) {
  console.error("Usage: node bench/audit.ts <data dir> <name> [options]");
  process.exit(1);
}
const dataDir = path.resolve(dataArg);
// The application modules read the environment when they are imported.
process.env.ATLAS_DATA_DIR = path.join(HOME, "app");
const { runAgent } = await import("../server/agent.ts");

const outDir = path.join(HOME, "audit", name);
const emptyDir = path.join(WORKDIR, "audit-empty");
mkdirSync(outDir, { recursive: true });
mkdirSync(emptyDir, { recursive: true });

export type AuditVerdict = "supported" | "contradicted" | "undecided";
interface Claim {
  id: string;
  text: string;
  /** What the page cites for the claim, as written there; empty when it cites nothing. */
  cites: string;
}
interface Checked {
  verdict: AuditVerdict;
  /** `path:line` in the clone that settles the claim, as the verifier names it. */
  evidence: string;
  note: string;
}

const EXTRACT = (count: number) => `You take checkable claims out of one page of an architecture wiki that was written about a source repository.

Pick ${count} claims, spread over the whole page from its top to its end, not only from its first section. A claim is one statement about the code that reading the code can prove or disprove: what a named class, function, module, file or configuration key does; which part calls or depends on which; in what order something happens; what a default value is. Prefer the specific over the general. Leave out statements nobody could check in the code (purpose, history, opinion) and do not pick a claim because it looks safe.

Word each claim so that it stands alone: name the thing it is about in full, as the page does. Do not improve or correct it; say what the page says. If the page gives a file or a line for it, copy that reference as "cites", else use "".

Do not use any tool. Reply with one JSON array and nothing else: [{"text": "...", "cites": "..."}].`;

const VERIFY = `You check statements about a source repository against its code. The repository is in the directory the prompt names; you may read it with Read, Glob and Grep, and nothing else.

For each statement decide one of:
- "supported": you found the code that makes it true. Minor wording differences do not matter.
- "contradicted": you found code that makes it false, in its main point or in a detail it states (a name, an order, a default, a dependency).
- "undecided": after looking you can neither confirm nor refute it from the code.

Look in the code for every statement; do not answer from what you know of the project, and do not assume a statement is true because it sounds right. A reference the statement comes with is a hint where to look, not evidence. Give for each verdict the file and line that settles it, relative to the repository, and one sentence saying what is there.

Reply at the end with one JSON object and nothing else, mapping every label to its result:
{"C1": {"verdict": "supported", "evidence": "src/main/java/Foo.java:42", "note": "..."}}`;

function json<T>(reply: string, open: string, close: string): T | null {
  const start = reply.indexOf(open);
  const end = reply.lastIndexOf(close);
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(reply.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

async function ask(run: { prompt: string; instructions: string; model: string; readDirs?: string[]; maxTurns: number }) {
  let failure = "";
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      return await runAgent({
        prompt: run.prompt,
        cwd: emptyDir,
        readDirs: run.readDirs,
        instructions: run.instructions,
        plainSystemPrompt: true,
        backend: "claude",
        model: run.model,
        maxTurns: run.maxTurns,
        signal: new AbortController().signal,
        onEvent() {},
      });
    } catch (e) {
      failure = (e as Error).message.slice(0, 300);
      await new Promise((resolve) => setTimeout(resolve, 30_000 * (attempt + 1)));
    }
  }
  throw new Error(failure);
}

function mdFiles(dir: string, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      return entry.isDirectory() ? mdFiles(path.join(dir, entry.name), rel) : entry.name.endsWith(".md") ? [rel] : [];
    });
}

/** The pages of one knowledge base that are audited: two of fixed name, and a seeded sample of the others. */
function sample(kb: string): string[] {
  const all = mdFiles(path.join(dataDir, "kbs", kb));
  const fixed = ["architecture.md", "interfaces.md"].filter((page) => all.includes(page));
  const components = all.filter((page) => page.includes("/"));
  return [...fixed, ...shuffled(components, `audit:${kb}`).slice(0, Number(values.pages))];
}

const body = (page: string) => page.replace(/^---\n[\s\S]*?\n---\n/, "");
const fileOf = (kb: string, page: string, step: string) => path.join(outDir, `${kb}__${page.replace(/[\\/]/g, "_").replace(/\.md$/, "")}.${step}.json`);

async function verify(kb: string, claims: Claim[], model: string): Promise<{ results: Record<string, Checked>; costUsd: number | null; turns: number | null }> {
  const clone = path.join(dataDir, "repos", kb);
  const prompt = [`The repository is in ${clone}.`, "", "Statements:", "", ...claims.map((claim) => `${claim.id}. ${claim.text}${claim.cites ? ` (reference given: ${claim.cites})` : ""}`)].join("\n");
  let failure = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await ask({ prompt, instructions: VERIFY, model, readDirs: [clone], maxTurns: 120 });
    const parsed = json<Record<string, Checked>>(result.text, "{", "}");
    if (parsed && claims.every((claim) => ["supported", "contradicted", "undecided"].includes(parsed[claim.id]?.verdict))) {
      return { results: parsed, costUsd: result.costUsd, turns: result.numTurns };
    }
    failure = result.text.slice(0, 300);
  }
  throw new Error(`No verdict for every claim: ${failure}`);
}

async function auditPage(kb: string, page: string, index: number): Promise<void> {
  const claimsFile = fileOf(kb, page, "claims");
  if (!existsSync(claimsFile)) {
    const text = body(readFileSync(path.join(dataDir, "kbs", kb, page), "utf8"));
    let claims: Claim[] | null = null;
    let cost: number | null = null;
    for (let attempt = 0; attempt < 3 && !claims; attempt++) {
      const result = await ask({ prompt: `The page \`${page}\` of the wiki of the repository \`${kb}\`:\n\n<page>\n${text}\n</page>`, instructions: EXTRACT(Number(values.claims)), model: values.extract, maxTurns: 4 });
      const parsed = json<{ text: string; cites?: string }[]>(result.text, "[", "]");
      if (parsed?.length && parsed.every((claim) => typeof claim.text === "string")) {
        claims = parsed.slice(0, Number(values.claims)).map((claim, i) => ({ id: `C${i + 1}`, text: claim.text, cites: claim.cites ?? "" }));
        cost = result.costUsd;
      }
    }
    if (!claims) throw new Error(`No claims from ${kb}/${page}`);
    writeFileSync(claimsFile, JSON.stringify({ kb, page, model: values.extract, costUsd: cost, claims }, null, 2));
  }
  const { claims } = JSON.parse(readFileSync(claimsFile, "utf8")) as { claims: Claim[] };
  const steps: [string, string][] = [["verify", values.verify]];
  if (values.second && index % Number(values["second-every"]) === 0) steps.push(["second", values.second]);
  for (const [step, model] of steps) {
    const file = fileOf(kb, page, step);
    if (existsSync(file)) continue;
    const checked = await verify(kb, claims, model);
    writeFileSync(file, JSON.stringify({ kb, page, model, ...checked }, null, 2));
  }
  console.log(`${kb}/${page}`);
}

const kbs = (values.only ? values.only.split(",") : readdirSync(path.join(dataDir, "kbs"))).filter((kb) => existsSync(path.join(dataDir, "repos", kb, ".git")));
const queue = kbs.flatMap((kb) => sample(kb).map((page) => ({ kb, page }))).map((item, index) => ({ ...item, index }));
console.log(`${name}: ${kbs.length} repositories, ${queue.length} pages`);
let failed = 0;
await Promise.all(
  Array.from({ length: Number(values.parallel) }, async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      try {
        await auditPage(item.kb, item.page, item.index);
      } catch (e) {
        failed++;
        console.error(`${item.kb}/${item.page}: ${(e as Error).message}`);
      }
    }
  }),
);
console.log(`done, ${failed} failed`);
process.exit(failed ? 1 : 0);
