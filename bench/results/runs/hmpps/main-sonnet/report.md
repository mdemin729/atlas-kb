# Benchmark hmpps / main-sonnet

468 runs over 36 tasks; 468 judged. Model: claude-sonnet-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| closed | 36 | 36 | 0.09 | 0.13 | 0.78 | 3% | 0.91 | 0.00 | $0.02 | $0.02 | 12 | 12 | 1.0 | 0.0 | 0.0 | 0.0 | 0% |
| clones | 72 | 72 | 0.85 | 0.86 | 0.15 | 82% | 0.96 | 0.79 | $0.16 | $0.15 | 30 | 31 | 6.6 | 15.2 | 0.0 | 0.0 | 0% |
| kb | 72 | 72 | 0.84 | 0.85 | 0.11 | 89% | 0.97 | 0.76 | $0.15 | $0.15 | 27 | 28 | 6.3 | 13.7 | 0.0 | 0.0 | 0% |
| kb-told | 36 | 36 | 0.83 | 0.84 | 0.11 | 89% | 0.96 | 0.78 | $0.15 | $0.16 | 28 | 28 | 6.7 | 14.3 | 0.0 | 0.0 | 0% |
| fetch | 72 | 72 | 0.84 | 0.85 | 0.15 | 83% | 0.94 | 0.78 | $0.16 | $0.15 | 31 | 32 | 7.6 | 14.1 | 2.5 | 0.0 | 0% |
| fetch-kb | 72 | 72 | 0.87 | 0.87 | 0.08 | 93% | 0.96 | 0.77 | $0.15 | $0.15 | 30 | 30 | 7.2 | 13.2 | 2.4 | 0.0 | 1% |
| fetch-kb-told | 36 | 36 | 0.86 | 0.86 | 0.06 | 89% | 0.98 | 0.78 | $0.15 | $0.15 | 29 | 30 | 7.2 | 13.0 | 2.5 | 0.6 | 47% |
| kb-only | 36 | 36 | 0.66 | 0.70 | 0.39 | 50% | 0.95 | 0.64 | $0.10 | $0.09 | 20 | 20 | 5.6 | 0.0 | 0.0 | 8.6 | 100% |
| kb-code | 36 | 36 | 0.83 | 0.85 | 0.14 | 89% | 0.96 | 0.77 | $0.16 | $0.16 | 27 | 27 | 7.0 | 0.0 | 0.0 | 2.1 | 100% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | Closed-book | Clones | Clones + KB | Clones + KB, told | Fetch | Fetch + KB | Fetch + KB, told | KB only | KB + code over MCP | $ Clones | $ Clones + KB | $ Clones + KB, told | $ Fetch | $ Fetch + KB | $ Fetch + KB, told | $ KB only | $ KB + code over MCP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| m01 | cross-flow | 0.00 | 0.91 | 0.95 | 0.91 | 0.95 | 0.91 | 0.91 | 0.55 | 0.82 | $0.14 | $0.13 | $0.18 | $0.16 | $0.15 | $0.15 | $0.09 | $0.17 |
| m02 | cross-flow | 0.18 | 0.82 | 0.77 | 0.73 | 0.77 | 0.86 | 0.82 | 0.73 | 0.82 | $0.30 | $0.18 | $0.21 | $0.21 | $0.23 | $0.20 | $0.08 | $0.19 |
| m03 | cross-flow | 0.00 | 0.86 | 0.86 | 0.82 | 0.82 | 0.82 | 0.91 | 0.45 | 0.91 | $0.17 | $0.14 | $0.13 | $0.11 | $0.11 | $0.12 | $0.08 | $0.12 |
| m04 | cross-flow | 0.00 | 0.90 | 0.80 | 0.80 | 0.75 | 0.80 | 0.90 | 0.30 | 0.90 | $0.15 | $0.12 | $0.10 | $0.14 | $0.14 | $0.13 | $0.10 | $0.17 |
| m05 | cross-flow | 0.00 | 0.95 | 0.95 | 0.91 | 0.91 | 0.95 | 1.00 | 0.45 | 0.82 | $0.19 | $0.16 | $0.20 | $0.20 | $0.18 | $0.15 | $0.13 | $0.21 |
| m06 | cross-flow | 0.00 | 0.82 | 0.73 | 0.91 | 0.91 | 0.82 | 0.82 | 0.55 | 0.82 | $0.22 | $0.19 | $0.25 | $0.24 | $0.18 | $0.15 | $0.13 | $0.26 |
| m07 | impact | 0.10 | 0.95 | 0.90 | 0.80 | 0.85 | 0.75 | 0.80 | 0.40 | 0.90 | $0.10 | $0.13 | $0.13 | $0.11 | $0.10 | $0.11 | $0.10 | $0.14 |
| m09 | impact | 0.20 | 0.70 | 0.65 | 0.40 | 0.60 | 0.80 | 0.40 | 0.50 | 0.70 | $0.25 | $0.20 | $0.16 | $0.14 | $0.19 | $0.17 | $0.07 | $0.16 |
| m11 | cross-flow | 0.00 | 0.78 | 0.72 | 0.78 | 0.67 | 0.78 | 0.78 | 0.44 | 0.78 | $0.17 | $0.18 | $0.17 | $0.16 | $0.17 | $0.18 | $0.09 | $0.15 |
| m12 | cross-flow | 0.00 | 0.85 | 0.95 | 0.90 | 0.85 | 1.00 | 0.80 | 0.70 | 1.00 | $0.15 | $0.15 | $0.18 | $0.14 | $0.14 | $0.15 | $0.08 | $0.15 |
| m14 | cross-flow | 0.00 | 0.73 | 0.91 | 0.91 | 0.91 | 0.91 | 0.91 | 0.73 | 0.91 | $0.26 | $0.20 | $0.20 | $0.27 | $0.22 | $0.22 | $0.10 | $0.24 |
| m15 | cross-flow | 0.00 | 0.95 | 0.95 | 0.90 | 0.95 | 1.00 | 1.00 | 0.60 | 1.00 | $0.24 | $0.21 | $0.22 | $0.24 | $0.21 | $0.23 | $0.08 | $0.23 |
| m16 | impact | 0.00 | 0.95 | 0.95 | 0.90 | 0.90 | 0.85 | 0.90 | 1.00 | 0.80 | $0.18 | $0.14 | $0.17 | $0.17 | $0.18 | $0.16 | $0.09 | $0.17 |
| m17 | impact | 0.00 | 0.73 | 0.73 | 0.64 | 0.73 | 0.86 | 0.64 | 0.45 | 0.64 | $0.21 | $0.16 | $0.18 | $0.23 | $0.23 | $0.18 | $0.12 | $0.22 |
| m18 | impact | 0.00 | 0.75 | 0.80 | 0.90 | 0.60 | 0.90 | 0.70 | 0.80 | 0.80 | $0.16 | $0.19 | $0.17 | $0.17 | $0.17 | $0.13 | $0.08 | $0.16 |
| m19 | impact | 0.40 | 0.85 | 0.80 | 0.90 | 0.80 | 0.80 | 0.80 | 0.80 | 0.80 | $0.11 | $0.08 | $0.09 | $0.11 | $0.10 | $0.15 | $0.11 | $0.11 |
| m20 | impact | 0.00 | 0.80 | 0.80 | 0.70 | 0.80 | 0.80 | 0.80 | 0.20 | 0.80 | $0.21 | $0.21 | $0.24 | $0.22 | $0.21 | $0.25 | $0.19 | $0.22 |
| m21 | cross-flow | 0.20 | 1.00 | 0.95 | 0.90 | 1.00 | 1.00 | 1.00 | 0.90 | 1.00 | $0.16 | $0.15 | $0.17 | $0.14 | $0.17 | $0.18 | $0.14 | $0.19 |
| m22 | cross-flow | 0.20 | 0.75 | 0.90 | 1.00 | 0.75 | 0.85 | 0.80 | 0.60 | 0.90 | $0.19 | $0.19 | $0.15 | $0.15 | $0.19 | $0.16 | $0.11 | $0.23 |
| m23 | cross-flow | 0.00 | 0.11 | 0.00 | 0.00 | 0.00 | 0.11 | 1.00 | 0.00 | 0.00 | $0.05 | $0.07 | $0.06 | $0.05 | $0.05 | $0.12 | $0.04 | $0.05 |
| m24 | cross-flow | 0.73 | 0.91 | 0.91 | 0.91 | 0.91 | 0.82 | 0.91 | 0.82 | 0.73 | $0.09 | $0.14 | $0.11 | $0.13 | $0.13 | $0.11 | $0.06 | $0.11 |
| m25 | impact | 0.40 | 0.75 | 0.70 | 0.50 | 0.90 | 0.80 | 0.80 | 0.30 | 0.80 | $0.14 | $0.12 | $0.13 | $0.12 | $0.14 | $0.13 | $0.13 | $0.12 |
| m26 | cross-flow | 0.30 | 0.85 | 0.90 | 0.90 | 0.80 | 0.95 | 0.90 | 0.70 | 0.90 | $0.25 | $0.22 | $0.20 | $0.24 | $0.22 | $0.24 | $0.20 | $0.23 |
| m27 | impact | 0.30 | 0.75 | 0.75 | 0.70 | 0.75 | 0.90 | 0.60 | 0.50 | 0.70 | $0.15 | $0.17 | $0.14 | $0.13 | $0.18 | $0.16 | $0.14 | $0.19 |
| m28 | cross-flow | 0.00 | 0.95 | 0.86 | 0.82 | 0.95 | 0.86 | 1.00 | 0.73 | 0.82 | $0.21 | $0.18 | $0.15 | $0.16 | $0.15 | $0.15 | $0.08 | $0.18 |
| m29 | impact | 0.20 | 0.70 | 0.85 | 0.90 | 0.70 | 0.85 | 0.90 | 0.90 | 0.70 | $0.18 | $0.21 | $0.17 | $0.26 | $0.17 | $0.26 | $0.14 | $0.15 |
| m30 | cross-flow | 0.00 | 0.86 | 0.86 | 1.00 | 0.95 | 0.86 | 0.82 | 0.73 | 1.00 | $0.25 | $0.18 | $0.21 | $0.35 | $0.23 | $0.23 | $0.14 | $0.24 |
| m31 | impact | 0.00 | 0.90 | 0.95 | 0.90 | 0.90 | 0.95 | 0.90 | 0.90 | 0.90 | $0.23 | $0.20 | $0.17 | $0.21 | $0.16 | $0.22 | $0.16 | $0.23 |
| m32 | impact | 0.10 | 0.80 | 0.75 | 0.70 | 0.80 | 0.75 | 0.70 | 0.80 | 0.70 | $0.15 | $0.13 | $0.14 | $0.15 | $0.12 | $0.12 | $0.08 | $0.11 |
| m33 | lookup | 0.00 | 0.89 | 0.89 | 0.89 | 0.94 | 0.89 | 0.89 | 0.89 | 0.89 | $0.07 | $0.07 | $0.08 | $0.08 | $0.07 | $0.08 | $0.06 | $0.09 |
| m34 | lookup | 0.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.89 | 0.89 | 1.00 | $0.11 | $0.10 | $0.10 | $0.11 | $0.10 | $0.07 | $0.05 | $0.09 |
| m35 | single-how | 0.00 | 0.95 | 0.95 | 0.90 | 0.95 | 0.95 | 0.90 | 0.80 | 0.90 | $0.13 | $0.11 | $0.12 | $0.13 | $0.12 | $0.15 | $0.08 | $0.10 |
| m36 | lookup | 0.00 | 1.00 | 0.89 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.89 | $0.08 | $0.06 | $0.06 | $0.09 | $0.07 | $0.10 | $0.03 | $0.07 |
| m37 | lookup | 0.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.89 | 1.00 | $0.08 | $0.08 | $0.11 | $0.08 | $0.08 | $0.09 | $0.05 | $0.15 |
| m38 | single-how | 0.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.91 | 1.00 | $0.05 | $0.05 | $0.06 | $0.05 | $0.06 | $0.06 | $0.06 | $0.06 |
| m39 | single-how | 0.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | $0.08 | $0.06 | $0.08 | $0.07 | $0.06 | $0.07 | $0.05 | $0.10 |

