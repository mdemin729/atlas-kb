# Benchmark micronaut-open / open-sonnet

276 runs over 46 tasks; 276 judged. Model: claude-sonnet-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fetch | 92 | 92 | 0.85 | 0.87 | 0.14 | 82% | 1.00 | 0.78 | $0.13 | $0.12 | 30 | 40 | 8.4 | 12.3 | 1.4 | 0.0 | 0% |
| fetch-kb | 92 | 92 | 0.86 | 0.87 | 0.13 | 83% | 0.99 | 0.75 | $0.13 | $0.11 | 28 | 38 | 8.0 | 11.8 | 1.4 | 0.1 | 7% |
| fetch-kb-told | 92 | 92 | 0.85 | 0.86 | 0.11 | 84% | 0.99 | 0.75 | $0.13 | $0.12 | 27 | 38 | 8.2 | 11.4 | 1.4 | 0.8 | 70% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | Fetch | Fetch + KB | Fetch + KB, told | $ Fetch | $ Fetch + KB | $ Fetch + KB, told |
| --- | --- | --- | --- | --- | --- | --- | --- |
| a01 | module-internal | 0.95 | 0.90 | 0.90 | $0.14 | $0.15 | $0.14 |
| a02 | module-internal | 0.95 | 1.00 | 1.00 | $0.11 | $0.12 | $0.11 |
| a03 | module-internal | 0.91 | 0.91 | 0.91 | $0.08 | $0.08 | $0.09 |
| a04 | module-internal | 1.00 | 1.00 | 1.00 | $0.14 | $0.13 | $0.12 |
| a07 | module-internal | 1.00 | 1.00 | 1.00 | $0.07 | $0.08 | $0.09 |
| a08 | module-internal | 1.00 | 0.95 | 0.95 | $0.06 | $0.06 | $0.06 |
| a11 | module-deps | 0.75 | 0.40 | 0.90 | $0.11 | $0.11 | $0.15 |
| a13 | where-change | 0.89 | 0.89 | 0.89 | $0.11 | $0.11 | $0.09 |
| b01 | module-internal | 0.91 | 0.95 | 0.91 | $0.10 | $0.10 | $0.09 |
| b03 | module-internal | 1.00 | 0.95 | 0.95 | $0.09 | $0.09 | $0.09 |
| b04 | module-internal | 0.90 | 0.85 | 0.80 | $0.15 | $0.12 | $0.14 |
| b08 | module-internal | 0.85 | 0.90 | 0.90 | $0.10 | $0.09 | $0.10 |
| b10 | module-deps | 0.70 | 0.65 | 0.55 | $0.18 | $0.17 | $0.15 |
| b11 | module-deps | 0.60 | 0.60 | 0.75 | $0.21 | $0.17 | $0.19 |
| b12 | module-deps | 0.70 | 0.75 | 0.85 | $0.13 | $0.14 | $0.14 |
| b13 | where-change | 0.90 | 0.90 | 0.90 | $0.15 | $0.13 | $0.14 |
| b15 | where-change | 0.60 | 0.60 | 0.65 | $0.08 | $0.08 | $0.10 |
| c01 | module-internal | 0.82 | 0.82 | 0.82 | $0.17 | $0.16 | $0.18 |
| c03 | where-change | 0.80 | 0.90 | 0.80 | $0.17 | $0.15 | $0.15 |
| c04 | module-internal | 1.00 | 1.00 | 0.85 | $0.19 | $0.21 | $0.20 |
| c05 | module-deps | 0.95 | 0.95 | 0.95 | $0.13 | $0.12 | $0.11 |
| c08 | module-deps | 1.00 | 0.80 | 0.70 | $0.16 | $0.14 | $0.13 |
| c11 | module-deps | 0.91 | 0.82 | 0.91 | $0.09 | $0.09 | $0.10 |
| c12 | where-change | 0.77 | 0.73 | 0.59 | $0.13 | $0.13 | $0.12 |
| c14 | module-deps | 0.86 | 0.86 | 0.77 | $0.17 | $0.23 | $0.16 |
| d01 | extension-contract | 0.80 | 0.85 | 0.80 | $0.07 | $0.10 | $0.09 |
| d03 | extension-contract | 0.50 | 0.60 | 0.60 | $0.10 | $0.05 | $0.12 |
| d04 | extension-contract | 0.60 | 0.70 | 0.70 | $0.14 | $0.10 | $0.12 |
| d05 | extension-contract | 1.00 | 1.00 | 1.00 | $0.13 | $0.14 | $0.12 |
| d07 | extension-contract | 0.90 | 0.90 | 0.90 | $0.11 | $0.12 | $0.13 |
| d08 | extension-contract | 0.85 | 0.90 | 0.80 | $0.17 | $0.16 | $0.20 |
| d09 | impact | 0.90 | 0.90 | 0.90 | $0.08 | $0.10 | $0.11 |
| d11 | impact | 0.70 | 0.65 | 0.75 | $0.16 | $0.15 | $0.16 |
| d14 | cross-flow | 0.90 | 0.90 | 0.95 | $0.22 | $0.19 | $0.24 |
| d15 | cross-flow | 0.55 | 0.82 | 0.64 | $0.28 | $0.38 | $0.23 |
| e01 | extension-contract | 0.90 | 0.90 | 0.90 | $0.08 | $0.09 | $0.10 |
| e05 | extension-contract | 0.80 | 0.95 | 1.00 | $0.18 | $0.15 | $0.17 |
| e09 | impact | 0.89 | 1.00 | 0.83 | $0.07 | $0.06 | $0.06 |
| e12 | impact | 0.61 | 0.72 | 0.67 | $0.12 | $0.12 | $0.13 |
| f01 | single-how | 0.85 | 0.90 | 0.85 | $0.09 | $0.09 | $0.08 |
| f02 | single-how | 0.95 | 0.95 | 0.95 | $0.15 | $0.11 | $0.10 |
| f04 | single-how | 1.00 | 1.00 | 1.00 | $0.11 | $0.11 | $0.11 |
| f05 | single-how | 0.86 | 0.77 | 0.91 | $0.09 | $0.08 | $0.08 |
| f07 | single-how | 1.00 | 0.90 | 0.90 | $0.12 | $0.10 | $0.10 |
| f09 | lookup | 1.00 | 1.00 | 1.00 | $0.06 | $0.07 | $0.06 |
| f14 | extension-contract | 0.95 | 1.00 | 1.00 | $0.14 | $0.15 | $0.16 |

