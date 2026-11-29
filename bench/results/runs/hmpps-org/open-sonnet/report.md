# Benchmark hmpps-org / open-sonnet

252 runs over 36 tasks; 252 judged. Model: claude-sonnet-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| clones | 36 | 36 | 0.86 | 0.86 | 0.08 | 86% | 0.96 | 0.79 | $0.17 | $0.17 | 32 | 33 | 7.9 | 16.1 | 0.0 | 0.0 | 0% |
| kb-told | 36 | 36 | 0.86 | 0.87 | 0.03 | 89% | 0.92 | 0.77 | $0.16 | $0.16 | 33 | 33 | 7.9 | 15.2 | 0.0 | 0.1 | 6% |
| fetch | 72 | 72 | 0.89 | 0.89 | 0.03 | 93% | 0.95 | 0.79 | $0.17 | $0.16 | 34 | 35 | 9.1 | 15.0 | 2.5 | 0.0 | 0% |
| fetch-kb | 36 | 36 | 0.89 | 0.89 | 0.00 | 92% | 0.96 | 0.78 | $0.17 | $0.17 | 33 | 34 | 8.8 | 14.4 | 2.5 | 0.2 | 14% |
| fetch-kb-told | 72 | 72 | 0.88 | 0.88 | 0.03 | 90% | 0.94 | 0.77 | $0.16 | $0.16 | 30 | 31 | 8.2 | 12.3 | 2.5 | 1.1 | 82% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | Clones | Clones + KB, told | Fetch | Fetch + KB | Fetch + KB, told | $ Clones | $ Clones + KB, told | $ Fetch | $ Fetch + KB | $ Fetch + KB, told |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| m01 | cross-flow | 0.82 | 0.91 | 0.91 | 0.73 | 0.95 | $0.14 | $0.16 | $0.16 | $0.16 | $0.16 |
| m02 | cross-flow | 0.64 | 0.82 | 0.86 | 0.82 | 0.73 | $0.30 | $0.28 | $0.28 | $0.25 | $0.15 |
| m03 | cross-flow | 0.91 | 0.82 | 0.91 | 0.91 | 0.86 | $0.15 | $0.11 | $0.14 | $0.13 | $0.12 |
| m04 | cross-flow | 0.70 | 0.80 | 0.85 | 0.90 | 0.85 | $0.11 | $0.12 | $0.18 | $0.17 | $0.13 |
| m05 | cross-flow | 0.91 | 0.82 | 0.91 | 0.82 | 0.95 | $0.14 | $0.16 | $0.17 | $0.17 | $0.18 |
| m06 | cross-flow | 0.82 | 0.73 | 0.82 | 0.91 | 0.91 | $0.21 | $0.23 | $0.23 | $0.22 | $0.22 |
| m07 | impact | 0.90 | 0.80 | 0.85 | 0.80 | 0.90 | $0.14 | $0.13 | $0.15 | $0.14 | $0.13 |
| m09 | impact | 0.70 | 0.60 | 0.70 | 0.60 | 0.50 | $0.17 | $0.16 | $0.17 | $0.22 | $0.17 |
| m11 | cross-flow | 0.78 | 0.78 | 0.78 | 0.89 | 0.78 | $0.17 | $0.18 | $0.20 | $0.18 | $0.15 |
| m12 | cross-flow | 1.00 | 1.00 | 1.00 | 1.00 | 0.95 | $0.14 | $0.14 | $0.18 | $0.15 | $0.16 |
| m14 | cross-flow | 0.91 | 0.73 | 0.91 | 0.91 | 0.91 | $0.18 | $0.17 | $0.29 | $0.24 | $0.21 |
| m15 | cross-flow | 0.90 | 0.90 | 0.85 | 1.00 | 0.90 | $0.19 | $0.20 | $0.24 | $0.26 | $0.24 |
| m16 | impact | 0.90 | 1.00 | 0.90 | 1.00 | 0.95 | $0.18 | $0.26 | $0.17 | $0.20 | $0.18 |
| m17 | impact | 0.82 | 0.82 | 0.82 | 0.82 | 0.68 | $0.26 | $0.22 | $0.23 | $0.25 | $0.22 |
| m18 | impact | 0.80 | 0.60 | 0.90 | 0.80 | 0.75 | $0.23 | $0.21 | $0.20 | $0.17 | $0.18 |
| m19 | impact | 0.80 | 0.90 | 0.80 | 0.90 | 0.90 | $0.14 | $0.13 | $0.11 | $0.17 | $0.12 |
| m20 | impact | 0.90 | 0.80 | 0.80 | 0.80 | 0.80 | $0.24 | $0.23 | $0.25 | $0.27 | $0.23 |
| m21 | cross-flow | 0.90 | 1.00 | 1.00 | 1.00 | 1.00 | $0.20 | $0.16 | $0.16 | $0.17 | $0.16 |
| m22 | cross-flow | 0.70 | 0.70 | 0.75 | 0.80 | 0.85 | $0.21 | $0.25 | $0.18 | $0.16 | $0.23 |
| m23 | cross-flow | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | $0.15 | $0.11 | $0.15 | $0.15 | $0.13 |
| m24 | cross-flow | 0.91 | 0.91 | 0.91 | 1.00 | 0.91 | $0.19 | $0.13 | $0.12 | $0.15 | $0.11 |
| m25 | impact | 0.50 | 0.70 | 0.85 | 0.70 | 0.80 | $0.14 | $0.15 | $0.14 | $0.17 | $0.14 |
| m26 | cross-flow | 0.70 | 0.90 | 0.85 | 0.90 | 0.70 | $0.29 | $0.25 | $0.28 | $0.25 | $0.23 |
| m27 | impact | 0.90 | 0.90 | 0.90 | 0.80 | 0.80 | $0.19 | $0.17 | $0.17 | $0.17 | $0.16 |
| m28 | cross-flow | 0.82 | 1.00 | 0.86 | 0.82 | 0.82 | $0.17 | $0.14 | $0.15 | $0.14 | $0.13 |
| m29 | impact | 0.90 | 0.80 | 0.85 | 0.80 | 0.90 | $0.24 | $0.21 | $0.20 | $0.20 | $0.24 |
| m30 | cross-flow | 0.82 | 1.00 | 0.91 | 0.91 | 0.95 | $0.18 | $0.19 | $0.26 | $0.22 | $0.23 |
| m31 | impact | 0.90 | 0.90 | 0.90 | 0.90 | 0.90 | $0.20 | $0.18 | $0.21 | $0.19 | $0.17 |
| m32 | impact | 0.80 | 0.70 | 0.75 | 0.70 | 0.85 | $0.19 | $0.11 | $0.15 | $0.14 | $0.14 |
| m33 | lookup | 0.89 | 0.89 | 0.89 | 1.00 | 0.94 | $0.07 | $0.08 | $0.08 | $0.08 | $0.07 |
| m34 | lookup | 1.00 | 1.00 | 1.00 | 1.00 | 0.89 | $0.10 | $0.11 | $0.11 | $0.10 | $0.07 |
| m35 | single-how | 1.00 | 0.90 | 0.95 | 1.00 | 1.00 | $0.14 | $0.13 | $0.15 | $0.12 | $0.11 |
| m36 | lookup | 0.89 | 1.00 | 1.00 | 1.00 | 1.00 | $0.07 | $0.07 | $0.11 | $0.08 | $0.07 |
| m37 | lookup | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | $0.10 | $0.13 | $0.09 | $0.09 | $0.11 |
| m38 | single-how | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | $0.06 | $0.06 | $0.07 | $0.06 | $0.07 |
| m39 | single-how | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | $0.09 | $0.10 | $0.08 | $0.08 | $0.06 |