## Clones + KB against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.00 [-0.03, +0.02], p = 0.757, n = 36
- Cost ratio: x0.92 [x0.86, x0.98], p = 0.011, n = 36
- Model time ratio: x0.92 [x0.88, x0.96], p = 0.000, n = 36

**Cross-repository tasks**

- Score difference: -0.00 [-0.03, +0.03], p = 0.958, n = 29
- Cost ratio: x0.93 [x0.86, x1.00], p = 0.058, n = 29
- Model time ratio: x0.91 [x0.87, x0.96], p = 0.001, n = 29

**Single-repository tasks**

- Score difference: -0.02 [-0.05, +0.02], p = 1.000, n = 7
- Cost ratio: x0.87 [x0.77, x0.99], p = 0.031, n = 7
- Model time ratio: x0.94 [x0.87, x1.02], p = 0.125, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (72 cells with more than one trial).
- Per-task difference between the arms: SD 0.07 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.05; 32 tasks: 0.03; 48 tasks: 0.03.

## Nothing checked out: with the knowledge bases against without

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.03 [-0.00, +0.06], p = 0.068, n = 36
- Cost ratio: x0.96 [x0.91, x1.01], p = 0.136, n = 36
- Model time ratio: x0.96 [x0.92, x1.00], p = 0.062, n = 36
- Repositories fetched, difference: -0.1 [-0.2, +0.0], p = 0.248, n = 36

