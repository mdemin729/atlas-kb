# Benchmark erpnext / main-sonnet

288 runs over 36 tasks; 288 judged. Model: claude-sonnet-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB | Graph calls | Used graph |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| clones | 72 | 72 | 0.94 | 0.95 | 0.03 | 88% | 1.00 | 0.81 | $0.11 | $0.11 | 24 | 24 | 5.9 | 11.6 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| kb-told | 72 | 72 | 0.94 | 0.95 | 0.04 | 88% | 1.00 | 0.76 | $0.11 | $0.11 | 22 | 23 | 5.6 | 11.1 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| graph-told | 72 | 72 | 0.95 | 0.96 | 0.06 | 88% | 1.00 | 0.81 | $0.11 | $0.11 | 24 | 27 | 5.9 | 11.1 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| graph-installed | 72 | 72 | 0.94 | 0.94 | 0.03 | 86% | 1.00 | 0.78 | $0.11 | $0.11 | 23 | 25 | 5.5 | 10.5 | 0.0 | 0.0 | 0% | 0.4 | 44% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | Clones | Clones + KB, told | Clones + graph, told | Clones + Graphify installed | $ Clones | $ Clones + KB, told | $ Clones + graph, told | $ Clones + Graphify installed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| b01 | where-change | 1.00 | 0.90 | 1.00 | 0.90 | $0.14 | $0.12 | $0.17 | $0.12 |
| b04 | where-change | 0.90 | 0.80 | 1.00 | 0.85 | $0.17 | $0.17 | $0.16 | $0.16 |
| b05 | impact | 1.00 | 1.00 | 1.00 | 1.00 | $0.10 | $0.10 | $0.10 | $0.09 |
| b06 | impact | 0.85 | 0.85 | 0.70 | 0.95 | $0.17 | $0.16 | $0.14 | $0.18 |
| b08 | module-internal | 1.00 | 1.00 | 0.95 | 1.00 | $0.15 | $0.12 | $0.11 | $0.11 |
| b11 | where-change | 0.80 | 0.90 | 0.75 | 0.95 | $0.12 | $0.09 | $0.09 | $0.11 |
| c02 | where-change | 0.89 | 0.89 | 0.94 | 0.83 | $0.10 | $0.12 | $0.10 | $0.09 |
| c06 | impact | 0.95 | 0.95 | 0.90 | 0.95 | $0.12 | $0.13 | $0.12 | $0.12 |
| c07 | cross-flow | 1.00 | 1.00 | 1.00 | 1.00 | $0.12 | $0.14 | $0.14 | $0.13 |
| d01 | where-change | 1.00 | 1.00 | 1.00 | 1.00 | $0.14 | $0.15 | $0.16 | $0.13 |
| d02 | where-change | 0.73 | 0.82 | 0.82 | 0.82 | $0.08 | $0.09 | $0.08 | $0.09 |
| d05 | impact | 1.00 | 1.00 | 1.00 | 1.00 | $0.12 | $0.12 | $0.10 | $0.11 |
| d06 | impact | 0.90 | 1.00 | 1.00 | 0.90 | $0.09 | $0.09 | $0.10 | $0.10 |
| d08 | cross-flow | 0.95 | 1.00 | 1.00 | 1.00 | $0.14 | $0.15 | $0.14 | $0.14 |
| d10 | single-how | 0.90 | 1.00 | 1.00 | 1.00 | $0.07 | $0.07 | $0.07 | $0.08 |
| d12 | module-internal | 1.00 | 1.00 | 1.00 | 1.00 | $0.05 | $0.06 | $0.06 | $0.08 |
| e02 | where-change | 0.90 | 0.75 | 0.90 | 0.75 | $0.12 | $0.12 | $0.13 | $0.12 |
| e03 | where-change | 0.90 | 0.95 | 0.90 | 0.90 | $0.11 | $0.11 | $0.11 | $0.12 |
| e06 | impact | 0.86 | 0.91 | 1.00 | 1.00 | $0.08 | $0.07 | $0.08 | $0.08 |
| e07 | impact | 1.00 | 1.00 | 0.80 | 1.00 | $0.10 | $0.09 | $0.09 | $0.09 |
| e08 | cross-flow | 1.00 | 1.00 | 1.00 | 1.00 | $0.09 | $0.08 | $0.08 | $0.10 |
| e09 | cross-flow | 0.90 | 1.00 | 1.00 | 0.95 | $0.22 | $0.17 | $0.13 | $0.17 |
| e10 | single-how | 1.00 | 0.85 | 1.00 | 1.00 | $0.06 | $0.06 | $0.07 | $0.05 |
| e12 | module-internal | 1.00 | 1.00 | 1.00 | 0.82 | $0.09 | $0.10 | $0.09 | $0.09 |
| f02 | where-change | 1.00 | 1.00 | 1.00 | 1.00 | $0.10 | $0.11 | $0.10 | $0.11 |
| f05 | impact | 0.95 | 0.85 | 0.95 | 0.85 | $0.12 | $0.14 | $0.13 | $0.13 |
| f06 | impact | 1.00 | 1.00 | 1.00 | 1.00 | $0.12 | $0.10 | $0.11 | $0.10 |
| f07 | impact | 0.95 | 1.00 | 0.95 | 0.95 | $0.15 | $0.12 | $0.14 | $0.11 |
| f11 | single-how | 1.00 | 1.00 | 1.00 | 1.00 | $0.13 | $0.12 | $0.13 | $0.14 |
| f12 | module-internal | 1.00 | 1.00 | 1.00 | 1.00 | $0.10 | $0.11 | $0.12 | $0.11 |
| g01 | where-change | 1.00 | 1.00 | 0.90 | 0.95 | $0.13 | $0.15 | $0.15 | $0.16 |
| g02 | where-change | 1.00 | 1.00 | 1.00 | 0.94 | $0.13 | $0.13 | $0.13 | $0.13 |
| g03 | where-change | 0.89 | 0.78 | 0.94 | 0.89 | $0.11 | $0.10 | $0.14 | $0.12 |
| g06 | impact | 1.00 | 0.89 | 0.83 | 0.89 | $0.09 | $0.07 | $0.09 | $0.07 |
| g07 | impact | 0.89 | 0.89 | 0.94 | 0.94 | $0.12 | $0.13 | $0.12 | $0.13 |
| g11 | single-how | 0.85 | 0.95 | 1.00 | 0.85 | $0.09 | $0.08 | $0.09 | $0.09 |

