# Benchmark erpnext / capped-sonnet

288 runs over 36 tasks; 288 judged. Model: claude-sonnet-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB | Graph calls | Used graph |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| clones | 72 | 72 | 0.95 | 0.96 | 0.04 | 93% | 1.00 | 0.79 | $0.11 | $0.11 | 23 | 24 | 5.7 | 11.3 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| kb-told | 72 | 72 | 0.94 | 0.95 | 0.10 | 83% | 1.00 | 0.79 | $0.11 | $0.11 | 23 | 23 | 5.8 | 10.9 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| graph-told | 72 | 72 | 0.95 | 0.95 | 0.07 | 89% | 1.00 | 0.78 | $0.10 | $0.10 | 22 | 26 | 5.2 | 10.0 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| graph-installed | 72 | 72 | 0.92 | 0.93 | 0.08 | 82% | 1.00 | 0.78 | $0.11 | $0.10 | 22 | 23 | 5.4 | 10.5 | 0.0 | 0.0 | 0% | 0.2 | 18% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | Clones | Clones + KB, told | Clones + graph, told | Clones + Graphify installed | $ Clones | $ Clones + KB, told | $ Clones + graph, told | $ Clones + Graphify installed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| b01 | where-change | 1.00 | 0.95 | 0.90 | 0.95 | $0.15 | $0.17 | $0.16 | $0.16 |
| b04 | where-change | 0.90 | 0.75 | 0.85 | 0.90 | $0.16 | $0.16 | $0.14 | $0.13 |
| b05 | impact | 1.00 | 1.00 | 1.00 | 0.95 | $0.08 | $0.14 | $0.08 | $0.07 |
| b06 | impact | 0.90 | 0.90 | 0.80 | 0.90 | $0.16 | $0.13 | $0.12 | $0.15 |
| b08 | module-internal | 1.00 | 0.95 | 1.00 | 1.00 | $0.12 | $0.11 | $0.11 | $0.18 |
| b11 | where-change | 0.95 | 0.95 | 0.95 | 0.90 | $0.08 | $0.07 | $0.09 | $0.08 |
| c02 | where-change | 0.89 | 0.78 | 0.94 | 0.78 | $0.12 | $0.09 | $0.08 | $0.10 |
| c06 | impact | 0.85 | 0.90 | 0.95 | 0.85 | $0.10 | $0.14 | $0.13 | $0.12 |
| c07 | cross-flow | 1.00 | 0.95 | 1.00 | 1.00 | $0.14 | $0.13 | $0.14 | $0.13 |
| d01 | where-change | 1.00 | 0.90 | 1.00 | 1.00 | $0.14 | $0.13 | $0.14 | $0.13 |
| d02 | where-change | 0.91 | 0.82 | 0.91 | 0.64 | $0.09 | $0.09 | $0.08 | $0.10 |
| d05 | impact | 1.00 | 1.00 | 1.00 | 1.00 | $0.12 | $0.10 | $0.09 | $0.10 |
| d06 | impact | 1.00 | 0.90 | 1.00 | 0.90 | $0.09 | $0.08 | $0.09 | $0.09 |
| d08 | cross-flow | 0.90 | 1.00 | 0.95 | 0.95 | $0.11 | $0.14 | $0.12 | $0.12 |
| d10 | single-how | 1.00 | 1.00 | 1.00 | 1.00 | $0.06 | $0.09 | $0.06 | $0.08 |
| d12 | module-internal | 1.00 | 1.00 | 1.00 | 1.00 | $0.06 | $0.06 | $0.06 | $0.05 |
| e02 | where-change | 0.80 | 0.90 | 0.75 | 0.70 | $0.13 | $0.12 | $0.09 | $0.09 |
| e03 | where-change | 1.00 | 1.00 | 0.85 | 1.00 | $0.11 | $0.10 | $0.11 | $0.10 |
| e06 | impact | 1.00 | 0.77 | 0.91 | 0.81 | $0.09 | $0.07 | $0.07 | $0.10 |
| e07 | impact | 1.00 | 1.00 | 0.90 | 0.90 | $0.09 | $0.10 | $0.10 | $0.11 |
| e08 | cross-flow | 1.00 | 1.00 | 1.00 | 1.00 | $0.07 | $0.07 | $0.08 | $0.07 |
| e09 | cross-flow | 0.95 | 1.00 | 1.00 | 1.00 | $0.19 | $0.15 | $0.15 | $0.16 |
| e10 | single-how | 1.00 | 1.00 | 1.00 | 0.90 | $0.06 | $0.07 | $0.06 | $0.05 |
| e12 | module-internal | 1.00 | 1.00 | 1.00 | 0.91 | $0.09 | $0.10 | $0.08 | $0.09 |
| f02 | where-change | 0.80 | 0.90 | 0.90 | 0.90 | $0.10 | $0.10 | $0.10 | $0.10 |
| f05 | impact | 0.90 | 0.85 | 0.90 | 0.95 | $0.14 | $0.12 | $0.11 | $0.13 |
| f06 | impact | 1.00 | 1.00 | 1.00 | 1.00 | $0.10 | $0.10 | $0.10 | $0.11 |
| f07 | impact | 0.95 | 1.00 | 0.90 | 0.90 | $0.14 | $0.11 | $0.10 | $0.13 |
| f11 | single-how | 1.00 | 1.00 | 1.00 | 1.00 | $0.12 | $0.11 | $0.12 | $0.13 |
| f12 | module-internal | 1.00 | 1.00 | 1.00 | 1.00 | $0.10 | $0.09 | $0.10 | $0.09 |
| g01 | where-change | 0.90 | 0.90 | 1.00 | 0.95 | $0.16 | $0.17 | $0.12 | $0.15 |
| g02 | where-change | 1.00 | 0.89 | 1.00 | 0.94 | $0.13 | $0.12 | $0.13 | $0.13 |
| g03 | where-change | 1.00 | 0.89 | 0.94 | 0.94 | $0.13 | $0.12 | $0.13 | $0.12 |
| g06 | impact | 0.89 | 0.89 | 0.89 | 0.94 | $0.08 | $0.08 | $0.08 | $0.08 |
| g07 | impact | 0.89 | 1.00 | 0.94 | 0.89 | $0.13 | $0.13 | $0.13 | $0.11 |
| g11 | single-how | 0.95 | 0.95 | 0.90 | 0.90 | $0.08 | $0.09 | $0.09 | $0.09 |

