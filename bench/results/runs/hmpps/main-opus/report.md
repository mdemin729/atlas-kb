# Benchmark hmpps / main-opus

328 runs over 36 tasks; 328 judged. Model: claude-opus-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| closed | 36 | 36 | 0.30 | 0.38 | 0.94 | 11% | 0.91 | 0.25 | $0.06 | $0.06 | 23 | 23 | 1.0 | 0.0 | 0.0 | 0.0 | 0% |
| clones | 46 | 46 | 0.92 | 0.92 | 0.02 | 96% | 0.95 | 0.83 | $0.38 | $0.37 | 55 | 55 | 10.4 | 18.4 | 0.0 | 0.0 | 0% |
| kb | 46 | 46 | 0.92 | 0.92 | 0.00 | 96% | 0.97 | 0.83 | $0.39 | $0.37 | 52 | 53 | 9.8 | 17.8 | 0.0 | 0.0 | 0% |
| kb-told | 36 | 36 | 0.91 | 0.91 | 0.00 | 94% | 0.96 | 0.83 | $0.36 | $0.35 | 49 | 49 | 9.0 | 16.0 | 0.0 | 0.0 | 3% |
| fetch | 46 | 46 | 0.91 | 0.91 | 0.00 | 98% | 0.98 | 0.81 | $0.38 | $0.38 | 54 | 55 | 11.0 | 16.8 | 2.7 | 0.0 | 0% |
| fetch-kb | 46 | 46 | 0.92 | 0.92 | 0.02 | 96% | 0.98 | 0.82 | $0.39 | $0.40 | 55 | 56 | 11.2 | 17.3 | 2.7 | 0.0 | 0% |
| fetch-kb-told | 36 | 36 | 0.92 | 0.93 | 0.03 | 94% | 0.97 | 0.82 | $0.37 | $0.36 | 52 | 53 | 10.6 | 16.0 | 2.6 | 0.4 | 28% |
| kb-only | 36 | 36 | 0.70 | 0.73 | 0.31 | 53% | 0.91 | 0.72 | $0.25 | $0.26 | 38 | 38 | 7.6 | 0.0 | 0.0 | 11.2 | 100% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | Closed-book | Clones | Clones + KB | Clones + KB, told | Fetch | Fetch + KB | Fetch + KB, told | KB only | $ Clones | $ Clones + KB | $ Clones + KB, told | $ Fetch | $ Fetch + KB | $ Fetch + KB, told | $ KB only |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| m01 | cross-flow | 0.64 | 1.00 | 1.00 | 0.91 | 1.00 | 0.91 | 1.00 | 0.55 | $0.39 | $0.29 | $0.30 | $0.42 | $0.29 | $0.32 | $0.25 |
| m02 | cross-flow | 0.09 | 0.91 | 0.86 | 0.73 | 0.77 | 0.82 | 0.73 | 0.82 | $0.50 | $0.54 | $0.51 | $0.57 | $0.51 | $0.42 | $0.25 |
| m03 | cross-flow | 0.82 | 0.91 | 0.91 | 0.91 | 0.91 | 0.91 | 0.91 | 0.91 | $0.36 | $0.43 | $0.34 | $0.43 | $0.36 | $0.28 | $0.26 |
| m04 | cross-flow | 0.90 | 0.90 | 0.90 | 0.90 | 0.90 | 0.90 | 0.80 | 0.80 | $0.38 | $0.35 | $0.32 | $0.35 | $0.34 | $0.34 | $0.26 |
| m05 | cross-flow | 0.27 | 0.91 | 0.91 | 0.91 | 0.82 | 0.91 | 0.82 | 0.45 | $0.38 | $0.39 | $0.36 | $0.44 | $0.54 | $0.37 | $0.41 |
| m06 | cross-flow | 0.00 | 0.86 | 0.91 | 0.91 | 0.86 | 0.91 | 0.91 | 0.55 | $0.48 | $0.56 | $0.56 | $0.49 | $0.55 | $0.45 | $0.33 |
| m07 | impact | 0.00 | 0.80 | 0.90 | 0.90 | 0.80 | 1.00 | 1.00 | 0.60 | $0.30 | $0.37 | $0.36 | $0.37 | $0.41 | $0.29 | $0.22 |
| m09 | impact | 0.30 | 0.60 | 0.70 | 0.70 | 0.80 | 0.80 | 0.50 | 0.60 | $0.39 | $0.41 | $0.27 | $0.39 | $0.31 | $0.34 | $0.20 |
| m11 | cross-flow | 0.03 | 0.89 | 0.89 | 0.89 | 0.67 | 0.89 | 0.89 | 0.24 | $0.41 | $0.37 | $0.41 | $0.37 | $0.41 | $0.35 | $0.26 |
| m12 | cross-flow | 0.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.70 | 1.00 | 0.40 | $0.31 | $0.32 | $0.49 | $0.35 | $0.30 | $0.32 | $0.21 |
| m14 | cross-flow | 0.00 | 0.82 | 0.91 | 0.91 | 0.91 | 0.91 | 0.82 | 0.73 | $0.66 | $0.58 | $0.48 | $0.57 | $0.59 | $0.56 | $0.27 |
| m15 | cross-flow | 0.20 | 0.90 | 0.90 | 0.80 | 1.00 | 0.80 | 1.00 | 0.70 | $0.52 | $0.49 | $0.50 | $0.47 | $0.49 | $0.46 | $0.21 |
| m16 | impact | 0.00 | 1.00 | 1.00 | 0.90 | 1.00 | 1.00 | 1.00 | 0.60 | $0.43 | $0.41 | $0.38 | $0.48 | $0.48 | $0.33 | $0.30 |
| m17 | impact | 0.00 | 0.86 | 0.77 | 0.91 | 0.82 | 0.91 | 0.91 | 0.55 | $0.51 | $0.50 | $0.49 | $0.44 | $0.47 | $0.43 | $0.27 |
| m18 | impact | 0.50 | 0.80 | 0.80 | 0.80 | 0.80 | 0.80 | 0.80 | 0.80 | $0.32 | $0.35 | $0.34 | $0.44 | $0.32 | $0.36 | $0.25 |
| m19 | impact | 0.60 | 0.85 | 0.90 | 1.00 | 1.00 | 1.00 | 0.90 | 0.80 | $0.28 | $0.22 | $0.22 | $0.26 | $0.26 | $0.25 | $0.28 |
| m20 | impact | 0.00 | 0.80 | 0.80 | 0.90 | 0.80 | 0.80 | 0.90 | 0.10 | $0.59 | $0.58 | $0.57 | $0.60 | $0.54 | $0.50 | $0.44 |
| m21 | cross-flow | 0.50 | 1.00 | 0.90 | 1.00 | 1.00 | 1.00 | 1.00 | 0.90 | $0.34 | $0.33 | $0.39 | $0.35 | $0.41 | $0.55 | $0.33 |
| m22 | cross-flow | 0.20 | 1.00 | 0.80 | 0.80 | 1.00 | 1.00 | 1.00 | 1.00 | $0.52 | $0.42 | $0.42 | $0.49 | $0.48 | $0.43 | $0.29 |
| m23 | cross-flow | 0.11 | 0.89 | 0.89 | 1.00 | 1.00 | 1.00 | 1.00 | 0.00 | $0.36 | $0.33 | $0.41 | $0.34 | $0.30 | $0.47 | $0.28 |
| m24 | cross-flow | 0.82 | 0.91 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.91 | $0.26 | $0.25 | $0.27 | $0.37 | $0.28 | $0.24 | $0.21 |
| m25 | impact | 0.40 | 0.90 | 0.90 | 0.80 | 0.80 | 0.90 | 0.80 | 0.20 | $0.36 | $0.32 | $0.32 | $0.35 | $0.37 | $0.36 | $0.27 |
| m26 | cross-flow | 0.40 | 0.90 | 1.00 | 0.90 | 0.95 | 0.90 | 0.90 | 1.00 | $0.42 | $0.56 | $0.37 | $0.54 | $0.47 | $0.45 | $0.29 |
| m27 | impact | 0.60 | 1.00 | 1.00 | 0.90 | 0.90 | 0.90 | 1.00 | 0.80 | $0.33 | $0.38 | $0.31 | $0.34 | $0.47 | $0.43 | $0.26 |
| m28 | cross-flow | 0.00 | 1.00 | 1.00 | 0.91 | 0.91 | 1.00 | 1.00 | 0.55 | $0.45 | $0.46 | $0.51 | $0.49 | $0.44 | $0.51 | $0.24 |
| m29 | impact | 0.20 | 1.00 | 1.00 | 1.00 | 1.00 | 0.80 | 1.00 | 0.90 | $0.39 | $0.51 | $0.46 | $0.36 | $0.53 | $0.49 | $0.36 |
| m30 | cross-flow | 0.73 | 0.91 | 0.91 | 0.91 | 0.91 | 1.00 | 1.00 | 0.64 | $0.47 | $0.40 | $0.35 | $0.50 | $0.49 | $0.53 | $0.34 |
| m31 | impact | 0.60 | 0.90 | 0.90 | 0.90 | 0.90 | 0.90 | 0.90 | 1.00 | $0.53 | $0.65 | $0.54 | $0.50 | $0.53 | $0.58 | $0.33 |
| m32 | impact | 0.10 | 0.95 | 0.85 | 0.80 | 0.90 | 0.85 | 0.90 | 0.70 | $0.25 | $0.26 | $0.24 | $0.27 | $0.28 | $0.26 | $0.19 |
| m33 | lookup | 0.00 | 0.94 | 0.94 | 1.00 | 0.94 | 0.89 | 1.00 | 0.89 | $0.33 | $0.23 | $0.30 | $0.18 | $0.19 | $0.20 | $0.11 |
| m34 | lookup | 0.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.89 | $0.25 | $0.25 | $0.23 | $0.24 | $0.23 | $0.25 | $0.12 |
| m35 | single-how | 0.30 | 1.00 | 0.90 | 0.90 | 0.90 | 1.00 | 0.90 | 0.80 | $0.28 | $0.25 | $0.23 | $0.32 | $0.36 | $0.29 | $0.21 |
| m36 | lookup | 0.67 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | $0.21 | $0.34 | $0.17 | $0.22 | $0.28 | $0.21 | $0.13 |
| m37 | lookup | 0.56 | 1.00 | 1.00 | 0.89 | 0.89 | 1.00 | 1.00 | 0.89 | $0.21 | $0.24 | $0.19 | $0.23 | $0.29 | $0.26 | $0.14 |
| m38 | single-how | 0.36 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | $0.17 | $0.15 | $0.16 | $0.14 | $0.18 | $0.14 | $0.14 |
| m39 | single-how | 0.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | $0.17 | $0.20 | $0.20 | $0.19 | $0.21 | $0.23 | $0.11 |

