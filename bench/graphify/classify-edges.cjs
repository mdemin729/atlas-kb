// Sorts the edges a verifier called contradicted: an error of the graph, or an artefact of how the
// statement was worded (a constructor call points at the class node, so "declared at line N" names
// the class and not the constructor; a method's line is that of its first annotation).
const fs = require("fs"), path = require("path");
const dir = process.argv[2] ?? "bench/data/audit/graphify-edges"; const out = {}; const by = {};
const ARTEFACT = /(class|record)('s)? declaration|annotation|interface with no constructor/i;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".claims.json"))) {
  const claims = JSON.parse(fs.readFileSync(path.join(dir, f))).claims;
  const read = (s) => JSON.parse(fs.readFileSync(path.join(dir, f.replace(".claims.", `.${s}.`)))).results;
  const v = read("verify"), s = read("second");
  for (const c of claims) {
    const b = (by[c.kind] ??= { edges: 0, wrongEither: 0, wrongBoth: 0, artefacts: 0 }); b.edges++;
    const o = v[c.id].verdict === "contradicted", t = s[c.id].verdict === "contradicted";
    if (!o && !t) continue;
    const note = o ? v[c.id].note : s[c.id].note;
    const kind = ARTEFACT.test(note) ? "wording" : /overload|argument|passes|resolves to/i.test(note) ? "wrong overload" : "wrong target";
    out[`${f.replace(".claims.json", "")}#${c.id}`] = { kind, edge: c.kind, verifiers: o && t ? "both" : o ? "first" : "second", note };
    if (kind === "wording") b.artefacts++; else { b.wrongEither++; b.wrongBoth += o && t; }
  }
}
fs.writeFileSync(`${dir}.classified.json`, JSON.stringify(out, null, 2));
console.table(by);
for (const [k, x] of Object.entries(out)) if (x.kind !== "wording") console.log(x.kind, "|", x.edge, "|", x.verifiers, "|", k, "|", x.note.slice(0, 110));
