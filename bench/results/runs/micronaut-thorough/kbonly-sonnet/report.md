# Benchmark micronaut-thorough / kbonly-sonnet

92 runs over 46 tasks; 92 judged. Model: claude-sonnet-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| kb-only | 92 | 92 | 0.28 | 0.29 | 0.18 | 15% | 0.96 | 0.29 | $0.06 | $0.05 | 15 | 15 | 5.1 | 0.1 | 0.0 | 6.3 | 100% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | KB only | $ KB only |
| --- | --- | --- | --- |
| a01 | module-internal | 0.00 | $0.04 |
| a02 | module-internal | 0.00 | $0.04 |
| a03 | module-internal | 0.00 | $0.02 |
| a04 | module-internal | 0.00 | $0.06 |
| a07 | module-internal | 0.00 | $0.03 |
| a08 | module-internal | 0.00 | $0.03 |
| a11 | module-deps | 0.05 | $0.04 |
| a13 | where-change | 0.00 | $0.08 |
| b01 | module-internal | 0.68 | $0.04 |
| b03 | module-internal | 0.15 | $0.05 |
| b04 | module-internal | 0.10 | $0.08 |
| b08 | module-internal | 0.10 | $0.06 |
| b10 | module-deps | 0.65 | $0.08 |
| b11 | module-deps | 0.65 | $0.08 |
| b12 | module-deps | 0.00 | $0.05 |
| b13 | where-change | 0.10 | $0.07 |
| b15 | where-change | 0.10 | $0.04 |
| c01 | module-internal | 0.00 | $0.04 |
| c03 | where-change | 0.00 | $0.05 |
| c04 | module-internal | 1.00 | $0.04 |
| c05 | module-deps | 0.45 | $0.05 |
| c08 | module-deps | 0.90 | $0.10 |
| c11 | module-deps | 0.73 | $0.07 |
| c12 | where-change | 0.36 | $0.05 |
| c14 | module-deps | 0.59 | $0.08 |
| d01 | extension-contract | 0.00 | $0.05 |
| d03 | extension-contract | 0.30 | $0.05 |
| d04 | extension-contract | 0.00 | $0.08 |
| d05 | extension-contract | 0.40 | $0.05 |
| d07 | extension-contract | 0.70 | $0.06 |
| d08 | extension-contract | 0.10 | $0.06 |
| d09 | impact | 0.20 | $0.05 |
| d11 | impact | 0.20 | $0.11 |
| d14 | cross-flow | 0.00 | $0.08 |
| d15 | cross-flow | 0.50 | $0.10 |
| e01 | extension-contract | 0.10 | $0.09 |
| e05 | extension-contract | 0.00 | $0.09 |
| e09 | impact | 0.28 | $0.09 |
| e12 | impact | 0.00 | $0.07 |
| f01 | single-how | 0.20 | $0.03 |
| f02 | single-how | 0.40 | $0.05 |
| f04 | single-how | 0.10 | $0.04 |
| f05 | single-how | 1.00 | $0.04 |
| f07 | single-how | 0.70 | $0.05 |
| f09 | lookup | 0.44 | $0.04 |
| f14 | extension-contract | 0.60 | $0.11 |

## Notes

- kb-only: 73 answers named the wiki or its server; the words were replaced before judging.
- kb-only: the first model call read 5427 cached tokens on average, written by earlier runs.
