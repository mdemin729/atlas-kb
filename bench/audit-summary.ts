// Summary of an audit made by bench/audit.ts. Calls no model.
//   node bench/audit-summary.ts <name> [<name> ...]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HOME } from "./paths.ts";

type Verdict = "supported" | "contradicted" | "undecided";
interface Row {
  kb: string;
  page: string;
  id: string;
  text: string;
  verdict: Verdict;
  second?: Verdict;
  evidence: string;
  note: string;
}

const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));
const pct = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(1)}%` : "-");

export function rows(name: string): Row[] {
  const dir = path.join(HOME, "audit", name);
  const out: Row[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".claims.json")).sort()) {
    const verify = path.join(dir, file.replace(".claims.json", ".verify.json"));
    if (!existsSync(verify)) continue;
    const claims = read(path.join(dir, file));
    const checked = read(verify);
    const second = existsSync(verify.replace(".verify.json", ".second.json")) ? read(verify.replace(".verify.json", ".second.json")) : null;
    for (const claim of claims.claims) {
      const result = checked.results[claim.id];
      out.push({ kb: claims.kb, page: claims.page, id: claim.id, text: claim.text, verdict: result.verdict, second: second?.results[claim.id]?.verdict, evidence: result.evidence, note: result.note });
    }
  }
  return out;
}

function cost(name: string): number {
  const dir = path.join(HOME, "audit", name);
  return readdirSync(dir).reduce((sum, file) => sum + (read(path.join(dir, file)).costUsd ?? 0), 0);
}

const line = (label: string, set: Row[]) => {
  const n = (v: Verdict) => set.filter((r) => r.verdict === v).length;
  return `${label.padEnd(26)} claims ${String(set.length).padStart(4)}  supported ${pct(n("supported"), set.length).padStart(6)}  contradicted ${pct(n("contradicted"), set.length).padStart(6)}  undecided ${pct(n("undecided"), set.length).padStart(6)}`;
};

// Imported by bench/audit-severity.ts for `rows`: the summary is printed only when this file is the one that was started.
// AUDIT_ONLY=<kb,kb,...> keeps the summary to those knowledge bases, to compare two audits on the same repositories.
const only = process.env.AUDIT_ONLY?.split(",");
const started = path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url);
for (const name of started ? process.argv.slice(2) : []) {
  const all = rows(name).filter((r) => !only || only.includes(r.kb));
  const pages = new Set(all.map((r) => `${r.kb}/${r.page}`));
  console.log(`\n== ${name}: ${pages.size} pages, $${cost(name).toFixed(2)}`);
  console.log(line("all", all));
  const kind = (r: Row) => (r.page.includes("/") ? "component pages" : r.page);
  for (const k of [...new Set(all.map(kind))]) console.log(line(k, all.filter((r) => kind(r) === k)));
  const twice = all.filter((r) => r.second);
  if (twice.length) {
    const same = twice.filter((r) => r.second === r.verdict).length;
    console.log(`two verifiers: ${twice.length} claims, same verdict on ${pct(same, twice.length)}; contradicted by first ${twice.filter((r) => r.verdict === "contradicted").length}, by second ${twice.filter((r) => r.second === "contradicted").length}, by both ${twice.filter((r) => r.verdict === "contradicted" && r.second === "contradicted").length}`);
  }
  const bad = [...pages].filter((p) => all.some((r) => `${r.kb}/${r.page}` === p && r.verdict === "contradicted")).length;
  console.log(`pages with at least one contradicted claim: ${bad} of ${pages.size}`);
  if (process.env.AUDIT_LIST) for (const r of all.filter((r) => r.verdict === "contradicted")) console.log(`- ${r.kb}/${r.page} ${r.id}: ${r.text}\n    ${r.evidence} — ${r.note}`);
}
