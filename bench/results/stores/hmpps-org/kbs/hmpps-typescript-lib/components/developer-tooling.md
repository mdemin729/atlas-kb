---
title: Developer tooling packages (eslint-config-hmpps, precommit-hooks, frontend-types)
summary: The three build-time packages, covering the shared ESLint flat config, prek/gitleaks pre-commit hook installer, and ambient .d.ts types for GOV.UK/MoJ frontend and accessible-autocomplete.
order: 90
sources:
  - packages/eslint-config-hmpps/package.json
  - packages/eslint-config-hmpps/README.md
  - packages/eslint-config-hmpps/index.mjs
  - packages/eslint-config-hmpps/configs/imports.mjs
  - packages/eslint-config-hmpps/configs/universal.mjs
  - packages/eslint-config-hmpps/configs/typescript.mjs
  - packages/eslint-config-hmpps/configs/cypress.mjs
  - packages/eslint-config-hmpps/configs/globals.mjs
  - packages/eslint-config-hmpps/configs/rules/banned-patterns-rules.mjs
  - packages/eslint-config-hmpps/configs/rules/import-rules.mjs
  - packages/eslint-config-hmpps/bin/migrate.sh
  - packages/precommit-hooks/package.json
  - packages/precommit-hooks/README.md
  - packages/precommit-hooks/bin/init.sh
  - packages/precommit-hooks/bin/prepare.sh
  - packages/precommit-hooks/bin/test.sh
  - packages/precommit-hooks/default-hooks.yaml
  - packages/precommit-hooks/config.toml
  - packages/frontend-types/package.json
  - packages/frontend-types/README.md
  - packages/frontend-types/src/index.d.ts
---

# Developer tooling packages (eslint-config-hmpps, precommit-hooks, frontend-types)

These three packages affect how HMPPS projects are developed, not how they behave at run time. None has a TypeScript or Rollup build of its own, and they are usually installed as devDependencies.

## eslint-config-hmpps (`@ministryofjustice/eslint-config-hmpps`)

Version `2.0.0-alpha.3`, published with dist-tag **`alpha`** (`publishConfig.tag`). The other packages in this repository still lint with the published `1.0.4` (their `devDependencies`), not the workspace copy.

It is plain ES modules (`index.mjs`, `configs/**/*.mjs`) with no build step. The README says this is deliberate, so that sibling packages can use the rules directly. All ESLint plugins are regular `dependencies`, so a consuming project installs only this one package.

### Usage

```js
// eslint.config.mjs
import hmppsConfig from '@ministryofjustice/eslint-config-hmpps'
export default hmppsConfig()
```

`hmppsConfig(options)` (`index.mjs:51`) accepts `extraIgnorePaths`, `extraPathsAllowingDevDependencies`, `extraGlobals`, `extraFrontendGlobals`, `extraUnitTestGlobals` and `extraIntegrationGlobals`, and returns a flat-config array in this order:

| Block | Source | Scope |
|---|---|---|
| ignores | inline | `**/node_modules`, `dist/`, `test_results`, plus `extraIgnorePaths` |
| `universal-options` | inline | `reportUnusedDisableDirectives: true` |
| ESLint recommended | `@eslint/js` | all |
| import rules | `configs/imports.mjs` | `eslint-plugin-import-x` recommended + typescript; resolver settings; `hmpps-imports` rules. `bin/**` and test/tooling paths may use devDependencies |
| typescript-eslint recommended | `@typescript-eslint/eslint-plugin` | `**/*.ts`, `.tsx`, `.mts`, `.cts` |
| prettier | `eslint-plugin-prettier/recommended` | all |
| `hmpps-universal` | `configs/universal.mjs` | error-prevention, code-convention, complexity, banned-pattern and stylistic rule sets in `configs/rules/` |
| `hmpps-typescript` | `configs/typescript.mjs` | TS parser and `configs/rules/typescript-rules.mjs` |
| cypress | `configs/cypress.mjs` | `integration_tests/**` |
| globals | `configs/globals.mjs` | node for all files except `assets/**`; jest for `*.test.*`; browser for `assets/**` |

