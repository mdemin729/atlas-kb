# Benchmark micronaut / main-sonnet

460 runs over 46 tasks; 460 judged. Model: claude-sonnet-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| clones | 92 | 92 | 0.85 | 0.86 | 0.14 | 83% | 1.00 | 0.76 | $0.11 | $0.11 | 25 | 26 | 5.8 | 11.6 | 0.0 | 0.0 | 0% |
| kb | 92 | 92 | 0.84 | 0.86 | 0.17 | 80% | 0.99 | 0.74 | $0.11 | $0.10 | 24 | 25 | 5.9 | 10.8 | 0.0 | 0.0 | 0% |
| kb-told | 92 | 92 | 0.84 | 0.86 | 0.14 | 83% | 0.99 | 0.75 | $0.11 | $0.10 | 24 | 25 | 5.9 | 10.9 | 0.0 | 0.0 | 0% |
| kb-only | 92 | 92 | 0.18 | 0.18 | 0.12 | 10% | 0.97 | 0.22 | $0.06 | $0.05 | 14 | 15 | 5.1 | 0.0 | 0.0 | 6.1 | 100% |
| kb-code | 92 | 92 | 0.84 | 0.86 | 0.13 | 78% | 1.00 | 0.74 | $0.12 | $0.11 | 24 | 29 | 6.4 | 0.0 | 0.0 | 0.1 | 2% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | Clones | Clones + KB | Clones + KB, told | KB only | KB + code over MCP | $ Clones | $ Clones + KB | $ Clones + KB, told | $ KB only | $ KB + code over MCP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a01 | module-internal | 0.90 | 0.90 | 0.90 | 0.00 | 0.90 | $0.13 | $0.13 | $0.13 | $0.04 | $0.16 |
| a02 | module-internal | 1.00 | 1.00 | 1.00 | 0.00 | 1.00 | $0.09 | $0.10 | $0.08 | $0.04 | $0.10 |
| a03 | module-internal | 0.91 | 0.95 | 0.91 | 0.00 | 0.95 | $0.06 | $0.07 | $0.07 | $0.04 | $0.08 |
| a04 | module-internal | 0.83 | 1.00 | 1.00 | 0.00 | 1.00 | $0.12 | $0.11 | $0.12 | $0.05 | $0.12 |
| a07 | module-internal | 1.00 | 1.00 | 1.00 | 0.00 | 1.00 | $0.07 | $0.07 | $0.07 | $0.04 | $0.07 |
| a08 | module-internal | 0.95 | 0.95 | 1.00 | 0.00 | 0.95 | $0.05 | $0.05 | $0.05 | $0.04 | $0.05 |
| a11 | module-deps | 0.85 | 0.85 | 0.90 | 0.00 | 0.75 | $0.09 | $0.09 | $0.15 | $0.04 | $0.09 |
| a13 | where-change | 0.89 | 0.89 | 0.94 | 0.00 | 0.89 | $0.06 | $0.08 | $0.07 | $0.04 | $0.09 |
| b01 | module-internal | 0.95 | 0.91 | 0.91 | 0.00 | 0.95 | $0.09 | $0.08 | $0.09 | $0.03 | $0.09 |
| b03 | module-internal | 0.95 | 0.95 | 0.90 | 0.00 | 1.00 | $0.08 | $0.09 | $0.08 | $0.05 | $0.08 |
| b04 | module-internal | 0.95 | 0.90 | 0.80 | 0.00 | 0.85 | $0.13 | $0.14 | $0.13 | $0.04 | $0.13 |
| b08 | module-internal | 0.90 | 0.90 | 0.85 | 0.00 | 0.90 | $0.09 | $0.09 | $0.09 | $0.04 | $0.09 |
| b10 | module-deps | 0.75 | 0.70 | 0.65 | 0.20 | 0.75 | $0.15 | $0.15 | $0.14 | $0.09 | $0.11 |
| b11 | module-deps | 0.60 | 0.50 | 0.55 | 0.20 | 0.60 | $0.18 | $0.17 | $0.18 | $0.06 | $0.12 |
| b12 | module-deps | 0.80 | 0.65 | 0.65 | 0.00 | 0.75 | $0.13 | $0.11 | $0.11 | $0.06 | $0.13 |
| b13 | where-change | 0.85 | 0.90 | 0.90 | 0.00 | 0.90 | $0.13 | $0.12 | $0.14 | $0.04 | $0.13 |
| b15 | where-change | 0.60 | 0.60 | 0.60 | 0.00 | 0.60 | $0.08 | $0.07 | $0.07 | $0.05 | $0.08 |
| c01 | module-internal | 0.82 | 0.82 | 0.86 | 0.00 | 0.82 | $0.13 | $0.14 | $0.14 | $0.05 | $0.16 |
| c03 | where-change | 0.80 | 0.80 | 0.85 | 0.00 | 0.80 | $0.15 | $0.14 | $0.16 | $0.05 | $0.17 |
| c04 | module-internal | 0.85 | 0.95 | 1.00 | 0.00 | 0.95 | $0.17 | $0.17 | $0.18 | $0.04 | $0.16 |
| c05 | module-deps | 1.00 | 0.80 | 0.90 | 0.30 | 0.85 | $0.08 | $0.07 | $0.08 | $0.04 | $0.07 |
| c08 | module-deps | 0.95 | 1.00 | 1.00 | 0.80 | 1.00 | $0.14 | $0.13 | $0.13 | $0.09 | $0.12 |
| c11 | module-deps | 0.77 | 0.77 | 0.73 | 0.82 | 0.82 | $0.06 | $0.08 | $0.07 | $0.10 | $0.07 |
| c12 | where-change | 0.73 | 0.77 | 0.77 | 0.27 | 0.77 | $0.15 | $0.14 | $0.08 | $0.05 | $0.12 |
| c14 | module-deps | 0.68 | 0.86 | 0.77 | 0.59 | 0.68 | $0.13 | $0.10 | $0.13 | $0.08 | $0.12 |
| d01 | extension-contract | 1.00 | 0.90 | 0.85 | 0.00 | 0.90 | $0.10 | $0.09 | $0.08 | $0.06 | $0.10 |
| d03 | extension-contract | 0.75 | 0.65 | 0.80 | 0.00 | 0.80 | $0.07 | $0.09 | $0.06 | $0.06 | $0.08 |
| d04 | extension-contract | 0.60 | 0.65 | 0.70 | 0.00 | 0.60 | $0.12 | $0.12 | $0.11 | $0.06 | $0.12 |
| d05 | extension-contract | 1.00 | 1.00 | 1.00 | 0.10 | 0.90 | $0.09 | $0.11 | $0.10 | $0.05 | $0.11 |
| d07 | extension-contract | 0.85 | 0.90 | 0.95 | 0.70 | 0.85 | $0.11 | $0.09 | $0.10 | $0.04 | $0.13 |
| d08 | extension-contract | 0.85 | 0.70 | 0.90 | 0.15 | 0.80 | $0.19 | $0.15 | $0.17 | $0.07 | $0.16 |
| d09 | impact | 0.90 | 0.85 | 0.80 | 0.05 | 0.80 | $0.07 | $0.07 | $0.07 | $0.04 | $0.08 |
| d11 | impact | 0.65 | 0.65 | 0.75 | 0.00 | 0.70 | $0.13 | $0.14 | $0.14 | $0.09 | $0.17 |
| d14 | cross-flow | 1.00 | 0.95 | 0.95 | 0.00 | 0.90 | $0.22 | $0.19 | $0.19 | $0.08 | $0.20 |
| d15 | cross-flow | 0.73 | 0.82 | 0.68 | 0.27 | 0.59 | $0.29 | $0.30 | $0.29 | $0.08 | $0.32 |
| e01 | extension-contract | 0.90 | 0.90 | 0.90 | 0.10 | 0.90 | $0.07 | $0.07 | $0.07 | $0.05 | $0.08 |
| e05 | extension-contract | 0.85 | 0.75 | 0.85 | 0.00 | 0.90 | $0.19 | $0.15 | $0.19 | $0.06 | $0.23 |
| e09 | impact | 0.67 | 0.67 | 0.67 | 0.33 | 0.67 | $0.05 | $0.05 | $0.04 | $0.07 | $0.04 |
| e12 | impact | 0.56 | 0.33 | 0.33 | 0.00 | 0.56 | $0.15 | $0.11 | $0.10 | $0.07 | $0.16 |
| f01 | single-how | 0.90 | 0.90 | 0.90 | 0.20 | 0.95 | $0.07 | $0.08 | $0.07 | $0.04 | $0.09 |
| f02 | single-how | 1.00 | 0.95 | 0.90 | 0.40 | 0.90 | $0.14 | $0.10 | $0.09 | $0.05 | $0.11 |
| f04 | single-how | 1.00 | 1.00 | 1.00 | 0.10 | 1.00 | $0.10 | $0.10 | $0.11 | $0.04 | $0.09 |
| f05 | single-how | 0.68 | 0.82 | 0.68 | 1.00 | 0.68 | $0.08 | $0.08 | $0.08 | $0.04 | $0.09 |
| f07 | single-how | 0.90 | 0.85 | 0.90 | 0.70 | 0.90 | $0.08 | $0.08 | $0.08 | $0.05 | $0.10 |
| f09 | lookup | 1.00 | 1.00 | 1.00 | 0.44 | 1.00 | $0.05 | $0.05 | $0.05 | $0.04 | $0.06 |
| f14 | extension-contract | 0.90 | 1.00 | 1.00 | 0.60 | 1.00 | $0.15 | $0.16 | $0.14 | $0.10 | $0.16 |