**Cross-repository tasks**

- Score difference: +0.04 [-0.00, +0.08], p = 0.054, n = 29
- Cost ratio: x0.96 [x0.90, x1.03], p = 0.287, n = 29
- Model time ratio: x0.97 [x0.93, x1.02], p = 0.183, n = 29
- Repositories fetched, difference: -0.1 [-0.3, +0.0], p = 0.251, n = 29

**Single-repository tasks**

- Score difference: -0.01 [-0.03, +0.01], p = 1.000, n = 7
- Cost ratio: x0.93 [x0.86, x1.02], p = 0.109, n = 7
- Model time ratio: x0.92 [x0.81, x1.05], p = 0.188, n = 7
- Repositories fetched, difference: +0.0 [+0.0, +0.0], p = 1.000, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (72 cells with more than one trial).
- Per-task difference between the arms: SD 0.10 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.07; 32 tasks: 0.05; 48 tasks: 0.04.

## Nothing checked out but the knowledge bases, against every checkout in place

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.02 [-0.01, +0.05], p = 0.189, n = 36
- Cost ratio: x0.93 [x0.89, x0.98], p = 0.012, n = 36
- Model time ratio: x0.99 [x0.94, x1.03], p = 0.516, n = 36

**Cross-repository tasks**

- Score difference: +0.02 [-0.01, +0.06], p = 0.188, n = 29
- Cost ratio: x0.93 [x0.88, x0.99], p = 0.033, n = 29
- Model time ratio: x0.99 [x0.94, x1.04], p = 0.607, n = 29