## Nothing checked out: with the knowledge bases against without

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.00 [-0.02, +0.02], p = 0.989, n = 36
- Cost ratio: x0.98 [x0.94, x1.03], p = 0.472, n = 36
- Model time ratio: x0.97 [x0.94, x1.00], p = 0.074, n = 36
- Repositories fetched, difference: -0.0 [-0.1, +0.0], p = 0.499, n = 36

**Cross-repository tasks**

- Score difference: -0.01 [-0.04, +0.02], p = 0.714, n = 29
- Cost ratio: x1.00 [x0.94, x1.06], p = 0.993, n = 29
- Model time ratio: x0.99 [x0.95, x1.03], p = 0.535, n = 29
- Repositories fetched, difference: -0.1 [-0.1, +0.0], p = 0.501, n = 29

**Single-repository tasks**

- Score difference: +0.02 [-0.02, +0.06], p = 0.500, n = 7
- Cost ratio: x0.91 [x0.83, x1.00], p = 0.063, n = 7
- Model time ratio: x0.89 [x0.85, x0.93], p = 0.016, n = 7
- Repositories fetched, difference: +0.0 [+0.0, +0.0], p = 1.000, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.06 (36 cells with more than one trial).
- Per-task difference between the arms: SD 0.08 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## Nothing checked out but the knowledge bases, against every checkout in place

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.03 [+0.00, +0.06], p = 0.053, n = 36
- Cost ratio: x1.00 [x0.95, x1.06], p = 0.882, n = 36
- Model time ratio: x1.04 [x0.99, x1.09], p = 0.143, n = 36