## Nothing checked out: with the knowledge bases against without

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.00 [-0.02, +0.03], p = 0.803, n = 46
- Cost ratio: x0.97 [x0.92, x1.02], p = 0.227, n = 46
- Model time ratio: x0.93 [x0.89, x0.97], p = 0.002, n = 46
- Repositories fetched, difference: -0.0 [-0.1, +0.0], p = 1.000, n = 46

**Cross-repository tasks**

- Score difference: +0.06 [+0.02, +0.11], p = 0.010, n = 15
- Cost ratio: x0.96 [x0.83, x1.11], p = 0.614, n = 15
- Model time ratio: x0.91 [x0.85, x0.98], p = 0.019, n = 15
- Repositories fetched, difference: -0.1 [-0.2, +0.1], p = 1.000, n = 15

**Single-repository tasks**

- Score difference: -0.03 [-0.06, +0.01], p = 0.109, n = 31
- Cost ratio: x0.97 [x0.93, x1.02], p = 0.195, n = 31
- Model time ratio: x0.94 [x0.88, x0.99], p = 0.028, n = 31
- Repositories fetched, difference: +0.0 [+0.0, +0.0], p = 1.000, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.11 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.09 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.07; 32 tasks: 0.05; 48 tasks: 0.04.

## Nothing checked out: told to start with the wikis, against no knowledge bases

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.00 [-0.03, +0.03], p = 0.979, n = 46
- Cost ratio: x0.99 [x0.95, x1.04], p = 0.770, n = 46
- Model time ratio: x0.92 [x0.89, x0.96], p = 0.000, n = 46
- Repositories fetched, difference: -0.0 [-0.0, +0.0], p = 1.000, n = 46

**Cross-repository tasks**

- Score difference: +0.04 [+0.00, +0.08], p = 0.047, n = 15
- Cost ratio: x1.06 [x0.98, x1.14], p = 0.128, n = 15
- Model time ratio: x0.94 [x0.87, x1.02], p = 0.120, n = 15
- Repositories fetched, difference: -0.0 [-0.2, +0.1], p = 1.000, n = 15

**Single-repository tasks**

- Score difference: -0.02 [-0.05, +0.02], p = 0.303, n = 31
- Cost ratio: x0.96 [x0.91, x1.02], p = 0.187, n = 31
- Model time ratio: x0.91 [x0.87, x0.95], p = 0.000, n = 31
- Repositories fetched, difference: +0.0 [+0.0, +0.0], p = 1.000, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.11 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.09 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.07; 32 tasks: 0.04; 48 tasks: 0.04.

## Notes

- fetch: 2 answers named the wiki or its server; the words were replaced before judging.
- fetch: 6 tool calls were refused (a path outside the workspace).
- fetch: the first model call read 4633 cached tokens on average, written by earlier runs.
- fetch-kb: 2 answers named the wiki or its server; the words were replaced before judging.
- fetch-kb: 5 tool calls were refused (a path outside the workspace).
- fetch-kb: the first model call read 6207 cached tokens on average, written by earlier runs.
- fetch-kb-told: 6 answers named the wiki or its server; the words were replaced before judging.
- fetch-kb-told: 6 tool calls were refused (a path outside the workspace).
- fetch-kb-told: the first model call read 6163 cached tokens on average, written by earlier runs.