## Clones + KB against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.00 [-0.02, +0.02], p = 0.869, n = 36
- Cost ratio: x1.01 [x0.96, x1.07], p = 0.711, n = 36
- Model time ratio: x0.92 [x0.88, x0.97], p = 0.002, n = 36

**Cross-repository tasks**

- Score difference: +0.00 [-0.02, +0.03], p = 0.955, n = 29
- Cost ratio: x1.01 [x0.95, x1.06], p = 0.824, n = 29
- Model time ratio: x0.93 [x0.88, x0.98], p = 0.012, n = 29

**Single-repository tasks**

- Score difference: -0.01 [-0.05, +0.02], p = 1.000, n = 7
- Cost ratio: x1.03 [x0.80, x1.32], p = 0.719, n = 7
- Model time ratio: x0.89 [x0.79, x1.01], p = 0.063, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.06 (20 cells with more than one trial).
- Per-task difference between the arms: SD 0.06 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.05; 32 tasks: 0.03; 48 tasks: 0.02.

## Nothing checked out: with the knowledge bases against without

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.01 [-0.03, +0.04], p = 0.694, n = 36
- Cost ratio: x1.01 [x0.96, x1.07], p = 0.662, n = 36
- Model time ratio: x1.00 [x0.96, x1.04], p = 0.981, n = 36
- Repositories fetched, difference: -0.1 [-0.2, +0.0], p = 0.501, n = 36