Import rules use the `import-x/` namespace. The `import` plugin alias is still registered (`hmpps-import-compatibility`) so that existing consumer overrides keep working. Disable comments must use `import-x/` names.

### CLI `eslint-config-hmpps`

`bin/migrate.sh` deletes `.eslintignore`/`.eslintrc.json`, creates `eslint.config.mjs` if it is missing, uninstalls the legacy airbnb/eslint packages, installs this package and runs `npm run lint -- --fix`.

## precommit-hooks (`@ministryofjustice/hmpps-precommit-hooks`)

Version `3.1.0`. Shell scripts and config files only (`files`: `bin/*.sh`, `config.toml`, `default-hooks.yaml`). It installs git hooks managed by **prek** (a pre-commit implementation) that run gitleaks through `ministryofjustice/devsecops-hooks`.

| Command | File | Behaviour |
|---|---|---|
| `hmpps-precommit-hooks` | `bin/init.sh` | One-time set-up via `npx`. Sets `scripts.prepare = "hmpps-precommit-hooks-prepare"`, removes husky, installs the package, copies `default-hooks.yaml` to `.pre-commit-config.yaml`, and creates `.gitleaks/.gitleaksignore` and a `.gitleaks/config.toml` that extends the package's `config.toml` |
| `hmpps-precommit-hooks-prepare` | `bin/prepare.sh` | Runs on every `npm install`. It is skipped when `CI=true` or `SKIP_PRECOMMIT_INIT=true`. Removes `.husky`, installs `prek` via Homebrew (or warns if `brew` is missing), creates `.pre-commit-config.yaml` only if it is absent (and then deletes the legacy `precommit:*` npm scripts), unsets `core.hooksPath` and runs `prek install` |
| `test-secret-protection` | `bin/test.sh` | Writes a fake `sk-...` key to `./demo-password.txt` and tries to commit it, which should be blocked |

`default-hooks.yaml` configures the devsecops-hooks `baseline` hook (`rev: v2.0.2`) with the `GITLEAKS_CONFIGURATION_FILE`/`GITLEAKS_IGNORE_FILE` env settings. It adds local `lint` (`lint-staged`), `typecheck` (`npm run typecheck`) and `test` (`npm run test`) hooks, and the builtin end-of-file, trailing-whitespace, JSON/YAML and merge-conflict checks. `config.toml` extends the gitleaks defaults with an HMPPS `token` rule that flags 55–65-character high-entropy strings (`entropy = 5.1`).

The README says the prepare script value is `"hmpps-precommit-hooks"`. `init.sh` actually sets `hmpps-precommit-hooks-prepare`, and the root `package.json` of this repository uses that too. A comment in `default-hooks.yaml` says the baseline hook is "temporarily disabled", but the hook is listed in the file and is not commented out.

## frontend-types (`@ministryofjustice/frontend-types`)

Version `2.1.0`. Ambient TypeScript module declarations for browser-side code:

| Declared module | File | Peer range (all optional) |
|---|---|---|
| `govuk-frontend` | `src/@types/govuk-frontend.d.ts` | `5 \|\| 6` |
| `@ministryofjustice/frontend` | `src/@types/moj-frontend.d.ts` | `6` to `12` |
| `accessible-autocomplete` | `src/@types/accessible-autocomplete.d.ts` | `3` |

The build concatenates `src/@types/*.d.ts` into `dist/index.d.ts`. `main` is empty and only `types` is set. `npm test` runs `tsc` over example usages in `src/test/`, compiled against the exact devDependency versions. `src/index.d.ts` is intentionally blank so the package can be installed from source with `file:`. Consumers point `typeRoots` in an `assets/js/tsconfig.json` at it, as the README describes.
