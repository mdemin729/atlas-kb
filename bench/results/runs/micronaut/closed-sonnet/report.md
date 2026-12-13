# Benchmark micronaut / closed-sonnet

90 runs over 90 tasks; 90 judged. Model: claude-sonnet-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| closed | 90 | 90 | 0.25 | 0.32 | 0.91 | 4% | 0.98 | 0.16 | $0.03 | $0.03 | 13 | 13 | 1.0 | 0.0 | 0.0 | 0.0 | 0% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | Closed-book |
| --- | --- | --- |
| a01 | module-internal | 0.00 |
| a02 | module-internal | 0.00 |
| a03 | module-internal | 0.09 |
| a04 | module-internal | 0.00 |
| a05 | module-internal | 0.50 |
| a06 | module-internal | 0.50 |
| a07 | module-internal | 0.30 |
| a08 | module-internal | 0.00 |
| a09 | module-deps | 0.70 |
| a10 | module-deps | 0.40 |
| a11 | module-deps | 0.10 |
| a12 | module-deps | 0.30 |
| a13 | where-change | 0.22 |
| a14 | where-change | 0.20 |
| a15 | where-change | 0.30 |
| b01 | module-internal | 0.18 |
| b02 | module-internal | 0.27 |
| b03 | module-internal | 0.30 |
| b04 | module-internal | 0.10 |
| b05 | module-internal | 0.60 |
| b06 | module-internal | 0.20 |
| b07 | module-internal | 0.00 |
| b08 | module-internal | 0.20 |
| b09 | module-deps | 0.40 |
| b10 | module-deps | 0.20 |
| b11 | module-deps | 0.00 |
| b12 | module-deps | 0.00 |
| b13 | where-change | 0.00 |
| b14 | where-change | 0.40 |
| b15 | where-change | 0.40 |
| c01 | module-internal | 0.00 |
| c02 | module-deps | 0.50 |
| c03 | where-change | 0.00 |
| c04 | module-internal | 0.00 |
| c05 | module-deps | 0.00 |
| c06 | where-change | 0.80 |
| c07 | module-internal | 0.18 |
| c08 | module-deps | 0.10 |
| c09 | where-change | 0.20 |
| c10 | module-internal | 0.64 |
| c11 | module-deps | 0.18 |
| c12 | where-change | 0.18 |
| c13 | module-internal | 0.55 |
| c14 | module-deps | 0.45 |
| c15 | where-change | 0.10 |
| d01 | extension-contract | 0.00 |
| d02 | extension-contract | 0.09 |
| d03 | extension-contract | 0.00 |
| d04 | extension-contract | 0.00 |
| d05 | extension-contract | 0.10 |
| d06 | extension-contract | 0.20 |
| d07 | extension-contract | 0.00 |
| d08 | extension-contract | 0.30 |
| d09 | impact | 0.00 |
| d10 | impact | 0.67 |
| d11 | impact | 0.00 |
| d12 | impact | 0.50 |
| d13 | cross-flow | 0.64 |
| d14 | cross-flow | 0.00 |
| d15 | cross-flow | 0.00 |
| e01 | extension-contract | 0.30 |
| e02 | extension-contract | 0.56 |
| e03 | extension-contract | 0.50 |
| e04 | extension-contract | 0.50 |
| e05 | extension-contract | 0.10 |
| e06 | extension-contract | 0.80 |
| e07 | extension-contract | 0.60 |
| e08 | extension-contract | 0.50 |
| e09 | impact | 0.00 |
| e10 | impact | 0.67 |
| e11 | impact | 0.11 |
| e12 | impact | 0.00 |
| e13 | cross-flow | 0.20 |
| e14 | cross-flow | 0.30 |
| e15 | cross-flow | 0.60 |
| f01 | single-how | 0.00 |
| f02 | single-how | 0.00 |
| f03 | single-how | 0.60 |
| f04 | single-how | 0.00 |
| f05 | single-how | 0.00 |
| f06 | single-how | 0.40 |
| f07 | single-how | 0.40 |
| f08 | single-how | 0.60 |
| f09 | lookup | 0.00 |
| f10 | lookup | 0.21 |
| f11 | lookup | 0.44 |
| f12 | extension-contract | 0.00 |
| f13 | extension-contract | 0.70 |
| f14 | extension-contract | 0.30 |
| f15 | extension-contract | 0.30 |

## Notes

- Task a09 scores 0.70 closed-book: the model largely knows the answer without the code.
- Task b05 scores 0.60 closed-book: the model largely knows the answer without the code.
- Task c06 scores 0.80 closed-book: the model largely knows the answer without the code.
- Task c10 scores 0.64 closed-book: the model largely knows the answer without the code.
- Task d10 scores 0.67 closed-book: the model largely knows the answer without the code.
- Task d13 scores 0.64 closed-book: the model largely knows the answer without the code.
- Task e06 scores 0.80 closed-book: the model largely knows the answer without the code.
- Task e07 scores 0.60 closed-book: the model largely knows the answer without the code.
- Task e10 scores 0.67 closed-book: the model largely knows the answer without the code.
- Task e15 scores 0.60 closed-book: the model largely knows the answer without the code.
- Task f03 scores 0.60 closed-book: the model largely knows the answer without the code.
- Task f08 scores 0.60 closed-book: the model largely knows the answer without the code.
- Task f13 scores 0.70 closed-book: the model largely knows the answer without the code.
- closed: 2 answers named the wiki or its server; the words were replaced before judging.
- closed: the first model call read 1635 cached tokens on average, written by earlier runs.