## Clones + KB, told to start with the wikis, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.00 [-0.02, +0.02], p = 0.917, n = 36
- Cost ratio: x0.99 [x0.95, x1.03], p = 0.548, n = 36
- Model time ratio: x0.93 [x0.89, x0.97], p = 0.003, n = 36

**Cross-repository tasks**

- Score difference: +0.01 [-0.02, +0.04], p = 0.656, n = 16
- Cost ratio: x0.96 [x0.89, x1.02], p = 0.174, n = 16
- Model time ratio: x0.92 [x0.87, x0.98], p = 0.014, n = 16

**Single-repository tasks**

- Score difference: -0.01 [-0.05, +0.03], p = 0.623, n = 20
- Cost ratio: x1.01 [x0.95, x1.08], p = 0.674, n = 20
- Model time ratio: x0.94 [x0.88, x1.01], p = 0.084, n = 20

**Noise**

- Score of the same task and arm, between trials: SD 0.07 (72 cells with more than one trial).
- Per-task difference between the arms: SD 0.07 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.05; 32 tasks: 0.03; 48 tasks: 0.03.

## Clones + graph, told to start with the graph, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.01 [-0.02, +0.03], p = 0.631, n = 36
- Cost ratio: x0.98 [x0.94, x1.03], p = 0.548, n = 36
- Model time ratio: x0.98 [x0.94, x1.02], p = 0.410, n = 36

**Cross-repository tasks**

- Score difference: -0.01 [-0.06, +0.04], p = 0.754, n = 16
- Cost ratio: x0.94 [x0.86, x1.01], p = 0.069, n = 16
- Model time ratio: x0.93 [x0.87, x1.00], p = 0.048, n = 16

**Single-repository tasks**

- Score difference: +0.02 [-0.01, +0.05], p = 0.180, n = 20
- Cost ratio: x1.03 [x0.96, x1.10], p = 0.453, n = 20
- Model time ratio: x1.02 [x0.97, x1.08], p = 0.395, n = 20

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (72 cells with more than one trial).
- Per-task difference between the arms: SD 0.08 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## Clones + graph against clones + KB, both told

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.01 [-0.02, +0.04], p = 0.599, n = 36
- Cost ratio: x1.00 [x0.95, x1.04], p = 0.893, n = 36
- Model time ratio: x1.05 [x1.01, x1.10], p = 0.024, n = 36

**Cross-repository tasks**

- Score difference: -0.02 [-0.06, +0.02], p = 0.406, n = 16
- Cost ratio: x0.98 [x0.91, x1.05], p = 0.503, n = 16
- Model time ratio: x1.01 [x0.94, x1.09], p = 0.786, n = 16

**Single-repository tasks**

- Score difference: +0.03 [-0.02, +0.07], p = 0.192, n = 20
- Cost ratio: x1.01 [x0.95, x1.08], p = 0.699, n = 20
- Model time ratio: x1.09 [x1.03, x1.14], p = 0.001, n = 20

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (72 cells with more than one trial).
- Per-task difference between the arms: SD 0.09 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## Graphify as installed, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.00 [-0.03, +0.02], p = 0.772, n = 36
- Cost ratio: x0.99 [x0.94, x1.04], p = 0.705, n = 36
- Model time ratio: x0.95 [x0.91, x0.99], p = 0.021, n = 36

**Cross-repository tasks**

- Score difference: +0.01 [-0.02, +0.04], p = 0.531, n = 16
- Cost ratio: x0.95 [x0.88, x1.03], p = 0.196, n = 16
- Model time ratio: x0.93 [x0.88, x0.98], p = 0.014, n = 16

**Single-repository tasks**

- Score difference: -0.02 [-0.05, +0.02], p = 0.385, n = 20
- Cost ratio: x1.02 [x0.95, x1.10], p = 0.543, n = 20
- Model time ratio: x0.97 [x0.91, x1.03], p = 0.302, n = 20

**Noise**

- Score of the same task and arm, between trials: SD 0.06 (72 cells with more than one trial).
- Per-task difference between the arms: SD 0.07 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.05; 32 tasks: 0.04; 48 tasks: 0.03.

## Notes

- clones: the first model call read 4606 cached tokens on average, written by earlier runs.
- kb-told: the first model call read 6183 cached tokens on average, written by earlier runs.
- graph-told: the first model call read 7231 cached tokens on average, written by earlier runs.
- graph-installed: the first model call read 5557 cached tokens on average, written by earlier runs.
