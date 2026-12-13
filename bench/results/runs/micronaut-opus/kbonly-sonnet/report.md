# Benchmark micronaut-opus / kbonly-sonnet

92 runs over 46 tasks; 92 judged. Model: claude-sonnet-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| kb-only | 92 | 92 | 0.37 | 0.38 | 0.20 | 18% | 0.96 | 0.36 | $0.07 | $0.06 | 15 | 16 | 5.1 | 0.0 | 0.0 | 6.3 | 100% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | KB only | $ KB only |
| --- | --- | --- | --- |
| a01 | module-internal | 0.00 | $0.04 |
| a02 | module-internal | 0.00 | $0.04 |
| a03 | module-internal | 0.00 | $0.04 |
| a04 | module-internal | 0.00 | $0.07 |
| a07 | module-internal | 0.00 | $0.04 |
| a08 | module-internal | 0.00 | $0.02 |
| a11 | module-deps | 0.05 | $0.05 |
| a13 | where-change | 0.17 | $0.05 |
| b01 | module-internal | 0.00 | $0.05 |
| b03 | module-internal | 0.25 | $0.05 |
| b04 | module-internal | 0.10 | $0.06 |
| b08 | module-internal | 0.00 | $0.05 |
| b10 | module-deps | 0.40 | $0.11 |
| b11 | module-deps | 0.60 | $0.09 |
| b12 | module-deps | 0.00 | $0.07 |
| b13 | where-change | 0.00 | $0.06 |
| b15 | where-change | 0.10 | $0.05 |
| c01 | module-internal | 0.00 | $0.04 |
| c03 | where-change | 0.05 | $0.04 |
| c04 | module-internal | 0.70 | $0.05 |
| c05 | module-deps | 0.55 | $0.05 |
| c08 | module-deps | 0.80 | $0.12 |
| c11 | module-deps | 0.77 | $0.10 |
| c12 | where-change | 0.36 | $0.05 |
| c14 | module-deps | 0.68 | $0.08 |
| d01 | extension-contract | 0.35 | $0.07 |
| d03 | extension-contract | 0.10 | $0.07 |
| d04 | extension-contract | 0.30 | $0.07 |
| d05 | extension-contract | 0.60 | $0.07 |
| d07 | extension-contract | 0.75 | $0.06 |
| d08 | extension-contract | 0.50 | $0.09 |
| d09 | impact | 0.00 | $0.07 |
| d11 | impact | 0.25 | $0.09 |
| d14 | cross-flow | 0.80 | $0.13 |
| d15 | cross-flow | 0.73 | $0.10 |
| e01 | extension-contract | 0.40 | $0.07 |
| e05 | extension-contract | 0.20 | $0.13 |
| e09 | impact | 0.33 | $0.10 |
| e12 | impact | 0.17 | $0.10 |
| f01 | single-how | 0.35 | $0.05 |
| f02 | single-how | 0.75 | $0.05 |
| f04 | single-how | 0.90 | $0.07 |
| f05 | single-how | 1.00 | $0.04 |
| f07 | single-how | 0.90 | $0.04 |
| f09 | lookup | 0.89 | $0.03 |
| f14 | extension-contract | 1.00 | $0.10 |

## Notes

- kb-only: 71 answers named the wiki or its server; the words were replaced before judging.
- kb-only: the first model call read 5602 cached tokens on average, written by earlier runs.
