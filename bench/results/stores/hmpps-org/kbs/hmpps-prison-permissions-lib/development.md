---
title: Development
summary: Build, test, lint, CI pipeline and npm publishing for hmpps-prison-permissions-lib, plus how consumers mock it.
order: 50
sources:
  - package.json
  - .github/workflows/pipeline.yml
  - rollup.config.ts
  - jest.config.mjs
  - readme/mocking.md
  - readme/publishing.md
---

# Development

## Tooling

- Node `22 || 24 || 26` (`engines` in `package.json`; `.nvmrc` pins the lint/publish version).
- TypeScript 6, Rollup 4 (build), Jest 30 with `ts-jest` (tests), ESLint with `@ministryofjustice/eslint-config-hmpps`, Prettier, `lint-staged`, gitleaks pre-commit (`.gitleaks/config.toml`), `@ministryofjustice/hmpps-precommit-hooks`.

## Commands

| Command | Purpose |
|---|---|
| `npm run setup` | `npm clean-install` |
| `npm run build` | `rollup -c rollup.config.ts --bundleConfigAsCjs` into `dist/` |
| `npm run clean` | remove `dist/` |
| `npm test` | Jest (unit, scenario and contract tests) |
| `npm run lint` / `lint-fix` | ESLint, zero warnings allowed |
| `npm run typecheck` | `tsc` |

## CI (`.github/workflows/pipeline.yml`)

Triggers: pull request, push to `main`, release published, manual. Jobs: `lint` (clean, build, lint), `test` (matrix Node 22/24/26: build and `npm test`, after lint), `publish` (only on a published release, after both). Other workflows: CodeQL scans and an npm dependency audit (`audit-ci.json`); Dependabot is configured in `.github/dependabot.yml`.

## Publishing

On a GitHub release, `publish` builds, skips if `package.json` version already exists on npm, otherwise runs `npm pack`, uploads the tarball to the release and runs `npm publish --access public --provenance` with tag `alpha` for prereleases, else `latest`. It uses OIDC (`id-token: write`); no npm token appears in the workflow. See `readme/publishing.md`.

## Testing notes

- Domain checks have `*Scenarios.ts` fixtures (built with helpers in `src/testUtils`, not examined in detail) reused by unit tests and by `src/contractTests/` for Prisoner Profile and Contacts UI. The Contacts UI test header asks that `#managing-contacts` be contacted if it breaks.
- Consumers mock the library by `jest.mock('@ministryofjustice/hmpps-prison-permissions-lib')` and stubbing `isGranted`, `prisonerPermissionsGuard` and `setupNunjucksPermissions` (`readme/mocking.md`).
