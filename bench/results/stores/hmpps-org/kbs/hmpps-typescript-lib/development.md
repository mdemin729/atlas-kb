---
title: Development, CI and releases
summary: How to build, test and lint the workspaces, the shared jest/tsconfig/rollup conventions, the GitHub Actions lint/test/publish pipeline, and the tag-and-release process that publishes to npm.
order: 110
sources:
  - README.md
  - package.json
  - .nvmrc
  - jest.config.mjs
  - .husky/pre-commit
  - .github/workflows/pipeline.yml
  - .github/workflows/security_codeql_scan.yml
  - .github/workflows/security_codeql_actions_scan.yml
  - .github/dependabot.yml
  - .github/copilot-instructions.md
  - packages/rest-client/rollup.config.ts
  - packages/rest-client/tsconfig.json
  - packages/rest-client/eslint.config.mjs
---

# Development, CI and releases

## Tooling

- Node: `.nvmrc` is `26`. All packages declare `engines.node: "22 || 24 || 26"`.
- npm workspaces. CI installs `npm@12` globally before `npm ci`.
- TypeScript `^6.0.3`, Rollup 4 (`@rollup/plugin-typescript`, `@rollup/plugin-node-resolve`, `rollup-plugin-dts`), Jest 30 with `ts-jest`, ESLint via `@ministryofjustice/eslint-config-hmpps`, and Prettier (`.prettierrc.json`). All are root devDependencies in `package.json`.
- The root `overrides` pins `@opentelemetry/core` to `3.1.0` and `qs` to `6.17.1`.

## Commands

The root scripts fan out with `--workspaces --if-present` (`package.json`):

| Command | Effect |
|---|---|
| `npm run clean` | Delete `.eslintcache` files and each package's `dist/` |
| `npm run build` | Build each package (see below) |
| `npm test` | Run each package's tests |
| `npm run lint` / `npm run lint-fix` | ESLint with `--max-warnings 0` |
| `npm run check-for-updates` | `npx npm-check-updates -u` in each package |
| `npm run precommit:verify` | `clean && build && lint && test`, the full verification |

To run against one package, use `npm test --workspace packages/monitoring` or `cd packages/monitoring && npm test`.

### Per-package builds

| Package(s) | Build | Test |
|---|---|---|
| rest-client, auth-clients, monitoring, audit-client, azure-telemetry, npm-script-allowlist | `rollup -c rollup.config.ts --bundleConfigAsCjs` builds `dist/index.cjs.js`, `dist/index.esm.js` (with source maps) and a rolled-up `dist/index.d.ts` | `jest` |
| frontend-types | `cat ./src/@types/*.d.ts > ./dist/index.d.ts` | `tsc`, which type-checks the example usages in `src/test/` |
| eslint-config-hmpps | none (plain `.mjs`) | none. It is only linted |
| precommit-hooks | none (shell scripts) | none |

Every package's `rollup.config.ts` marks `dependencies` and `peerDependencies` as external.

### Shared configuration

- `tsconfig.json` at the root is extended by each package (`"extends": "../../tsconfig.json"`). The package adds `rootDir: ./src`, `outDir: ./dist` and declarations.
- `jest.config.mjs` at the root is re-exported by each package's own `jest.config.mjs`. It uses the `ts-jest` preset and a node environment, enforces a **90 %** global coverage threshold for branches, functions, lines and statements, and ignores `/test/` directories in coverage.
- Each package's `eslint.config.mjs` is `export default hmppsConfig()`.
- Tests are co-located as `*.test.ts` beside the source in `src/main/`, and helpers live in `src/test/` (`.github/copilot-instructions.md`). HTTP is mocked with `nock` and SQS with `aws-sdk-client-mock` (devDependencies).

## Local commit checks

The root `prepare` script is `hmpps-precommit-hooks-prepare` from the workspace's own [precommit-hooks](components/developer-tooling.md) package. The repository still contains `.husky/pre-commit`, which runs `npm run precommit:secrets` (gitleaks with `.gitleaks/config.toml` and `.gitleaks/.gitleaksignore`) followed by `npm run precommit:verify`. Which mechanism is active on a developer machine depends on whether `prepare.sh` has removed `.husky` and installed prek. That could not be determined from the repository alone.

## CI pipeline

`.github/workflows/pipeline.yml` runs on pull requests, on pushes to `main`, when a release is published, and on manual dispatch. In-progress runs for the same PR or ref are cancelled.

```mermaid
flowchart LR
  trigger["PR / push main / release published / dispatch"] --> lint["lint job<br/>node from .nvmrc<br/>npm ci, clean, build, lint"]
  lint --> test["test job<br/>matrix node 22, 24, 26<br/>npm ci, build, npm test"]
  lint --> publish
  test --> publish["publish job<br/>only on release published"]
  publish --> loop["for each packages/*/package.json:<br/>skip if name@version on npm<br/>else npm pack, gh release upload, npm publish"]
```

The publish job has `contents: write` and `id-token: write` permissions and uses `registry-url: https://registry.npmjs.org` with scope `@ministryofjustice`. Each package's `publishConfig` sets `access: public` and the dist-tag: `latest` for all packages except eslint-config-hmpps, which uses `alpha`.

Other workflows:

- `security_codeql_scan.yml` runs on weekday mornings and on dispatch, calling `ministryofjustice/hmpps-github-actions/.github/workflows/security_codeql.yml@v2` for `javascript-typescript`. It posts alerts to Slack if `SECURITY_ALERTS_SLACK_CHANNEL_ID` is set.
- `security_codeql_actions_scan.yml` runs on weekday mornings and on dispatch, and calls `security_codeql_actions.yml@v2` from the same shared repository to scan the GitHub Actions workflows.
- Dependabot (`.github/dependabot.yml`) updates npm for `/` and `/packages/*` weekly on Wednesday, with a 7-day cooldown that does not apply to `@ministryofjustice/*`. Dev dependencies are grouped. `@types/node` `>=25` is ignored. GitHub Actions are updated on the same schedule.

## Releasing a package

From `README.md`:

1. Change the package. Update its `README.md` and `CHANGELOG.md`.
2. Bump `version` in **that package's** `package.json`. The root package stays `0.0.0`.
3. Open a PR, get it reviewed and squash-merge it to `main`.
4. Tag the squashed merge commit, conventionally `[package]-[version]` (the automation does not depend on the format) and push the tag.
5. Create a GitHub release from the tag. The publish job then publishes every package whose version is not yet on npm.

Because publishing is decided by "is this version already on npm", several packages can be released from one GitHub release, and a release with no version bumps publishes nothing.

## Trying a change in a consuming project

The package READMEs describe two approaches:

- `npm link` in the package, then `npm link @ministryofjustice/<pkg>` in the consumer.
- `npm pack --pack-destination ~`, then `npm install -D ~/<tarball>.tgz`. The README for npm-script-allowlist adds `--ignore-scripts`.

The README's "adding a new sub-package" section is still a TODO. In practice a new package needs an entry in the root `workspaces` array and the per-package `package.json`, `tsconfig.json`, `jest.config.mjs`, `eslint.config.mjs` and `rollup.config.ts` files.