**Cross-repository tasks**

- Score difference: +0.03 [-0.01, +0.07], p = 0.125, n = 29
- Cost ratio: x1.00 [x0.93, x1.08], p = 0.906, n = 29
- Model time ratio: x1.04 [x0.98, x1.10], p = 0.199, n = 29

**Single-repository tasks**

- Score difference: +0.03 [-0.02, +0.08], p = 0.500, n = 7
- Cost ratio: x1.01 [x0.89, x1.14], p = 0.938, n = 7
- Model time ratio: x1.04 [x0.91, x1.18], p = 0.484, n = 7

**Noise**

- Per-task difference between the arms: SD 0.09 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.07; 32 tasks: 0.05; 48 tasks: 0.04.

## Clones + KB, told to start with the wikis, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.01 [-0.03, +0.04], p = 0.649, n = 36
- Cost ratio: x0.96 [x0.91, x1.01], p = 0.152, n = 36
- Model time ratio: x1.01 [x0.94, x1.08], p = 0.874, n = 36

**Cross-repository tasks**

- Score difference: +0.01 [-0.03, +0.05], p = 0.688, n = 29
- Cost ratio: x0.94 [x0.87, x1.00], p = 0.056, n = 29
- Model time ratio: x1.00 [x0.91, x1.09], p = 0.935, n = 29

**Single-repository tasks**

- Score difference: +0.00 [-0.05, +0.06], p = 1.000, n = 7
- Cost ratio: x1.06 [x0.97, x1.15], p = 0.156, n = 7
- Model time ratio: x1.05 [x0.94, x1.16], p = 0.359, n = 7

**Noise**

- Per-task difference between the arms: SD 0.11 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.08; 32 tasks: 0.05; 48 tasks: 0.04.

## Nothing checked out: told to start with the wikis, against no knowledge bases

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.01 [-0.03, +0.02], p = 0.472, n = 36
- Cost ratio: x0.90 [x0.85, x0.96], p = 0.001, n = 36
- Model time ratio: x0.88 [x0.84, x0.92], p = 0.000, n = 36
- Repositories fetched, difference: -0.1 [-0.1, +0.0], p = 0.189, n = 36

**Cross-repository tasks**

- Score difference: -0.01 [-0.04, +0.02], p = 0.473, n = 29
- Cost ratio: x0.92 [x0.87, x0.98], p = 0.011, n = 29
- Model time ratio: x0.90 [x0.86, x0.95], p = 0.000, n = 29
- Repositories fetched, difference: -0.1 [-0.2, +0.0], p = 0.187, n = 29

**Single-repository tasks**

- Score difference: -0.00 [-0.05, +0.05], p = 1.000, n = 7
- Cost ratio: x0.82 [x0.66, x1.00], p = 0.063, n = 7
- Model time ratio: x0.81 [x0.72, x0.91], p = 0.016, n = 7
- Repositories fetched, difference: +0.0 [+0.0, +0.0], p = 1.000, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.07 (72 cells with more than one trial).
- Per-task difference between the arms: SD 0.08 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## Notes

- clones: the first model call read 4337 cached tokens on average, written by earlier runs.
- kb-told: the first model call read 5826 cached tokens on average, written by earlier runs.
- fetch: the first model call read 4812 cached tokens on average, written by earlier runs.
- fetch-kb: 1 answers named the wiki or its server; the words were replaced before judging.
- fetch-kb: the first model call read 5948 cached tokens on average, written by earlier runs.
- fetch-kb-told: 9 answers named the wiki or its server; the words were replaced before judging.
- fetch-kb-told: 1 tool calls were refused (a path outside the workspace).
- fetch-kb-told: the first model call read 6317 cached tokens on average, written by earlier runs.
