import { copyFileSync, existsSync, linkSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { graphOnlyDir, loadSuite, workspaceDir } from "../paths.ts";

// Puts a graph Graphify built where an installed Graphify keeps it: `graphify-out/` of the project.
// For the arms with code the project is the workspace of checkouts, for the arm without it a
// directory with nothing else in it.
//
//   node bench/graphify/place.ts <suite> <folder with graph.json and GRAPH_REPORT.md>
//   node bench/graphify/place.ts <suite> --remove
//
// The workspace is shared with every other arm, which must not find a graph in it: remove it after
// the runs. `graph.json` is linked, not copied (it is hundreds of megabytes); the two must be on one volume.

const [suiteId, source] = process.argv.slice(2);
if (!suiteId || !source) throw new Error("Usage: node bench/graphify/place.ts <suite> <folder | --remove>");
const suite = loadSuite(suiteId);

for (const project of [workspaceDir(suite), graphOnlyDir(suite)]) {
  const out = path.join(project, "graphify-out");
  rmSync(out, { recursive: true, force: true });
  rmSync(path.join(project, ".ignore"), { force: true });
  if (source === "--remove") continue;
  mkdirSync(path.join(out, "cache"), { recursive: true });
  linkSync(path.join(source, "graph.json"), path.join(out, "graph.json"));
  for (const name of ["GRAPH_REPORT.md", "manifest.json", ".graphify_labels.json", ".graphify_analysis.json", ".graphify_build.json"]) {
    if (existsSync(path.join(source, name))) copyFileSync(path.join(source, name), path.join(out, name));
  }
  // The folder the paths of the graph are relative to: this project, whatever the graph was built in.
  writeFileSync(path.join(out, ".graphify_root"), project);
  // A search of the project must not read a graph of one line and hundreds of megabytes as text.
  writeFileSync(path.join(project, ".ignore"), "graphify-out/*\n!graphify-out/GRAPH_REPORT.md\n");
  console.log(`Placed in ${out}`);
}
if (source === "--remove") console.log("Removed.");