## Clones + KB against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.01 [-0.03, +0.02], p = 0.480, n = 46
- Cost ratio: x0.97 [x0.93, x1.01], p = 0.099, n = 46
- Model time ratio: x0.98 [x0.95, x1.01], p = 0.274, n = 46

**Cross-repository tasks**

- Score difference: -0.03 [-0.08, +0.02], p = 0.192, n = 15
- Cost ratio: x0.95 [x0.87, x1.05], p = 0.282, n = 15
- Model time ratio: x0.99 [x0.93, x1.06], p = 0.771, n = 15

**Single-repository tasks**

- Score difference: +0.00 [-0.03, +0.03], p = 0.865, n = 31
- Cost ratio: x0.98 [x0.94, x1.02], p = 0.219, n = 31
- Model time ratio: x0.98 [x0.94, x1.02], p = 0.262, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.09 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.08 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## Clones + KB, told to start with the wikis, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.00 [-0.03, +0.02], p = 0.853, n = 46
- Cost ratio: x0.95 [x0.91, x1.00], p = 0.055, n = 46
- Model time ratio: x0.97 [x0.95, x1.00], p = 0.074, n = 46

**Cross-repository tasks**

- Score difference: -0.00 [-0.06, +0.05], p = 0.903, n = 15
- Cost ratio: x0.91 [x0.84, x0.99], p = 0.021, n = 15
- Model time ratio: x0.95 [x0.90, x1.01], p = 0.078, n = 15

