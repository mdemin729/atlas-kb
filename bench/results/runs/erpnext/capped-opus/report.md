# Benchmark erpnext / capped-opus

144 runs over 36 tasks; 144 judged. Model: claude-opus-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB | Graph calls | Used graph |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| clones | 36 | 36 | 0.97 | 0.97 | 0.00 | 89% | 1.00 | 0.87 | $0.28 | $0.27 | 35 | 36 | 6.9 | 13.6 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| kb-told | 36 | 36 | 0.96 | 0.97 | 0.03 | 89% | 1.00 | 0.84 | $0.27 | $0.27 | 33 | 34 | 6.5 | 12.9 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| graph-told | 36 | 36 | 0.97 | 0.97 | 0.03 | 92% | 1.00 | 0.85 | $0.28 | $0.28 | 34 | 38 | 6.9 | 12.6 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| graph-installed | 36 | 35 | 0.95 | 0.95 | 0.00 | 92% | 0.97 | 0.82 | $0.29 | $0.29 | 35 | 37 | 7.4 | 13.4 | 0.0 | 0.0 | 0% | 0.7 | 44% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | Clones | Clones + KB, told | Clones + graph, told | Clones + Graphify installed | $ Clones | $ Clones + KB, told | $ Clones + graph, told | $ Clones + Graphify installed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| b01 | where-change | 1.00 | 1.00 | 0.90 | 1.00 | $0.34 | $0.30 | $0.28 | $0.36 |
| b04 | where-change | 1.00 | 0.90 | 0.80 | 1.00 | $0.38 | $0.38 | $0.34 | $0.42 |
| b05 | impact | 1.00 | 0.80 | 1.00 | 1.00 | $0.39 | $0.37 | $0.29 | $0.30 |
| b06 | impact | 1.00 | 1.00 | 0.90 | 1.00 | $0.43 | $0.41 | $0.45 | $0.48 |
| b08 | module-internal | 1.00 | 1.00 | 1.00 | 1.00 | $0.35 | $0.38 | $0.36 | $0.33 |
| b11 | where-change | 0.90 | 0.90 | 0.90 | 0.90 | $0.26 | $0.24 | $0.28 | $0.38 |
| c02 | where-change | 1.00 | 1.00 | 0.89 | 0.89 | $0.34 | $0.34 | $0.35 | $0.40 |
| c06 | impact | 1.00 | 1.00 | 1.00 | 1.00 | $0.29 | $0.28 | $0.31 | $0.32 |
| c07 | cross-flow | 1.00 | 0.80 | 1.00 | 1.00 | $0.32 | $0.30 | $0.32 | $0.33 |
| d01 | where-change | 1.00 | 1.00 | 1.00 | 1.00 | $0.26 | $0.25 | $0.29 | $0.26 |
| d02 | where-change | 0.82 | 0.82 | 0.82 | 0.82 | $0.25 | $0.27 | $0.27 | $0.29 |
| d05 | impact | 1.00 | 1.00 | 1.00 | 1.00 | $0.34 | $0.28 | $0.31 | $0.29 |
| d06 | impact | 0.80 | 1.00 | 0.80 | 1.00 | $0.20 | $0.22 | $0.22 | $0.20 |
| d08 | cross-flow | 1.00 | 1.00 | 1.00 | 1.00 | $0.27 | $0.33 | $0.24 | $0.28 |
| d10 | single-how | 1.00 | 1.00 | 1.00 | 1.00 | $0.18 | $0.17 | $0.16 | $0.20 |
| d12 | module-internal | 1.00 | 1.00 | 1.00 | 1.00 | $0.19 | $0.17 | $0.16 | $0.14 |
| e02 | where-change | 1.00 | 1.00 | 1.00 | 1.00 | $0.34 | $0.33 | $0.27 | $0.35 |
| e03 | where-change | 1.00 | 1.00 | 1.00 | 1.00 | $0.30 | $0.19 | $0.29 | $0.23 |
| e06 | impact | 1.00 | 1.00 | 1.00 | 1.00 | $0.24 | $0.23 | $0.22 | $0.31 |
| e07 | impact | 1.00 | 1.00 | 1.00 | 1.00 | $0.25 | $0.18 | $0.20 | $0.19 |
| e08 | cross-flow | 1.00 | 1.00 | 1.00 | 1.00 | $0.20 | $0.20 | $0.21 | $0.26 |
| e09 | cross-flow | 1.00 | 1.00 | 0.90 | 0.00 | $0.43 | $0.45 | $0.44 | $0.36 |
| e10 | single-how | 1.00 | 1.00 | 1.00 | 1.00 | $0.16 | $0.13 | $0.16 | $0.13 |
| e12 | module-internal | 1.00 | 1.00 | 1.00 | 1.00 | $0.17 | $0.18 | $0.19 | $0.17 |
| f02 | where-change | 1.00 | 1.00 | 1.00 | 1.00 | $0.34 | $0.27 | $0.34 | $0.36 |
| f05 | impact | 0.70 | 0.70 | 0.90 | 0.70 | $0.35 | $0.32 | $0.35 | $0.39 |
| f06 | impact | 1.00 | 1.00 | 1.00 | 1.00 | $0.22 | $0.20 | $0.24 | $0.22 |
| f07 | impact | 1.00 | 0.90 | 1.00 | 1.00 | $0.35 | $0.30 | $0.31 | $0.27 |
| f11 | single-how | 1.00 | 1.00 | 1.00 | 1.00 | $0.29 | $0.31 | $0.33 | $0.26 |
| f12 | module-internal | 1.00 | 1.00 | 1.00 | 1.00 | $0.16 | $0.22 | $0.25 | $0.25 |
| g01 | where-change | 1.00 | 1.00 | 1.00 | 1.00 | $0.40 | $0.38 | $0.40 | $0.33 |
| g02 | where-change | 1.00 | 1.00 | 1.00 | 0.89 | $0.26 | $0.24 | $0.32 | $0.31 |
| g03 | where-change | 0.89 | 1.00 | 1.00 | 0.89 | $0.27 | $0.27 | $0.28 | $0.34 |
| g06 | impact | 1.00 | 1.00 | 1.00 | 1.00 | $0.19 | $0.33 | $0.20 | $0.24 |
| g07 | impact | 0.78 | 0.89 | 1.00 | 1.00 | $0.23 | $0.24 | $0.23 | $0.23 |
| g11 | single-how | 1.00 | 1.00 | 1.00 | 1.00 | $0.19 | $0.18 | $0.21 | $0.20 |

