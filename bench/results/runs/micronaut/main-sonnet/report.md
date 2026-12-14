# Benchmark micronaut / main-sonnet

1196 runs over 46 tasks; 1196 judged. Model: claude-sonnet-5-5. Claude Code 2.1.322.

## Arms

| Arm | Runs | Ended ok | Score | Recall | False claims | Correct | Repo F1 | File recall | Cost mean | Cost median | API s | Wall s | Model calls | File tool calls | Repos fetched | KB calls | Used KB | Graph calls | Used graph |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| clones | 92 | 92 | 0.85 | 0.86 | 0.14 | 83% | 1.00 | 0.76 | $0.11 | $0.11 | 25 | 26 | 5.8 | 11.6 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| kb | 92 | 92 | 0.84 | 0.86 | 0.17 | 80% | 0.99 | 0.74 | $0.11 | $0.10 | 24 | 25 | 5.9 | 10.8 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| kb-told | 92 | 92 | 0.84 | 0.86 | 0.14 | 83% | 0.99 | 0.75 | $0.11 | $0.10 | 24 | 25 | 5.9 | 10.9 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| kb-only | 92 | 92 | 0.18 | 0.18 | 0.12 | 10% | 0.97 | 0.22 | $0.06 | $0.05 | 14 | 15 | 5.1 | 0.0 | 0.0 | 6.1 | 100% | 0.0 | 0% |
| kb-code | 92 | 92 | 0.84 | 0.86 | 0.13 | 78% | 1.00 | 0.74 | $0.12 | $0.11 | 24 | 29 | 6.4 | 0.0 | 0.0 | 0.1 | 2% | 0.0 | 0% |
| graph | 92 | 92 | 0.86 | 0.86 | 0.05 | 85% | 0.99 | 0.74 | $0.11 | $0.11 | 25 | 46 | 5.9 | 11.2 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| graph-told | 92 | 92 | 0.85 | 0.86 | 0.13 | 82% | 0.99 | 0.74 | $0.11 | $0.10 | 24 | 45 | 5.8 | 10.9 | 0.0 | 0.0 | 0% | 0.0 | 0% |
| graph-only | 92 | 92 | 0.18 | 0.19 | 0.21 | 3% | 0.93 | 0.55 | $0.11 | $0.10 | 18 | 48 | 4.9 | 0.0 | 0.0 | 0.0 | 0% | 8.0 | 100% |
| graph-code | 92 | 92 | 0.85 | 0.87 | 0.15 | 83% | 1.00 | 0.73 | $0.12 | $0.11 | 24 | 49 | 6.5 | 0.0 | 0.0 | 0.0 | 0% | 0.0 | 1% |
| kb-graph-only | 92 | 92 | 0.29 | 0.31 | 0.22 | 17% | 0.96 | 0.57 | $0.11 | $0.10 | 19 | 49 | 6.2 | 0.0 | 0.0 | 4.4 | 100% | 4.9 | 88% |
| graph-installed | 92 | 92 | 0.84 | 0.86 | 0.15 | 82% | 0.99 | 0.75 | $0.11 | $0.10 | 24 | 31 | 5.5 | 10.4 | 0.0 | 0.0 | 0% | 0.2 | 22% |
| graph-installed-strict | 92 | 92 | 0.84 | 0.85 | 0.15 | 78% | 1.00 | 0.76 | $0.12 | $0.11 | 26 | 47 | 6.7 | 11.2 | 0.0 | 0.0 | 0% | 0.9 | 87% |
| graph-installed-only | 92 | 92 | 0.14 | 0.15 | 0.26 | 2% | 0.94 | 0.52 | $0.13 | $0.12 | 22 | 162 | 7.0 | 2.7 | 0.0 | 0.0 | 0% | 10.7 | 100% |

## Tasks

Score per arm, then cost per arm.

