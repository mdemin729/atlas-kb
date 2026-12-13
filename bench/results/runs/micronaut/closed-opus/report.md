# Benchmark micronaut / closed-opus

90 runs over 90 tasks; 90 judged. Model: claude-opus-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| closed | 90 | 90 | 0.40 | 0.50 | 1.14 | 20% | 0.91 | 0.49 | $0.08 | $0.08 | 27 | 27 | 1.0 | 0.0 | 0.0 | 0.0 | 0% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | Closed-book |
| --- | --- | --- |
| a01 | module-internal | 0.00 |
| a02 | module-internal | 0.00 |
| a03 | module-internal | 0.00 |
| a04 | module-internal | 0.00 |
| a05 | module-internal | 0.70 |
| a06 | module-internal | 0.70 |
| a07 | module-internal | 0.20 |
| a08 | module-internal | 0.00 |
| a09 | module-deps | 0.90 |
| a10 | module-deps | 0.80 |
| a11 | module-deps | 0.00 |
| a12 | module-deps | 0.80 |
| a13 | where-change | 0.44 |
| a14 | where-change | 0.50 |
| a15 | where-change | 0.70 |
| b01 | module-internal | 0.18 |
| b02 | module-internal | 0.73 |
| b03 | module-internal | 0.40 |
| b04 | module-internal | 0.40 |
| b05 | module-internal | 0.00 |
| b06 | module-internal | 0.50 |
| b07 | module-internal | 0.90 |
| b08 | module-internal | 0.00 |
| b09 | module-deps | 0.50 |
| b10 | module-deps | 0.40 |
| b11 | module-deps | 0.40 |
| b12 | module-deps | 0.10 |
| b13 | where-change | 0.00 |
| b14 | where-change | 0.70 |
| b15 | where-change | 0.40 |
| c01 | module-internal | 0.00 |
| c02 | module-deps | 0.10 |
| c03 | where-change | 0.00 |
| c04 | module-internal | 0.30 |
| c05 | module-deps | 0.00 |
| c06 | where-change | 0.90 |
| c07 | module-internal | 0.73 |
| c08 | module-deps | 0.10 |
| c09 | where-change | 0.60 |
| c10 | module-internal | 0.55 |
| c11 | module-deps | 0.09 |
| c12 | where-change | 0.18 |
| c13 | module-internal | 0.82 |
| c14 | module-deps | 0.27 |
| c15 | where-change | 0.50 |
| d01 | extension-contract | 0.00 |
| d02 | extension-contract | 0.55 |
| d03 | extension-contract | 0.30 |
| d04 | extension-contract | 0.20 |
| d05 | extension-contract | 0.40 |
| d06 | extension-contract | 0.80 |
| d07 | extension-contract | 0.00 |
| d08 | extension-contract | 0.30 |
| d09 | impact | 0.00 |
| d10 | impact | 0.89 |
| d11 | impact | 0.00 |
| d12 | impact | 0.80 |
| d13 | cross-flow | 0.64 |
| d14 | cross-flow | 0.00 |
| d15 | cross-flow | 0.18 |
| e01 | extension-contract | 0.40 |
| e02 | extension-contract | 0.11 |
| e03 | extension-contract | 0.70 |
| e04 | extension-contract | 0.20 |
| e05 | extension-contract | 0.20 |
| e06 | extension-contract | 0.40 |
| e07 | extension-contract | 1.00 |
| e08 | extension-contract | 0.90 |
| e09 | impact | 0.33 |
| e10 | impact | 0.89 |
| e11 | impact | 0.56 |
| e12 | impact | 0.11 |
| e13 | cross-flow | 0.60 |
| e14 | cross-flow | 0.90 |
| e15 | cross-flow | 0.60 |
| f01 | single-how | 0.00 |
| f02 | single-how | 0.00 |
| f03 | single-how | 0.40 |
| f04 | single-how | 0.20 |
| f05 | single-how | 0.18 |
| f06 | single-how | 0.80 |
| f07 | single-how | 0.10 |
| f08 | single-how | 1.00 |
| f09 | lookup | 0.00 |
| f10 | lookup | 0.54 |
| f11 | lookup | 0.78 |
| f12 | extension-contract | 0.70 |
| f13 | extension-contract | 0.90 |
| f14 | extension-contract | 0.40 |
| f15 | extension-contract | 0.90 |

## Notes

- Task a05 scores 0.70 closed-book: the model largely knows the answer without the code.
- Task a06 scores 0.70 closed-book: the model largely knows the answer without the code.
- Task a09 scores 0.90 closed-book: the model largely knows the answer without the code.
- Task a10 scores 0.80 closed-book: the model largely knows the answer without the code.
- Task a12 scores 0.80 closed-book: the model largely knows the answer without the code.
- Task a15 scores 0.70 closed-book: the model largely knows the answer without the code.
- Task b02 scores 0.73 closed-book: the model largely knows the answer without the code.
- Task b07 scores 0.90 closed-book: the model largely knows the answer without the code.
- Task b14 scores 0.70 closed-book: the model largely knows the answer without the code.
- Task c06 scores 0.90 closed-book: the model largely knows the answer without the code.
- Task c07 scores 0.73 closed-book: the model largely knows the answer without the code.
- Task c09 scores 0.60 closed-book: the model largely knows the answer without the code.
- Task c13 scores 0.82 closed-book: the model largely knows the answer without the code.
- Task d06 scores 0.80 closed-book: the model largely knows the answer without the code.
- Task d10 scores 0.89 closed-book: the model largely knows the answer without the code.
- Task d12 scores 0.80 closed-book: the model largely knows the answer without the code.
- Task d13 scores 0.64 closed-book: the model largely knows the answer without the code.
- Task e03 scores 0.70 closed-book: the model largely knows the answer without the code.
- Task e07 scores 1.00 closed-book: the model largely knows the answer without the code.
- Task e08 scores 0.90 closed-book: the model largely knows the answer without the code.
- Task e10 scores 0.89 closed-book: the model largely knows the answer without the code.
- Task e13 scores 0.60 closed-book: the model largely knows the answer without the code.
- Task e14 scores 0.90 closed-book: the model largely knows the answer without the code.
- Task e15 scores 0.60 closed-book: the model largely knows the answer without the code.
- Task f06 scores 0.80 closed-book: the model largely knows the answer without the code.
- Task f08 scores 1.00 closed-book: the model largely knows the answer without the code.
- Task f11 scores 0.78 closed-book: the model largely knows the answer without the code.
- Task f12 scores 0.70 closed-book: the model largely knows the answer without the code.
- Task f13 scores 0.90 closed-book: the model largely knows the answer without the code.
- Task f15 scores 0.90 closed-book: the model largely knows the answer without the code.
- closed: 2 answers named the wiki or its server; the words were replaced before judging.
- closed: the first model call read 1711 cached tokens on average, written by earlier runs.
