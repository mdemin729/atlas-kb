# Samples edges of the Graphify graph as checkable statements, in the layout bench/audit.ts reads:
# a data directory with a dummy page per batch, and the claims of each batch already written.
import json, os, random, re, sys
ROOT = 'bench/data'
g = json.load(open(f'{ROOT}/graphify/all/graphify-out/graph.json', encoding='utf8'))
N = {n['id']: n for n in g['nodes']}
SRC = re.compile(r'^repos/([^/]+)/(.*/src/main/.*\.(?:java|kt|groovy))$')
def where(n):
    m = SRC.match(n.get('source_file') or '')
    return (m.group(1), m.group(2), (n.get('source_location') or '').lstrip('L')) if m else None
name = lambda n: n['label'].strip('.').replace('()', '')
by = {}
for e in g['links']:
    kind = ('calls-inferred' if e['relation'] == 'calls' and e['confidence'] == 'INFERRED' else
            'calls-extracted' if e['relation'] == 'calls' and e['confidence'] == 'EXTRACTED' else
            'dispatch' if e['relation'] == 'dispatches_to' else None)
    if not kind: continue
    s, t = N[e['source']], N[e['target']]
    ws, wt = where(s), where(t)
    if not ws or not wt or ws[0] != wt[0] or not ws[2] or not wt[2]: continue
    # A call inside one file to a method of the same file is the easy case; keep the edges between files.
    if kind != 'dispatch' and ws[1] == wt[1]: continue
    by.setdefault(ws[0], {}).setdefault(kind, []).append((e, s, t, ws, wt))
out_data, out_audit = f'{ROOT}/graphify/audit-data', f'{ROOT}/audit/graphify-edges'
os.makedirs(out_audit, exist_ok=True)
PLAN = [('calls-inferred', 6), ('dispatch', 4), ('calls-extracted', 6)]
total = 0
for repo in sorted(by):
    rnd = random.Random(f'graphify-edges:{repo}')
    picked = []
    for kind, count in PLAN:
        pool = sorted(by[repo].get(kind, []), key=lambda x: (x[0]['source'], x[0]['target'], x[0].get('source_location') or ''))
        picked += [(kind, x) for x in rnd.sample(pool, min(count, len(pool)))]
    rnd.shuffle(picked)
    for page in range(0, len(picked), 8):
        batch = picked[page:page + 8]
        if not batch: continue
        claims = []
        for i, (kind, (e, s, t, ws, wt)) in enumerate(batch):
            line = (e.get('source_location') or '').lstrip('L')
            if kind == 'dispatch':
                text = (f"A call to the method `{name(s)}` declared at line {ws[2]} of `{ws[1]}` can be dispatched to the method `{name(t)}` declared at line {wt[2]} of `{wt[1]}`: "
                        f"the type that declares the second one implements or extends the type that declares the first, and the second method overrides the first.")
            else:
                text = (f"The method or constructor `{name(s)}` declared at line {ws[2]} of `{ws[1]}` contains, at line {line}, a call of `{name(t)}`, "
                        f"and the method or constructor that this call invokes is the one declared at line {wt[2]} of `{wt[1]}` (or, when that declaration is overridden, an override of it).")
            claims.append({'id': f'C{i+1}', 'text': text, 'cites': '', 'kind': kind, 'score': e.get('confidence_score'), 'edge': [e['source'], e['target']]})
        page_name = f'edges/batch-{page // 8 + 1}.md'
        os.makedirs(f'{out_data}/kbs/{repo}/edges', exist_ok=True)
        open(f'{out_data}/kbs/{repo}/{page_name}', 'w').write('Edges of the Graphify graph; the claims are in the audit folder.\n')
        json.dump({'kb': repo, 'page': page_name, 'model': None, 'costUsd': 0, 'claims': claims}, open(f"{out_audit}/{repo}__{page_name.replace('/', '_')[:-3]}.claims.json", 'w'), indent=2)
        total += len(claims)
    print(repo, {k: len(v) for k, v in by[repo].items()}, len(picked))
print('claims', total)