## Clones + KB, told to start with the wikis, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.02 [-0.04, +0.01], p = 0.163, n = 36
- Cost ratio: x0.99 [x0.94, x1.05], p = 0.833, n = 36
- Model time ratio: x0.99 [x0.95, x1.03], p = 0.716, n = 36

**Cross-repository tasks**

- Score difference: -0.00 [-0.05, +0.04], p = 0.902, n = 16
- Cost ratio: x0.98 [x0.87, x1.10], p = 0.704, n = 16
- Model time ratio: x0.99 [x0.90, x1.08], p = 0.801, n = 16

**Single-repository tasks**

- Score difference: -0.03 [-0.06, +0.00], p = 0.074, n = 20
- Cost ratio: x1.01 [x0.94, x1.08], p = 0.845, n = 20
- Model time ratio: x1.00 [x0.96, x1.03], p = 0.748, n = 20

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (72 cells with more than one trial).
- Per-task difference between the arms: SD 0.07 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.05; 32 tasks: 0.04; 48 tasks: 0.03.

## Clones + graph, told to start with the graph, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.01 [-0.03, +0.01], p = 0.461, n = 36
- Cost ratio: x0.94 [x0.90, x0.99], p = 0.026, n = 36
- Model time ratio: x0.96 [x0.92, x0.99], p = 0.026, n = 36

**Cross-repository tasks**

- Score difference: -0.01 [-0.04, +0.02], p = 0.828, n = 16
- Cost ratio: x0.94 [x0.85, x1.03], p = 0.154, n = 16
- Model time ratio: x0.96 [x0.89, x1.03], p = 0.205, n = 16

**Single-repository tasks**

- Score difference: -0.01 [-0.04, +0.02], p = 0.531, n = 20
- Cost ratio: x0.95 [x0.89, x1.01], p = 0.092, n = 20
- Model time ratio: x0.96 [x0.92, x1.00], p = 0.051, n = 20

**Noise**

- Score of the same task and arm, between trials: SD 0.07 (72 cells with more than one trial).
- Per-task difference between the arms: SD 0.06 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.04; 32 tasks: 0.03; 48 tasks: 0.02.

## Clones + graph against clones + KB, both told

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.01 [-0.02, +0.03], p = 0.447, n = 36
- Cost ratio: x0.95 [x0.90, x1.00], p = 0.059, n = 36
- Model time ratio: x0.97 [x0.93, x1.00], p = 0.089, n = 36

**Cross-repository tasks**

- Score difference: -0.00 [-0.04, +0.04], p = 0.939, n = 16
- Cost ratio: x0.96 [x0.88, x1.04], p = 0.336, n = 16
- Model time ratio: x0.97 [x0.90, x1.05], p = 0.384, n = 16

**Single-repository tasks**

- Score difference: +0.02 [-0.02, +0.06], p = 0.323, n = 20
- Cost ratio: x0.94 [x0.87, x1.02], p = 0.127, n = 20
- Model time ratio: x0.96 [x0.92, x1.01], p = 0.109, n = 20

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (72 cells with more than one trial).
- Per-task difference between the arms: SD 0.08 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## Graphify as installed, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.03 [-0.05, -0.01], p = 0.017, n = 36
- Cost ratio: x0.98 [x0.93, x1.02], p = 0.325, n = 36
- Model time ratio: x0.94 [x0.91, x0.98], p = 0.004, n = 36

**Cross-repository tasks**

- Score difference: -0.02 [-0.05, +0.02], p = 0.402, n = 16
- Cost ratio: x0.97 [x0.91, x1.03], p = 0.264, n = 16
- Model time ratio: x0.93 [x0.89, x0.97], p = 0.004, n = 16

**Single-repository tasks**

- Score difference: -0.04 [-0.07, -0.00], p = 0.024, n = 20
- Cost ratio: x0.98 [x0.91, x1.06], p = 0.653, n = 20
- Model time ratio: x0.95 [x0.90, x1.02], p = 0.136, n = 20

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (72 cells with more than one trial).
- Per-task difference between the arms: SD 0.07 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.05; 32 tasks: 0.04; 48 tasks: 0.03.

## Notes

- clones: the first model call read 4697 cached tokens on average, written by earlier runs.
- kb-told: the first model call read 6313 cached tokens on average, written by earlier runs.
- graph-told: the first model call read 7177 cached tokens on average, written by earlier runs.
- graph-installed: the first model call read 5594 cached tokens on average, written by earlier runs.