**Single-repository tasks**

- Score difference: -0.00 [-0.03, +0.03], p = 0.947, n = 31
- Cost ratio: x0.97 [x0.91, x1.04], p = 0.416, n = 31
- Model time ratio: x0.99 [x0.95, x1.02], p = 0.403, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.08 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## The wikis and no code, against the checkouts and no wikis

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.67 [-0.76, -0.58], p = 0.000, n = 46
- Cost ratio: x0.50 [x0.44, x0.56], p = 0.000, n = 46
- Model time ratio: x0.58 [x0.54, x0.63], p = 0.000, n = 46

**Cross-repository tasks**

- Score difference: -0.66 [-0.80, -0.52], p = 0.000, n = 15
- Cost ratio: x0.53 [x0.41, x0.67], p = 0.000, n = 15
- Model time ratio: x0.61 [x0.51, x0.73], p = 0.000, n = 15

**Single-repository tasks**

- Score difference: -0.67 [-0.79, -0.54], p = 0.000, n = 31
- Cost ratio: x0.48 [x0.42, x0.56], p = 0.000, n = 31
- Model time ratio: x0.57 [x0.52, x0.63], p = 0.000, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.07 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.31 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.23; 32 tasks: 0.16; 48 tasks: 0.13.

## The wikis and the code over MCP, against the wikis alone

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.66 [+0.57, +0.75], p = 0.000, n = 46
- Cost ratio: x2.08 [x1.85, x2.33], p = 0.000, n = 46
- Model time ratio: x1.69 [x1.58, x1.82], p = 0.000, n = 46

**Cross-repository tasks**

- Score difference: +0.64 [+0.50, +0.77], p = 0.000, n = 15
- Cost ratio: x2.03 [x1.56, x2.64], p = 0.000, n = 15
- Model time ratio: x1.66 [x1.42, x1.94], p = 0.000, n = 15

**Single-repository tasks**

- Score difference: +0.67 [+0.55, +0.80], p = 0.000, n = 31
- Cost ratio: x2.10 [x1.84, x2.40], p = 0.000, n = 31
- Model time ratio: x1.71 [x1.57, x1.86], p = 0.000, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.06 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.31 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.23; 32 tasks: 0.15; 48 tasks: 0.13.

## The wikis and the code over MCP, against the checkouts and no wikis

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.01 [-0.02, +0.01], p = 0.610, n = 46
- Cost ratio: x1.03 [x0.99, x1.08], p = 0.150, n = 46
- Model time ratio: x0.98 [x0.95, x1.02], p = 0.447, n = 46

**Cross-repository tasks**

- Score difference: -0.02 [-0.06, +0.02], p = 0.307, n = 15
- Cost ratio: x1.07 [x0.99, x1.16], p = 0.095, n = 15
- Model time ratio: x1.01 [x0.95, x1.08], p = 0.742, n = 15

**Single-repository tasks**

- Score difference: +0.00 [-0.02, +0.03], p = 0.784, n = 31
- Cost ratio: x1.02 [x0.96, x1.08], p = 0.535, n = 31
- Model time ratio: x0.97 [x0.92, x1.03], p = 0.296, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.06 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.05; 32 tasks: 0.03; 48 tasks: 0.03.

## Notes

- clones: 2 answers named the wiki or its server; the words were replaced before judging.
- clones: the first model call read 5277 cached tokens on average, written by earlier runs.
- kb: 2 answers named the wiki or its server; the words were replaced before judging.
- kb: the first model call read 6944 cached tokens on average, written by earlier runs.
- kb-told: 3 answers named the wiki or its server; the words were replaced before judging.
- kb-told: the first model call read 6910 cached tokens on average, written by earlier runs.
- kb-only: 75 answers named the wiki or its server; the words were replaced before judging.
- kb-only: the first model call read 4648 cached tokens on average, written by earlier runs.
- kb-code: 4 answers named the wiki or its server; the words were replaced before judging.
- kb-code: the first model call read 5870 cached tokens on average, written by earlier runs.