| Task | Category | Clones | Clones + KB | Clones + KB, told | KB only | KB + code over MCP | Clones + graph | Clones + graph, told | Graph only | KB + code over MCP + graph | KB + graph, no code | Clones + Graphify installed | Clones + Graphify installed, strict | Graphify installed, no code | $ Clones | $ Clones + KB | $ Clones + KB, told | $ KB only | $ KB + code over MCP | $ Clones + graph | $ Clones + graph, told | $ Graph only | $ KB + code over MCP + graph | $ KB + graph, no code | $ Clones + Graphify installed | $ Clones + Graphify installed, strict | $ Graphify installed, no code |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a01 | module-internal | 0.90 | 0.90 | 0.90 | 0.00 | 0.90 | 0.90 | 0.90 | 0.00 | 0.90 | 0.00 | 0.90 | 0.90 | 0.00 | $0.13 | $0.13 | $0.13 | $0.04 | $0.16 | $0.15 | $0.14 | $0.06 | $0.16 | $0.12 | $0.15 | $0.15 | $0.11 |
| a02 | module-internal | 1.00 | 1.00 | 1.00 | 0.00 | 1.00 | 1.00 | 1.00 | 0.00 | 1.00 | 0.10 | 1.00 | 1.00 | 0.20 | $0.09 | $0.10 | $0.08 | $0.04 | $0.10 | $0.08 | $0.08 | $0.10 | $0.09 | $0.15 | $0.11 | $0.11 | $0.15 |
| a03 | module-internal | 0.91 | 0.95 | 0.91 | 0.00 | 0.95 | 0.91 | 0.91 | 0.00 | 0.91 | 0.00 | 0.91 | 0.91 | 0.00 | $0.06 | $0.07 | $0.07 | $0.04 | $0.08 | $0.06 | $0.06 | $0.22 | $0.08 | $0.13 | $0.07 | $0.07 | $0.07 |
| a04 | module-internal | 0.83 | 1.00 | 1.00 | 0.00 | 1.00 | 1.00 | 1.00 | 0.11 | 0.83 | 0.11 | 1.00 | 1.00 | 0.06 | $0.12 | $0.11 | $0.12 | $0.05 | $0.12 | $0.12 | $0.11 | $0.10 | $0.12 | $0.07 | $0.12 | $0.13 | $0.10 |
| a07 | module-internal | 1.00 | 1.00 | 1.00 | 0.00 | 1.00 | 1.00 | 1.00 | 0.20 | 1.00 | 0.00 | 1.00 | 1.00 | 0.00 | $0.07 | $0.07 | $0.07 | $0.04 | $0.07 | $0.07 | $0.07 | $0.11 | $0.09 | $0.06 | $0.07 | $0.09 | $0.08 |
| a08 | module-internal | 0.95 | 0.95 | 1.00 | 0.00 | 0.95 | 1.00 | 0.90 | 0.00 | 1.00 | 0.00 | 1.00 | 0.90 | 0.00 | $0.05 | $0.05 | $0.05 | $0.04 | $0.05 | $0.06 | $0.05 | $0.06 | $0.06 | $0.05 | $0.05 | $0.06 | $0.09 |
| a11 | module-deps | 0.85 | 0.85 | 0.90 | 0.00 | 0.75 | 0.80 | 0.90 | 0.00 | 0.80 | 0.00 | 0.80 | 0.75 | 0.00 | $0.09 | $0.09 | $0.15 | $0.04 | $0.09 | $0.09 | $0.09 | $0.09 | $0.11 | $0.08 | $0.09 | $0.11 | $0.17 |
| a13 | where-change | 0.89 | 0.89 | 0.94 | 0.00 | 0.89 | 0.89 | 0.89 | 0.78 | 0.89 | 0.56 | 0.89 | 0.89 | 0.89 | $0.06 | $0.08 | $0.07 | $0.04 | $0.09 | $0.08 | $0.07 | $0.12 | $0.09 | $0.10 | $0.08 | $0.10 | $0.13 |
| b01 | module-internal | 0.95 | 0.91 | 0.91 | 0.00 | 0.95 | 0.86 | 0.86 | 0.09 | 0.91 | 0.00 | 0.82 | 0.86 | 0.27 | $0.09 | $0.08 | $0.09 | $0.03 | $0.09 | $0.08 | $0.08 | $0.10 | $0.09 | $0.07 | $0.07 | $0.08 | $0.06 |
| b03 | module-internal | 0.95 | 0.95 | 0.90 | 0.00 | 1.00 | 0.90 | 0.90 | 0.00 | 0.95 | 0.00 | 0.90 | 0.95 | 0.00 | $0.08 | $0.09 | $0.08 | $0.05 | $0.08 | $0.08 | $0.08 | $0.15 | $0.09 | $0.11 | $0.10 | $0.12 | $0.12 |
| b04 | module-internal | 0.95 | 0.90 | 0.80 | 0.00 | 0.85 | 0.80 | 0.85 | 0.20 | 0.90 | 0.20 | 0.75 | 0.80 | 0.00 | $0.13 | $0.14 | $0.13 | $0.04 | $0.13 | $0.16 | $0.13 | $0.09 | $0.15 | $0.13 | $0.12 | $0.13 | $0.07 |
| b08 | module-internal | 0.90 | 0.90 | 0.85 | 0.00 | 0.90 | 0.85 | 0.90 | 0.00 | 0.90 | 0.05 | 0.85 | 0.90 | 0.00 | $0.09 | $0.09 | $0.09 | $0.04 | $0.09 | $0.09 | $0.08 | $0.06 | $0.11 | $0.09 | $0.10 | $0.10 | $0.07 |
| b10 | module-deps | 0.75 | 0.70 | 0.65 | 0.20 | 0.75 | 0.70 | 0.55 | 0.15 | 0.85 | 0.10 | 0.80 | 0.65 | 0.30 | $0.15 | $0.15 | $0.14 | $0.09 | $0.11 | $0.12 | $0.14 | $0.14 | $0.10 | $0.09 | $0.12 | $0.18 | $0.19 |
| b11 | module-deps | 0.60 | 0.50 | 0.55 | 0.20 | 0.60 | 0.70 | 0.65 | 0.20 | 0.70 | 0.20 | 0.60 | 0.75 | 0.00 | $0.18 | $0.17 | $0.18 | $0.06 | $0.12 | $0.20 | $0.21 | $0.19 | $0.15 | $0.09 | $0.17 | $0.15 | $0.27 |
| b12 | module-deps | 0.80 | 0.65 | 0.65 | 0.00 | 0.75 | 0.60 | 0.70 | 0.20 | 0.70 | 0.35 | 0.75 | 0.65 | 0.20 | $0.13 | $0.11 | $0.11 | $0.06 | $0.13 | $0.11 | $0.13 | $0.12 | $0.13 | $0.13 | $0.14 | $0.13 | $0.19 |
| b13 | where-change | 0.85 | 0.90 | 0.90 | 0.00 | 0.90 | 0.90 | 0.85 | 0.50 | 0.90 | 0.50 | 0.90 | 0.85 | 0.45 | $0.13 | $0.12 | $0.14 | $0.04 | $0.13 | $0.11 | $0.13 | $0.06 | $0.14 | $0.12 | $0.10 | $0.12 | $0.11 |
| b15 | where-change | 0.60 | 0.60 | 0.60 | 0.00 | 0.60 | 0.60 | 0.60 | 0.30 | 0.60 | 0.40 | 0.65 | 0.60 | 0.40 | $0.08 | $0.07 | $0.07 | $0.05 | $0.08 | $0.07 | $0.07 | $0.17 | $0.07 | $0.13 | $0.07 | $0.08 | $0.11 |
| c01 | module-internal | 0.82 | 0.82 | 0.86 | 0.00 | 0.82 | 0.86 | 0.82 | 0.00 | 0.82 | 0.00 | 0.82 | 0.82 | 0.00 | $0.13 | $0.14 | $0.14 | $0.05 | $0.16 | $0.12 | $0.14 | $0.08 | $0.15 | $0.11 | $0.14 | $0.17 | $0.07 |
| c03 | where-change | 0.80 | 0.80 | 0.85 | 0.00 | 0.80 | 0.80 | 0.85 | 0.05 | 0.75 | 0.20 | 0.45 | 0.75 | 0.10 | $0.15 | $0.14 | $0.16 | $0.05 | $0.17 | $0.14 | $0.15 | $0.06 | $0.15 | $0.22 | $0.17 | $0.16 | $0.13 |
| c04 | module-internal | 0.85 | 0.95 | 1.00 | 0.00 | 0.95 | 1.00 | 1.00 | 0.00 | 1.00 | 0.00 | 0.90 | 0.90 | 0.00 | $0.17 | $0.17 | $0.18 | $0.04 | $0.16 | $0.17 | $0.16 | $0.10 | $0.16 | $0.07 | $0.16 | $0.18 | $0.13 |
| c05 | module-deps | 1.00 | 0.80 | 0.90 | 0.30 | 0.85 | 0.95 | 0.90 | 0.30 | 1.00 | 0.30 | 1.00 | 1.00 | 0.50 | $0.08 | $0.07 | $0.08 | $0.04 | $0.07 | $0.08 | $0.08 | $0.07 | $0.08 | $0.03 | $0.08 | $0.08 | $0.23 |
| c08 | module-deps | 0.95 | 1.00 | 1.00 | 0.80 | 1.00 | 0.85 | 0.90 | 0.40 | 0.95 | 0.80 | 0.85 | 0.95 | 0.00 | $0.14 | $0.13 | $0.13 | $0.09 | $0.12 | $0.11 | $0.13 | $0.05 | $0.12 | $0.08 | $0.11 | $0.16 | $0.08 |
| c11 | module-deps | 0.77 | 0.77 | 0.73 | 0.82 | 0.82 | 0.82 | 0.82 | 0.45 | 0.77 | 0.86 | 0.91 | 0.91 | 0.27 | $0.06 | $0.08 | $0.07 | $0.10 | $0.07 | $0.07 | $0.09 | $0.15 | $0.08 | $0.12 | $0.09 | $0.13 | $0.31 |
| c12 | where-change | 0.73 | 0.77 | 0.77 | 0.27 | 0.77 | 0.73 | 0.82 | 0.32 | 0.77 | 0.27 | 0.77 | 0.77 | 0.27 | $0.15 | $0.14 | $0.08 | $0.05 | $0.12 | $0.11 | $0.10 | $0.12 | $0.09 | $0.14 | $0.10 | $0.17 | $0.16 |
| c14 | module-deps | 0.68 | 0.86 | 0.77 | 0.59 | 0.68 | 0.82 | 0.73 | 0.09 | 0.68 | 0.73 | 0.68 | 0.73 | 0.00 | $0.13 | $0.10 | $0.13 | $0.08 | $0.12 | $0.15 | $0.09 | $0.11 | $0.10 | $0.07 | $0.09 | $0.12 | $0.32 |
| d01 | extension-contract | 1.00 | 0.90 | 0.85 | 0.00 | 0.90 | 0.85 | 1.00 | 0.50 | 0.90 | 0.30 | 0.90 | 0.70 | 0.40 | $0.10 | $0.09 | $0.08 | $0.06 | $0.10 | $0.12 | $0.10 | $0.13 | $0.12 | $0.08 | $0.09 | $0.10 | $0.10 |
| d03 | extension-contract | 0.75 | 0.65 | 0.80 | 0.00 | 0.80 | 0.80 | 0.80 | 0.00 | 0.90 | 0.50 | 0.85 | 0.75 | 0.00 | $0.07 | $0.09 | $0.06 | $0.06 | $0.08 | $0.07 | $0.07 | $0.06 | $0.09 | $0.11 | $0.07 | $0.09 | $0.08 |
| d04 | extension-contract | 0.60 | 0.65 | 0.70 | 0.00 | 0.60 | 0.70 | 0.70 | 0.20 | 0.60 | 0.00 | 0.70 | 0.65 | 0.20 | $0.12 | $0.12 | $0.11 | $0.06 | $0.12 | $0.12 | $0.12 | $0.08 | $0.13 | $0.10 | $0.10 | $0.11 | $0.17 |
| d05 | extension-contract | 1.00 | 1.00 | 1.00 | 0.10 | 0.90 | 1.00 | 1.00 | 0.10 | 1.00 | 0.20 | 1.00 | 1.00 | 0.10 | $0.09 | $0.11 | $0.10 | $0.05 | $0.11 | $0.12 | $0.10 | $0.11 | $0.11 | $0.10 | $0.10 | $0.11 | $0.14 |
| d07 | extension-contract | 0.85 | 0.90 | 0.95 | 0.70 | 0.85 | 0.90 | 0.90 | 0.10 | 0.90 | 0.70 | 0.95 | 0.90 | 0.10 | $0.11 | $0.09 | $0.10 | $0.04 | $0.13 | $0.12 | $0.09 | $0.12 | $0.14 | $0.13 | $0.11 | $0.11 | $0.13 |
| d08 | extension-contract | 0.85 | 0.70 | 0.90 | 0.15 | 0.80 | 0.70 | 0.80 | 0.05 | 0.80 | 0.10 | 0.75 | 0.90 | 0.05 | $0.19 | $0.15 | $0.17 | $0.07 | $0.16 | $0.18 | $0.16 | $0.13 | $0.17 | $0.10 | $0.15 | $0.15 | $0.09 |
| d09 | impact | 0.90 | 0.85 | 0.80 | 0.05 | 0.80 | 0.90 | 0.90 | 0.80 | 0.90 | 0.85 | 0.85 | 0.75 | 0.05 | $0.07 | $0.07 | $0.07 | $0.04 | $0.08 | $0.07 | $0.07 | $0.10 | $0.09 | $0.08 | $0.07 | $0.07 | $0.17 |
| d11 | impact | 0.65 | 0.65 | 0.75 | 0.00 | 0.70 | 0.70 | 0.65 | 0.00 | 0.60 | 0.00 | 0.65 | 0.45 | 0.00 | $0.13 | $0.14 | $0.14 | $0.09 | $0.17 | $0.15 | $0.12 | $0.10 | $0.18 | $0.17 | $0.14 | $0.11 | $0.30 |
| d14 | cross-flow | 1.00 | 0.95 | 0.95 | 0.00 | 0.90 | 0.90 | 0.90 | 0.50 | 0.90 | 0.40 | 0.95 | 0.90 | 0.25 | $0.22 | $0.19 | $0.19 | $0.08 | $0.20 | $0.20 | $0.22 | $0.16 | $0.24 | $0.11 | $0.19 | $0.23 | $0.18 |
| d15 | cross-flow | 0.73 | 0.82 | 0.68 | 0.27 | 0.59 | 0.82 | 0.82 | 0.09 | 0.77 | 0.36 | 0.73 | 0.59 | 0.14 | $0.29 | $0.30 | $0.29 | $0.08 | $0.32 | $0.23 | $0.26 | $0.14 | $0.36 | $0.08 | $0.27 | $0.26 | $0.21 |
| e01 | extension-contract | 0.90 | 0.90 | 0.90 | 0.10 | 0.90 | 0.90 | 0.90 | 0.00 | 0.90 | 0.25 | 0.90 | 0.90 | 0.00 | $0.07 | $0.07 | $0.07 | $0.05 | $0.08 | $0.08 | $0.07 | $0.05 | $0.08 | $0.09 | $0.07 | $0.08 | $0.08 |
| e05 | extension-contract | 0.85 | 0.75 | 0.85 | 0.00 | 0.90 | 0.90 | 0.95 | 0.25 | 0.95 | 0.00 | 0.90 | 0.85 | 0.05 | $0.19 | $0.15 | $0.19 | $0.06 | $0.23 | $0.19 | $0.17 | $0.17 | $0.15 | $0.17 | $0.17 | $0.18 | $0.11 |
| e09 | impact | 0.67 | 0.67 | 0.67 | 0.33 | 0.67 | 0.67 | 0.83 | 0.61 | 0.67 | 0.67 | 1.00 | 0.78 | 0.67 | $0.05 | $0.05 | $0.04 | $0.07 | $0.04 | $0.04 | $0.05 | $0.10 | $0.06 | $0.14 | $0.05 | $0.06 | $0.11 |
| e12 | impact | 0.56 | 0.33 | 0.33 | 0.00 | 0.56 | 0.83 | 0.33 | 0.00 | 0.28 | 0.00 | 0.39 | 0.72 | 0.06 | $0.15 | $0.11 | $0.10 | $0.07 | $0.16 | $0.14 | $0.12 | $0.09 | $0.14 | $0.11 | $0.13 | $0.13 | $0.10 |
| f01 | single-how | 0.90 | 0.90 | 0.90 | 0.20 | 0.95 | 0.90 | 0.90 | 0.00 | 0.90 | 0.20 | 0.90 | 0.85 | 0.00 | $0.07 | $0.08 | $0.07 | $0.04 | $0.09 | $0.06 | $0.08 | $0.07 | $0.08 | $0.08 | $0.08 | $0.11 | $0.08 |
| f02 | single-how | 1.00 | 0.95 | 0.90 | 0.40 | 0.90 | 0.95 | 0.90 | 0.25 | 0.90 | 0.30 | 0.90 | 0.85 | 0.15 | $0.14 | $0.10 | $0.09 | $0.05 | $0.11 | $0.10 | $0.09 | $0.16 | $0.12 | $0.12 | $0.10 | $0.12 | $0.12 |
| f04 | single-how | 1.00 | 1.00 | 1.00 | 0.10 | 1.00 | 1.00 | 1.00 | 0.25 | 1.00 | 0.10 | 1.00 | 1.00 | 0.00 | $0.10 | $0.10 | $0.11 | $0.04 | $0.09 | $0.11 | $0.09 | $0.21 | $0.10 | $0.07 | $0.12 | $0.12 | $0.13 |
| f05 | single-how | 0.68 | 0.82 | 0.68 | 1.00 | 0.68 | 0.91 | 0.73 | 0.00 | 0.91 | 1.00 | 0.73 | 0.95 | 0.00 | $0.08 | $0.08 | $0.08 | $0.04 | $0.09 | $0.08 | $0.08 | $0.05 | $0.08 | $0.04 | $0.07 | $0.08 | $0.05 |
| f07 | single-how | 0.90 | 0.85 | 0.90 | 0.70 | 0.90 | 0.90 | 0.90 | 0.10 | 0.95 | 0.70 | 0.85 | 0.90 | 0.15 | $0.08 | $0.08 | $0.08 | $0.05 | $0.10 | $0.09 | $0.10 | $0.09 | $0.11 | $0.10 | $0.08 | $0.10 | $0.08 |
| f09 | lookup | 1.00 | 1.00 | 1.00 | 0.44 | 1.00 | 1.00 | 1.00 | 0.00 | 1.00 | 0.39 | 1.00 | 1.00 | 0.00 | $0.05 | $0.05 | $0.05 | $0.04 | $0.06 | $0.05 | $0.05 | $0.10 | $0.06 | $0.09 | $0.05 | $0.05 | $0.12 |
| f14 | extension-contract | 0.90 | 1.00 | 1.00 | 0.60 | 1.00 | 1.00 | 1.00 | 0.00 | 1.00 | 0.80 | 1.00 | 1.00 | 0.00 | $0.15 | $0.16 | $0.14 | $0.10 | $0.16 | $0.15 | $0.14 | $0.11 | $0.15 | $0.19 | $0.15 | $0.13 | $0.08 |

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