**Cross-repository tasks**

- Score difference: +0.00 [-0.04, +0.04], p = 0.891, n = 29
- Cost ratio: x0.98 [x0.92, x1.05], p = 0.621, n = 29
- Model time ratio: x1.00 [x0.95, x1.05], p = 0.929, n = 29
- Repositories fetched, difference: -0.1 [-0.3, +0.1], p = 0.501, n = 29

**Single-repository tasks**

- Score difference: +0.02 [-0.03, +0.08], p = 0.500, n = 7
- Cost ratio: x1.14 [x1.02, x1.27], p = 0.047, n = 7
- Model time ratio: x1.01 [x0.93, x1.09], p = 0.844, n = 7
- Repositories fetched, difference: +0.0 [+0.0, +0.0], p = 1.000, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.05 (20 cells with more than one trial).
- Per-task difference between the arms: SD 0.10 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.07; 32 tasks: 0.05; 48 tasks: 0.04.

## Nothing checked out but the knowledge bases, against every checkout in place

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.00 [-0.03, +0.03], p = 0.978, n = 36
- Cost ratio: x1.04 [x0.98, x1.11], p = 0.244, n = 36
- Model time ratio: x0.99 [x0.94, x1.03], p = 0.614, n = 36

**Cross-repository tasks**

- Score difference: +0.00 [-0.04, +0.04], p = 0.949, n = 29
- Cost ratio: x1.03 [x0.97, x1.10], p = 0.326, n = 29
- Model time ratio: x0.99 [x0.94, x1.04], p = 0.704, n = 29

**Single-repository tasks**

- Score difference: -0.01 [-0.03, +0.01], p = 1.000, n = 7
- Cost ratio: x1.08 [x0.81, x1.44], p = 0.594, n = 7
- Model time ratio: x0.98 [x0.84, x1.14], p = 0.766, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.04 (20 cells with more than one trial).
- Per-task difference between the arms: SD 0.10 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.07; 32 tasks: 0.05; 48 tasks: 0.04.