**Single-repository tasks**

- Score difference: +0.00 [+0.00, +0.00], p = 1.000, n = 7
- Cost ratio: x0.93 [x0.82, x1.06], p = 0.281, n = 7
- Model time ratio: x0.98 [x0.88, x1.09], p = 0.656, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.09 (72 cells with more than one trial).
- Per-task difference between the arms: SD 0.08 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## Clones + KB, told to start with the wikis, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.02 [-0.06, +0.02], p = 0.342, n = 36
- Cost ratio: x0.95 [x0.88, x1.01], p = 0.110, n = 36
- Model time ratio: x0.92 [x0.88, x0.96], p = 0.001, n = 36

**Cross-repository tasks**

- Score difference: -0.02 [-0.07, +0.03], p = 0.378, n = 29
- Cost ratio: x0.93 [x0.86, x1.01], p = 0.068, n = 29
- Model time ratio: x0.92 [x0.87, x0.97], p = 0.002, n = 29

**Single-repository tasks**

- Score difference: -0.01 [-0.02, +0.01], p = 1.000, n = 7
- Cost ratio: x1.01 [x0.84, x1.22], p = 0.844, n = 7
- Model time ratio: x0.92 [x0.81, x1.06], p = 0.234, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.09 (36 cells with more than one trial).
- Per-task difference between the arms: SD 0.11 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.09; 32 tasks: 0.06; 48 tasks: 0.05.