## Clones + graph against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.01 [-0.02, +0.04], p = 0.444, n = 46
- Cost ratio: x0.98 [x0.94, x1.02], p = 0.401, n = 46
- Model time ratio: x1.00 [x0.96, x1.03], p = 0.929, n = 46

**Cross-repository tasks**

- Score difference: +0.02 [-0.03, +0.08], p = 0.452, n = 15
- Cost ratio: x1.00 [x0.93, x1.08], p = 0.960, n = 15
- Model time ratio: x1.00 [x0.95, x1.07], p = 0.887, n = 15

**Single-repository tasks**

- Score difference: +0.00 [-0.03, +0.04], p = 0.799, n = 31
- Cost ratio: x0.97 [x0.92, x1.03], p = 0.314, n = 31
- Model time ratio: x1.00 [x0.95, x1.04], p = 0.853, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.09 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.07; 32 tasks: 0.05; 48 tasks: 0.04.

## Clones + graph, told to start with the graph, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.00 [-0.02, +0.03], p = 0.806, n = 46
- Cost ratio: x0.96 [x0.92, x1.00], p = 0.037, n = 46
- Model time ratio: x0.98 [x0.95, x1.01], p = 0.204, n = 46

**Cross-repository tasks**

- Score difference: +0.02 [-0.03, +0.07], p = 0.486, n = 15
- Cost ratio: x0.94 [x0.89, x0.98], p = 0.012, n = 15
- Model time ratio: x0.96 [x0.91, x1.02], p = 0.159, n = 15