## Clones + KB, told to start with the wikis, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.00 [-0.03, +0.02], p = 0.813, n = 36
- Cost ratio: x0.97 [x0.92, x1.02], p = 0.247, n = 36
- Model time ratio: x0.95 [x0.90, x1.00], p = 0.078, n = 36

**Cross-repository tasks**

- Score difference: -0.01 [-0.06, +0.04], p = 0.813, n = 16
- Cost ratio: x0.99 [x0.89, x1.09], p = 0.820, n = 16
- Model time ratio: x0.95 [x0.87, x1.04], p = 0.235, n = 16

**Single-repository tasks**

- Score difference: +0.00 [-0.02, +0.02], p = 1.000, n = 20
- Cost ratio: x0.95 [x0.89, x1.02], p = 0.146, n = 20
- Model time ratio: x0.95 [x0.87, x1.03], p = 0.209, n = 20

**Noise**

- Per-task difference between the arms: SD 0.07 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.05; 32 tasks: 0.03; 48 tasks: 0.03.

## Clones + graph, told to start with the graph, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.00 [-0.03, +0.02], p = 0.976, n = 36
- Cost ratio: x1.00 [x0.96, x1.04], p = 0.969, n = 36
- Model time ratio: x0.98 [x0.94, x1.03], p = 0.534, n = 36

**Cross-repository tasks**

- Score difference: +0.01 [-0.03, +0.06], p = 0.625, n = 16
- Cost ratio: x0.97 [x0.91, x1.02], p = 0.243, n = 16
- Model time ratio: x0.95 [x0.90, x1.01], p = 0.104, n = 16

**Single-repository tasks**

- Score difference: -0.01 [-0.04, +0.01], p = 0.500, n = 20
- Cost ratio: x1.03 [x0.96, x1.10], p = 0.427, n = 20
- Model time ratio: x1.01 [x0.93, x1.09], p = 0.769, n = 20

**Noise**

- Per-task difference between the arms: SD 0.07 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.05; 32 tasks: 0.04; 48 tasks: 0.03.

## Clones + graph against clones + KB, both told

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.00 [-0.02, +0.03], p = 0.930, n = 36
- Cost ratio: x1.03 [x0.98, x1.09], p = 0.265, n = 36
- Model time ratio: x1.04 [x0.99, x1.09], p = 0.141, n = 36

**Cross-repository tasks**

- Score difference: +0.03 [-0.03, +0.09], p = 0.414, n = 16
- Cost ratio: x0.98 [x0.89, x1.08], p = 0.640, n = 16
- Model time ratio: x1.00 [x0.91, x1.10], p = 0.971, n = 16

**Single-repository tasks**

- Score difference: -0.02 [-0.03, +0.00], p = 0.250, n = 20
- Cost ratio: x1.08 [x1.01, x1.16], p = 0.030, n = 20
- Model time ratio: x1.07 [x1.01, x1.12], p = 0.012, n = 20

**Noise**

- Per-task difference between the arms: SD 0.08 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## Graphify as installed, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.02 [-0.08, +0.04], p = 0.750, n = 36
- Cost ratio: x1.02 [x0.96, x1.08], p = 0.470, n = 36
- Model time ratio: x0.98 [x0.94, x1.03], p = 0.488, n = 36

**Cross-repository tasks**

- Score difference: -0.04 [-0.18, +0.11], p = 1.000, n = 16
- Cost ratio: x1.00 [x0.91, x1.10], p = 0.979, n = 16
- Model time ratio: x0.96 [x0.90, x1.02], p = 0.200, n = 16

**Single-repository tasks**

- Score difference: -0.01 [-0.03, +0.00], p = 0.500, n = 20
- Cost ratio: x1.04 [x0.95, x1.13], p = 0.367, n = 20
- Model time ratio: x1.00 [x0.93, x1.08], p = 0.926, n = 20

**Noise**

- Per-task difference between the arms: SD 0.18 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.13; 32 tasks: 0.09; 48 tasks: 0.07.

## Notes

- clones: the first model call read 4256 cached tokens on average, written by earlier runs.
- kb-told: the first model call read 5602 cached tokens on average, written by earlier runs.
- graph-told: the first model call read 6677 cached tokens on average, written by earlier runs.
- graph-installed: 1 runs hit the turn or budget limit and are scored on what they had written.
- graph-installed: 1 answers had no readable JSON block.
- graph-installed: the first model call read 5012 cached tokens on average, written by earlier runs.