## Nothing checked out: told to start with the wikis, against no knowledge bases

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.02 [-0.04, +0.08], p = 0.648, n = 36
- Cost ratio: x1.00 [x0.92, x1.08], p = 0.993, n = 36
- Model time ratio: x0.93 [x0.87, x0.99], p = 0.033, n = 36
- Repositories fetched, difference: -0.0 [-0.2, +0.1], p = 1.000, n = 36

**Cross-repository tasks**

- Score difference: +0.04 [-0.04, +0.11], p = 0.481, n = 29
- Cost ratio: x1.00 [x0.90, x1.10], p = 0.970, n = 29
- Model time ratio: x0.96 [x0.89, x1.03], p = 0.241, n = 29
- Repositories fetched, difference: -0.0 [-0.2, +0.2], p = 1.000, n = 29

**Single-repository tasks**

- Score difference: -0.03 [-0.07, +0.01], p = 0.250, n = 7
- Cost ratio: x1.01 [x0.84, x1.21], p = 0.969, n = 7
- Model time ratio: x0.83 [x0.70, x0.97], p = 0.031, n = 7
- Repositories fetched, difference: +0.0 [+0.0, +0.0], p = 1.000, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (36 cells with more than one trial).
- Per-task difference between the arms: SD 0.19 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.14; 32 tasks: 0.09; 48 tasks: 0.08.

## The wikis and no code, against the checkouts and no wikis

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.18 [-0.25, -0.12], p = 0.000, n = 36
- Cost ratio: x0.61 [x0.54, x0.69], p = 0.000, n = 36
- Model time ratio: x0.66 [x0.61, x0.71], p = 0.000, n = 36

**Cross-repository tasks**

- Score difference: -0.21 [-0.29, -0.13], p = 0.000, n = 29
- Cost ratio: x0.60 [x0.52, x0.70], p = 0.000, n = 29
- Model time ratio: x0.65 [x0.60, x0.71], p = 0.000, n = 29

**Single-repository tasks**

- Score difference: -0.07 [-0.13, -0.01], p = 0.125, n = 7
- Cost ratio: x0.64 [x0.46, x0.88], p = 0.031, n = 7
- Model time ratio: x0.70 [x0.56, x0.87], p = 0.016, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.09 (36 cells with more than one trial).
- Per-task difference between the arms: SD 0.20 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.15; 32 tasks: 0.10; 48 tasks: 0.08.

## The wikis and the code over MCP, against the wikis alone

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.17 [+0.10, +0.24], p = 0.000, n = 36
- Cost ratio: x1.65 [x1.50, x1.82], p = 0.000, n = 36
- Model time ratio: x1.39 [x1.32, x1.46], p = 0.000, n = 36