**Single-repository tasks**

- Score difference: -0.00 [-0.03, +0.02], p = 0.736, n = 31
- Cost ratio: x0.97 [x0.91, x1.03], p = 0.256, n = 31
- Model time ratio: x0.99 [x0.95, x1.03], p = 0.553, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.08 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## Clones + graph against clones + KB, both told

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.01 [-0.01, +0.02], p = 0.589, n = 46
- Cost ratio: x1.00 [x0.96, x1.05], p = 0.878, n = 46
- Model time ratio: x1.00 [x0.97, x1.04], p = 0.762, n = 46

**Cross-repository tasks**

- Score difference: +0.02 [-0.02, +0.07], p = 0.348, n = 15
- Cost ratio: x1.03 [x0.95, x1.11], p = 0.490, n = 15
- Model time ratio: x1.01 [x0.96, x1.06], p = 0.639, n = 15

**Single-repository tasks**

- Score difference: -0.00 [-0.02, +0.01], p = 0.659, n = 31
- Cost ratio: x0.99 [x0.94, x1.05], p = 0.806, n = 31
- Model time ratio: x1.00 [x0.96, x1.04], p = 0.937, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.06 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.05; 32 tasks: 0.03; 48 tasks: 0.03.

## The graph and no code, against the checkouts

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.67 [-0.74, -0.60], p = 0.000, n = 46
- Cost ratio: x0.96 [x0.83, x1.11], p = 0.608, n = 46
- Model time ratio: x0.76 [x0.69, x0.83], p = 0.000, n = 46

