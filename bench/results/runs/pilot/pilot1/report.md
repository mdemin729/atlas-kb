# Benchmark pilot / pilot1

45 runs over 9 tasks; 45 judged. Model: claude-fable-5-2. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| closed | 9 | 9 | 0.79 | 0.81 | 0.56 | 78% | 0.98 | 0.70 | $0.18 | $0.17 | 37 | 37 | 1.0 | 0.0 | 0.0 | 0.0 | 0% |
| clones | 18 | 18 | 0.94 | 0.95 | 0.11 | 89% | 0.96 | 0.91 | $0.39 | $0.42 | 30 | 30 | 4.3 | 11.8 | 0.0 | 0.0 | 0% |
| kb | 18 | 18 | 0.97 | 0.97 | 0.00 | 100% | 0.97 | 0.90 | $0.38 | $0.38 | 30 | 30 | 4.8 | 12.3 | 0.0 | 0.1 | 11% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | Closed-book | Clones | Clones + KB | $ Clones | $ Clones + KB |
| --- | --- | --- | --- | --- | --- | --- |
| p01 | lookup | 1.00 | 1.00 | 1.00 | $0.14 | $0.15 |
| p02 | lookup | 0.00 | 1.00 | 1.00 | $0.40 | $0.33 |
| p03 | single-how | 0.90 | 0.90 | 0.95 | $0.25 | $0.24 |
| p04 | cross-flow | 0.90 | 1.00 | 1.00 | $0.44 | $0.46 |
| p05 | cross-flow | 1.00 | 1.00 | 1.00 | $0.39 | $0.40 |
| p06 | cross-flow | 1.00 | 0.94 | 0.89 | $0.30 | $0.32 |
| p07 | impact | 0.73 | 0.81 | 0.95 | $0.50 | $0.52 |
| p08 | impact | 0.70 | 0.95 | 1.00 | $0.49 | $0.47 |
| p09 | impact | 0.89 | 0.83 | 0.94 | $0.60 | $0.54 |

## Clones + KB against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.03 [-0.01, +0.08], p = 0.250, n = 9
- Cost ratio: x0.98 [x0.92, x1.05], p = 0.527, n = 9
- Model time ratio: x0.99 [x0.92, x1.07], p = 0.840, n = 9

**Cross-repository tasks**

- Score difference: +0.04 [-0.04, +0.12], p = 0.375, n = 6
- Cost ratio: x1.00 [x0.93, x1.07], p = 0.969, n = 6
- Model time ratio: x1.00 [x0.89, x1.13], p = 0.906, n = 6

**Single-repository tasks**

- Score difference: +0.02 [-0.06, +0.09], p = 1.000, n = 3
- Cost ratio: x0.94 [x0.69, x1.30], p = 0.750, n = 3
- Model time ratio: x0.97 [x0.86, x1.09], p = 0.500, n = 3

**Noise**

- Score of the same task and arm, between trials: SD 0.04 (18 cells with more than one trial).
- Per-task difference between the arms: SD 0.06 over 9 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.05; 32 tasks: 0.03; 48 tasks: 0.03.

## Notes

- Task p01 scores 1.00 closed-book: the model largely knows the answer without the code.
- Task p03 scores 0.90 closed-book: the model largely knows the answer without the code.
- Task p04 scores 0.90 closed-book: the model largely knows the answer without the code.
- Task p05 scores 1.00 closed-book: the model largely knows the answer without the code.
- Task p06 scores 1.00 closed-book: the model largely knows the answer without the code.
- Task p07 scores 0.73 closed-book: the model largely knows the answer without the code.
- Task p08 scores 0.70 closed-book: the model largely knows the answer without the code.
- Task p09 scores 0.89 closed-book: the model largely knows the answer without the code.
- closed: the first model call read 2800 cached tokens on average, written by earlier runs.
- clones: the first model call read 6104 cached tokens on average, written by earlier runs.
- kb: the first model call read 7512 cached tokens on average, written by earlier runs.