**Cross-repository tasks**

- Score difference: +0.20 [+0.12, +0.29], p = 0.000, n = 29
- Cost ratio: x1.64 [x1.47, x1.83], p = 0.000, n = 29
- Model time ratio: x1.38 [x1.30, x1.46], p = 0.000, n = 29

**Single-repository tasks**

- Score difference: +0.04 [-0.03, +0.12], p = 0.375, n = 7
- Cost ratio: x1.71 [x1.25, x2.34], p = 0.016, n = 7
- Model time ratio: x1.42 [x1.17, x1.72], p = 0.016, n = 7

**Noise**

- Per-task difference between the arms: SD 0.21 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.16; 32 tasks: 0.10; 48 tasks: 0.09.

## The wikis and the code over MCP, against the checkouts and no wikis

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.01 [-0.04, +0.02], p = 0.391, n = 36
- Cost ratio: x1.01 [x0.94, x1.08], p = 0.855, n = 36
- Model time ratio: x0.91 [x0.87, x0.96], p = 0.000, n = 36

**Cross-repository tasks**

- Score difference: -0.01 [-0.05, +0.03], p = 0.581, n = 29
- Cost ratio: x0.99 [x0.92, x1.07], p = 0.734, n = 29
- Model time ratio: x0.90 [x0.84, x0.95], p = 0.000, n = 29

**Single-repository tasks**

- Score difference: -0.02 [-0.06, +0.02], p = 0.500, n = 7
- Cost ratio: x1.09 [x0.82, x1.46], p = 0.516, n = 7
- Model time ratio: x0.99 [x0.88, x1.12], p = 0.828, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.09 (36 cells with more than one trial).
- Per-task difference between the arms: SD 0.09 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## The code over MCP against fetched checkouts, both told to start with the wikis

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.02 [-0.09, +0.04], p = 0.608, n = 36
- Cost ratio: x1.03 [x0.95, x1.13], p = 0.468, n = 36
- Model time ratio: x0.96 [x0.90, x1.01], p = 0.126, n = 36

**Cross-repository tasks**

- Score difference: -0.03 [-0.11, +0.05], p = 0.620, n = 29
- Cost ratio: x1.02 [x0.92, x1.13], p = 0.674, n = 29
- Model time ratio: x0.92 [x0.86, x0.98], p = 0.007, n = 29

**Single-repository tasks**

- Score difference: +0.00 [-0.06, +0.06], p = 1.000, n = 7
- Cost ratio: x1.09 [x0.80, x1.49], p = 0.500, n = 7
- Model time ratio: x1.13 [x1.06, x1.20], p = 0.016, n = 7

**Noise**

- Per-task difference between the arms: SD 0.20 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.15; 32 tasks: 0.10; 48 tasks: 0.08.

## Notes

- Task m24 scores 0.73 closed-book: the model largely knows the answer without the code.
- closed: the first model call read 1674 cached tokens on average, written by earlier runs.
- clones: the first model call read 4950 cached tokens on average, written by earlier runs.
- kb: the first model call read 6619 cached tokens on average, written by earlier runs.
- kb-told: the first model call read 5686 cached tokens on average, written by earlier runs.
- fetch: the first model call read 4887 cached tokens on average, written by earlier runs.
- fetch-kb: 1 answers named the wiki or its server; the words were replaced before judging.
- fetch-kb: the first model call read 6364 cached tokens on average, written by earlier runs.
- fetch-kb-told: 5 answers named the wiki or its server; the words were replaced before judging.
- fetch-kb-told: the first model call read 5832 cached tokens on average, written by earlier runs.
- kb-only: 23 answers named the wiki or its server; the words were replaced before judging.
- kb-only: the first model call read 3326 cached tokens on average, written by earlier runs.
- kb-code: 1 answers named the wiki or its server; the words were replaced before judging.
- kb-code: the first model call read 4586 cached tokens on average, written by earlier runs.