**Cross-repository tasks**

- Score difference: -0.60 [-0.75, -0.45], p = 0.000, n = 15
- Cost ratio: x0.88 [x0.71, x1.08], p = 0.187, n = 15
- Model time ratio: x0.69 [x0.58, x0.81], p = 0.001, n = 15

**Single-repository tasks**

- Score difference: -0.70 [-0.79, -0.62], p = 0.000, n = 31
- Cost ratio: x1.01 [x0.83, x1.23], p = 0.931, n = 31
- Model time ratio: x0.79 [x0.71, x0.89], p = 0.000, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.10 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.24 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.18; 32 tasks: 0.12; 48 tasks: 0.10.

## The graph and no code, against the wikis and no code

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.00 [-0.10, +0.10], p = 0.936, n = 46
- Cost ratio: x1.93 [x1.71, x2.19], p = 0.000, n = 46
- Model time ratio: x1.30 [x1.20, x1.41], p = 0.000, n = 46

**Cross-repository tasks**

- Score difference: +0.06 [-0.15, +0.27], p = 0.555, n = 15
- Cost ratio: x1.66 [x1.35, x2.05], p = 0.000, n = 15
- Model time ratio: x1.13 [x0.98, x1.31], p = 0.083, n = 15

**Single-repository tasks**