## Clones + KB, told to start with the wikis, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.01 [-0.04, +0.02], p = 0.407, n = 36
- Cost ratio: x0.96 [x0.91, x1.01], p = 0.130, n = 36
- Model time ratio: x0.89 [x0.85, x0.93], p = 0.000, n = 36

**Cross-repository tasks**

- Score difference: -0.01 [-0.04, +0.03], p = 0.586, n = 29
- Cost ratio: x0.96 [x0.90, x1.03], p = 0.264, n = 29
- Model time ratio: x0.88 [x0.83, x0.93], p = 0.000, n = 29

**Single-repository tasks**

- Score difference: -0.02 [-0.08, +0.03], p = 0.500, n = 7
- Cost ratio: x0.94 [x0.84, x1.04], p = 0.219, n = 7
- Model time ratio: x0.94 [x0.86, x1.02], p = 0.109, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.05 (10 cells with more than one trial).
- Per-task difference between the arms: SD 0.09 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## Nothing checked out: told to start with the wikis, against no knowledge bases

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.01 [-0.02, +0.04], p = 0.443, n = 36
- Cost ratio: x0.96 [x0.90, x1.02], p = 0.190, n = 36
- Model time ratio: x0.96 [x0.92, x1.00], p = 0.086, n = 36
- Repositories fetched, difference: -0.1 [-0.3, +0.0], p = 0.126, n = 36

**Cross-repository tasks**

- Score difference: +0.01 [-0.03, +0.05], p = 0.647, n = 29
- Cost ratio: x0.94 [x0.86, x1.02], p = 0.110, n = 29
- Model time ratio: x0.97 [x0.91, x1.02], p = 0.232, n = 29
- Repositories fetched, difference: -0.2 [-0.3, +0.0], p = 0.125, n = 29

**Single-repository tasks**

- Score difference: +0.02 [-0.02, +0.06], p = 0.500, n = 7
- Cost ratio: x1.04 [x0.96, x1.14], p = 0.297, n = 7
- Model time ratio: x0.93 [x0.90, x0.97], p = 0.031, n = 7
- Repositories fetched, difference: +0.0 [+0.0, +0.0], p = 1.000, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.06 (10 cells with more than one trial).
- Per-task difference between the arms: SD 0.09 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.07; 32 tasks: 0.04; 48 tasks: 0.04.

## The wikis and no code, against the checkouts and no wikis

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.22 [-0.30, -0.14], p = 0.000, n = 36
- Cost ratio: x0.67 [x0.61, x0.72], p = 0.000, n = 36
- Model time ratio: x0.69 [x0.65, x0.74], p = 0.000, n = 36

**Cross-repository tasks**

- Score difference: -0.25 [-0.36, -0.15], p = 0.000, n = 29
- Cost ratio: x0.68 [x0.62, x0.75], p = 0.000, n = 29
- Model time ratio: x0.69 [x0.64, x0.74], p = 0.000, n = 29

**Single-repository tasks**

- Score difference: -0.07 [-0.14, +0.00], p = 0.125, n = 7
- Cost ratio: x0.60 [x0.45, x0.80], p = 0.016, n = 7
- Model time ratio: x0.69 [x0.56, x0.85], p = 0.016, n = 7

**Noise**

- Score of the same task and arm, between trials: SD 0.05 (10 cells with more than one trial).
- Per-task difference between the arms: SD 0.25 over 36 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.19; 32 tasks: 0.12; 48 tasks: 0.10.

## Notes

- Task m01 scores 0.64 closed-book: the model largely knows the answer without the code.
- Task m03 scores 0.82 closed-book: the model largely knows the answer without the code.
- Task m04 scores 0.90 closed-book: the model largely knows the answer without the code.
- Task m19 scores 0.60 closed-book: the model largely knows the answer without the code.
- Task m24 scores 0.82 closed-book: the model largely knows the answer without the code.
- Task m27 scores 0.60 closed-book: the model largely knows the answer without the code.
- Task m30 scores 0.73 closed-book: the model largely knows the answer without the code.
- Task m31 scores 0.60 closed-book: the model largely knows the answer without the code.
- Task m36 scores 0.67 closed-book: the model largely knows the answer without the code.
- closed: the first model call read 1711 cached tokens on average, written by earlier runs.
- clones: the first model call read 4550 cached tokens on average, written by earlier runs.
- kb: the first model call read 6000 cached tokens on average, written by earlier runs.
- kb-told: the first model call read 5762 cached tokens on average, written by earlier runs.
- fetch: the first model call read 4553 cached tokens on average, written by earlier runs.
- fetch-kb: the first model call read 5998 cached tokens on average, written by earlier runs.
- fetch-kb-told: the first model call read 5908 cached tokens on average, written by earlier runs.
- kb-only: the first model call read 3400 cached tokens on average, written by earlier runs.
