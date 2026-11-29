---
title: Development
summary: How to build, test, preview, install into a template app and publish the library to npm, including the CI pipeline.
order: 50
sources:
  - package.json
  - .github/workflows/pipeline.yml
  - readme/publishing.md
  - rollup.config.ts
  - scripts/install.ts
---

# Development

## Tooling

Node `24 || 26` (`engines`, `.nvmrc`), TypeScript, Rollup, Jest with ts-jest, nock and supertest, ESLint, Prettier, lint-staged and gitleaks pre-commit hooks (`hmpps-precommit-hooks`).

## Commands

| Command | Purpose |
|---|---|
| `npm run setup` | `npm clean-install` |
| `npm run build` | Rollup bundle to `dist/index.cjs`, `dist/index.esm.js`, `dist/index.d.ts`, then copies `src/assets` to `dist/assets` |
| `npm test` / `npm run test:ci` | Jest with `--experimental-vm-modules` |
| `npm run typecheck` | `tsc` |
| `npm run lint` | ESLint with zero warnings allowed |
| `npm run security_audit` | `audit-ci` |
| `npm start` | Preview server (build first); `PORT` defaults to 3000 |

## Automatic installer

`bin` points at `scripts/install.ts`: `npx @ministryofjustice/hmpps-connect-dps-components` runs `npm install --save-prod` and `git apply scripts/patch.diff` onto a `hmpps-template-typescript` layout. The patch adds `COMPONENT_API_URL` and `DPS_HOME_PAGE_URL` to `feature.env` and helm values (dev, preprod, prod), a `componentApi` config block and `serviceUrls.digitalPrison`, the middleware in `server/app.ts`, Nunjucks path and layout changes.

## CI (`.github/workflows/pipeline.yml`)

Triggers: PR, push to `main`, release published, manual. Jobs: `lint` (clean, build, lint), `test` (Node 24 and 26 matrix: build and test), `test-installation` (runs the installer against a checkout of `ministryofjustice/hmpps-template-typescript`), `publish` (release only; builds, uploads the packed tarball to the GitHub release, `npm publish --provenance --access public`, tag `alpha` for prereleases else `latest`; skips if the version is already published). CodeQL and npm dependency audit run in separate workflows.

## Releasing

Per `readme/publishing.md`: bump with `npm version <patch|minor|major> --no-git-tag-version`, add a `CHANGELOG.md` entry, merge, then create a GitHub release with a `v`-prefixed tag. The version number is embedded in the build and sent to the components service as `library`.