- Score difference: -0.03 [-0.16, +0.09], p = 0.566, n = 31
- Cost ratio: x2.08 [x1.77, x2.45], p = 0.000, n = 31
- Model time ratio: x1.40 [x1.27, x1.54], p = 0.000, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.09 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.34 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.26; 32 tasks: 0.17; 48 tasks: 0.14.

## The code over MCP with the graph, against the code over MCP without it

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.01 [-0.01, +0.03], p = 0.405, n = 46
- Cost ratio: x1.03 [x0.99, x1.07], p = 0.188, n = 46
- Model time ratio: x0.99 [x0.97, x1.02], p = 0.519, n = 46

**Cross-repository tasks**

- Score difference: +0.01 [-0.04, +0.07], p = 0.625, n = 15
- Cost ratio: x1.05 [x0.96, x1.15], p = 0.310, n = 15
- Model time ratio: x0.98 [x0.92, x1.04], p = 0.497, n = 15

**Single-repository tasks**

- Score difference: +0.01 [-0.02, +0.03], p = 0.505, n = 31
- Cost ratio: x1.02 [x0.97, x1.07], p = 0.412, n = 31
- Model time ratio: x1.00 [x0.97, x1.03], p = 0.896, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.07 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.08 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## The code over MCP with the graph, against the checkouts

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.01 [-0.02, +0.03], p = 0.676, n = 46
- Cost ratio: x1.06 [x1.01, x1.12], p = 0.030, n = 46
- Model time ratio: x0.98 [x0.94, x1.02], p = 0.266, n = 46

**Cross-repository tasks**

- Score difference: -0.01 [-0.07, +0.05], p = 0.777, n = 15
- Cost ratio: x1.12 [x1.03, x1.21], p = 0.014, n = 15
- Model time ratio: x0.99 [x0.93, x1.04], p = 0.626, n = 15

**Single-repository tasks**

- Score difference: +0.01 [-0.01, +0.04], p = 0.351, n = 31
- Cost ratio: x1.04 [x0.96, x1.12], p = 0.305, n = 31
- Model time ratio: x0.97 [x0.91, x1.03], p = 0.323, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.08 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.06; 32 tasks: 0.04; 48 tasks: 0.03.

## The wikis and the graph and no code, against the wikis alone

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.11 [+0.06, +0.17], p = 0.000, n = 46
- Cost ratio: x1.87 [x1.66, x2.10], p = 0.000, n = 46
- Model time ratio: x1.34 [x1.26, x1.43], p = 0.000, n = 46

**Cross-repository tasks**

