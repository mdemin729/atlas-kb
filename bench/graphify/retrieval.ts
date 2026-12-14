// One call per task with the question as it is asked: which evidence files does the reply name?
import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { loadSuite, loadTasks } from "../paths.ts";
const kept = readFileSync("bench/data/kept.txt", "utf8").trim().split(",");
const tasks = loadTasks(loadSuite("micronaut")).filter((t) => kept.includes(t.id));
async function open(url: string) { const c = new Client({ name: "retrieval", version: "0" }); await c.connect(new StreamableHTTPClientTransport(new URL(url))); return c; }
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const graph = new Client({ name: "retrieval", version: "0" });
await graph.connect(new StdioClientTransport({ command: process.env.ATLAS_BENCH_GRAPH_COMMAND!, args: ["bench/data/graphify/all/graphify-out/graph.json"], env: { ...process.env, GRAPHIFY_BACKEND: "none", GRAPHIFY_QUERY_LOG_DISABLE: "1", GRAPHIFY_MAX_GRAPH_BYTES: "4GB" } as any }));
const atlas = await open("http://127.0.0.1:4471/mcp?code=off");
const text = (r: any) => (r.content ?? []).map((c: any) => c.text ?? "").join("\n");
const recall = (task: any, reply: string) => task.files.filter((alts: string[]) => alts.some((f) => reply.includes(f) || reply.includes(f.split("/").slice(1).join("/")))).length / task.files.length;
const byName = (task: any, reply: string) => task.files.filter((alts: string[]) => alts.some((f) => reply.includes(f.split("/").pop()!))).length / task.files.length;
// The wiki search takes 300 characters at most; a longer question is cut at a word.
const cut = (q: string) => (q.length <= 300 ? q : q.slice(0, 300).replace(/\s+\S*$/, ""));
const rows: any[] = [];
for (const task of tasks) {
  const row: any = { id: task.id };
  for (const budget of process.env.RETRIEVAL_SKIP_GRAPH ? [] : [2000, 8000]) {
    const reply = text(await graph.callTool({ name: "query_graph", arguments: { question: task.question, token_budget: budget } }, undefined, { timeout: 300000 }));
    row[`g${budget}`] = recall(task, reply); row[`g${budget}chars`] = reply.length;
  }
  const reply = text(await atlas.callTool({ name: "search", arguments: { query: cut(task.question) } }));
  row.atlas = recall(task, reply); row.atlasName = byName(task, reply); row.atlasChars = reply.length; row.atlasEmpty = /no (results|matches)|nothing/i.test(reply.slice(0, 200));
  rows.push(row); console.log(JSON.stringify(row));
}
const mean = (k: string) => (rows.reduce((s, r) => s + Number(r[k]), 0) / rows.length).toFixed(2);
console.log("mean", Object.fromEntries(["g2000", "g8000", "atlas", "atlasName", "g2000chars", "g8000chars", "atlasChars"].map((k) => [k, mean(k)])), "tasks with any hit", Object.fromEntries(["g2000", "g8000", "atlas", "atlasName"].map((k) => [k, rows.filter((r) => r[k] > 0).length])));
await graph.close(); await atlas.close();