- Score difference: +0.19 [+0.06, +0.32], p = 0.004, n = 15
- Cost ratio: x1.81 [x1.57, x2.10], p = 0.000, n = 15
- Model time ratio: x1.31 [x1.21, x1.42], p = 0.000, n = 15

**Single-repository tasks**

- Score difference: +0.08 [+0.02, +0.14], p = 0.009, n = 31
- Cost ratio: x1.89 [x1.60, x2.24], p = 0.000, n = 31
- Model time ratio: x1.35 [x1.23, x1.49], p = 0.000, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.08 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.20 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.15; 32 tasks: 0.10; 48 tasks: 0.08.

## The wikis and the graph and no code, against the graph alone

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.12 [+0.04, +0.20], p = 0.004, n = 46
- Cost ratio: x0.96 [x0.84, x1.11], p = 0.614, n = 46
- Model time ratio: x1.03 [x0.95, x1.11], p = 0.474, n = 46

**Cross-repository tasks**

- Score difference: +0.13 [-0.04, +0.30], p = 0.132, n = 15
- Cost ratio: x1.09 [x0.87, x1.36], p = 0.410, n = 15
- Model time ratio: x1.16 [x1.02, x1.32], p = 0.032, n = 15

**Single-repository tasks**

- Score difference: +0.11 [+0.02, +0.21], p = 0.019, n = 31
- Cost ratio: x0.91 [x0.76, x1.09], p = 0.307, n = 31
- Model time ratio: x0.97 [x0.88, x1.07], p = 0.514, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.11 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.27 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.20; 32 tasks: 0.14; 48 tasks: 0.11.

## Graphify as installed, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.00 [-0.03, +0.03], p = 0.804, n = 46
- Cost ratio: x0.97 [x0.92, x1.01], p = 0.170, n = 46
- Model time ratio: x0.97 [x0.93, x1.01], p = 0.120, n = 46

**Cross-repository tasks**

- Score difference: +0.02 [-0.05, +0.09], p = 0.576, n = 15
- Cost ratio: x0.94 [x0.88, x1.00], p = 0.045, n = 15
- Model time ratio: x0.95 [x0.90, x1.01], p = 0.114, n = 15

**Single-repository tasks**

- Score difference: -0.02 [-0.05, +0.02], p = 0.376, n = 31
- Cost ratio: x0.98 [x0.92, x1.05], p = 0.557, n = 31
- Model time ratio: x0.98 [x0.92, x1.03], p = 0.369, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.10 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.10 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.08; 32 tasks: 0.05; 48 tasks: 0.04.

## Graphify as installed with strict hooks, against clones only

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.01 [-0.04, +0.02], p = 0.592, n = 46
- Cost ratio: x1.08 [x1.03, x1.14], p = 0.003, n = 46
- Model time ratio: x1.05 [x1.01, x1.10], p = 0.016, n = 46

**Cross-repository tasks**

- Score difference: -0.02 [-0.09, +0.05], p = 0.494, n = 15
- Cost ratio: x1.00 [x0.93, x1.08], p = 0.986, n = 15
- Model time ratio: x1.02 [x0.95, x1.09], p = 0.624, n = 15

**Single-repository tasks**

- Score difference: -0.00 [-0.03, +0.03], p = 0.966, n = 31
- Cost ratio: x1.12 [x1.05, x1.20], p = 0.001, n = 31
- Model time ratio: x1.07 [x1.02, x1.13], p = 0.013, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.09 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.10 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.08; 32 tasks: 0.05; 48 tasks: 0.04.

## Strict hooks against the hooks that only remind

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.00 [-0.04, +0.03], p = 0.788, n = 46
- Cost ratio: x1.12 [x1.07, x1.17], p = 0.000, n = 46
- Model time ratio: x1.09 [x1.05, x1.13], p = 0.000, n = 46

**Cross-repository tasks**

- Score difference: -0.05 [-0.12, +0.03], p = 0.234, n = 15
- Cost ratio: x1.06 [x0.98, x1.16], p = 0.127, n = 15
- Model time ratio: x1.07 [x1.00, x1.14], p = 0.061, n = 15

**Single-repository tasks**

- Score difference: +0.02 [-0.02, +0.05], p = 0.393, n = 31
- Cost ratio: x1.15 [x1.08, x1.21], p = 0.000, n = 31
- Model time ratio: x1.10 [x1.05, x1.15], p = 0.000, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.10 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.11 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.08; 32 tasks: 0.06; 48 tasks: 0.04.

## Graphify as installed, against the wikis and the code over MCP

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: +0.00 [-0.03, +0.03], p = 0.937, n = 46
- Cost ratio: x0.93 [x0.90, x0.97], p = 0.003, n = 46
- Model time ratio: x0.98 [x0.95, x1.02], p = 0.409, n = 46

**Cross-repository tasks**

- Score difference: +0.04 [-0.02, +0.10], p = 0.162, n = 15
- Cost ratio: x0.88 [x0.83, x0.93], p = 0.001, n = 15
- Model time ratio: x0.94 [x0.89, x1.00], p = 0.057, n = 15

**Single-repository tasks**

- Score difference: -0.02 [-0.05, +0.01], p = 0.249, n = 31
- Cost ratio: x0.96 [x0.91, x1.02], p = 0.176, n = 31
- Model time ratio: x1.00 [x0.95, x1.06], p = 0.902, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.10 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.10 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.07; 32 tasks: 0.05; 48 tasks: 0.04.

## Graphify as installed and no code, against its MCP server and no code

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.04 [-0.09, +0.01], p = 0.090, n = 46
- Cost ratio: x1.18 [x1.04, x1.35], p = 0.018, n = 46
- Model time ratio: x1.23 [x1.16, x1.30], p = 0.000, n = 46

**Cross-repository tasks**

- Score difference: -0.08 [-0.19, +0.04], p = 0.188, n = 15
- Cost ratio: x1.21 [x0.96, x1.52], p = 0.102, n = 15
- Model time ratio: x1.33 [x1.16, x1.52], p = 0.001, n = 15

**Single-repository tasks**

- Score difference: -0.02 [-0.07, +0.03], p = 0.345, n = 31
- Cost ratio: x1.17 [x0.98, x1.40], p = 0.081, n = 31
- Model time ratio: x1.18 [x1.11, x1.26], p = 0.000, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.10 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.16 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.12; 32 tasks: 0.08; 48 tasks: 0.07.

## Graphify as installed and no code, against the wikis and no code

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.04 [-0.14, +0.05], p = 0.387, n = 46
- Cost ratio: x2.29 [x2.03, x2.58], p = 0.000, n = 46
- Model time ratio: x1.60 [x1.51, x1.71], p = 0.000, n = 46

**Cross-repository tasks**

- Score difference: -0.02 [-0.17, +0.14], p = 0.831, n = 15
- Cost ratio: x2.01 [x1.56, x2.59], p = 0.000, n = 15
- Model time ratio: x1.51 [x1.31, x1.73], p = 0.000, n = 15

**Single-repository tasks**

- Score difference: -0.06 [-0.20, +0.08], p = 0.395, n = 31
- Cost ratio: x2.44 [x2.12, x2.80], p = 0.000, n = 31
- Model time ratio: x1.65 [x1.54, x1.78], p = 0.000, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.07 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.34 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.26; 32 tasks: 0.17; 48 tasks: 0.14.

## Graphify as installed and no code, against the wikis and the graph and no code

Per-task means over the trials, then paired over the tasks; 95% intervals.

**All tasks**

- Score difference: -0.16 [-0.25, -0.07], p = 0.001, n = 46
- Cost ratio: x1.23 [x1.04, x1.45], p = 0.017, n = 46
- Model time ratio: x1.20 [x1.12, x1.27], p = 0.000, n = 46

**Cross-repository tasks**

- Score difference: -0.20 [-0.38, -0.03], p = 0.030, n = 15
- Cost ratio: x1.11 [x0.84, x1.46], p = 0.438, n = 15
- Model time ratio: x1.15 [x0.99, x1.33], p = 0.066, n = 15

**Single-repository tasks**

- Score difference: -0.14 [-0.25, -0.02], p = 0.018, n = 31
- Cost ratio: x1.29 [x1.03, x1.61], p = 0.022, n = 31
- Model time ratio: x1.22 [x1.14, x1.31], p = 0.000, n = 31

**Noise**

- Score of the same task and arm, between trials: SD 0.10 (92 cells with more than one trial).
- Per-task difference between the arms: SD 0.31 over 46 tasks.
- Smallest difference a run would detect at this noise: 16 tasks: 0.23; 32 tasks: 0.16; 48 tasks: 0.13.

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
- graph: 2 answers named the wiki or its server; the words were replaced before judging.
- graph: the first model call read 7402 cached tokens on average, written by earlier runs.
- graph-told: 2 answers named the wiki or its server; the words were replaced before judging.
- graph-told: the first model call read 7467 cached tokens on average, written by earlier runs.
- graph-only: 2 answers named the wiki or its server; the words were replaced before judging.
- graph-only: 1 tool calls were refused (a path outside the workspace).
- graph-only: the first model call read 5162 cached tokens on average, written by earlier runs.
- graph-code: 3 answers named the wiki or its server; the words were replaced before judging.
- graph-code: the first model call read 7618 cached tokens on average, written by earlier runs.
- kb-graph-only: 48 answers named the wiki or its server; the words were replaced before judging.
- kb-graph-only: 1 tool calls were refused (a path outside the workspace).
- kb-graph-only: the first model call read 6967 cached tokens on average, written by earlier runs.
- graph-installed: 2 answers named the wiki or its server; the words were replaced before judging.
- graph-installed: the first model call read 6410 cached tokens on average, written by earlier runs.
- graph-installed-strict: 2 answers named the wiki or its server; the words were replaced before judging.
- graph-installed-strict: 78 tool calls were refused by Graphify's strict hook, once per session before its first graph query.
- graph-installed-strict: the first model call read 6432 cached tokens on average, written by earlier runs.
- graph-installed-only: 2 answers named the wiki or its server; the words were replaced before judging.
- graph-installed-only: the first model call read 5612 cached tokens on average, written by earlier runs.
