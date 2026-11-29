---
title: npm-script-allowlist (@ministryofjustice/hmpps-npm-script-allowlist)
summary: Supply-chain guard that disables npm install scripts and runs only ALLOW-listed dependency lifecycle scripts read from .allowed-scripts.mjs and package-lock.json.
order: 80
sources:
  - packages/npm-script-allowlist/package.json
  - packages/npm-script-allowlist/README.md
  - packages/npm-script-allowlist/bin/init.sh
  - packages/npm-script-allowlist/bin/hmpps-allow-scripts
  - packages/npm-script-allowlist/src/main/index.ts
  - packages/npm-script-allowlist/src/main/runner.ts
  - packages/npm-script-allowlist/src/main/configuration-reader.ts
  - packages/npm-script-allowlist/src/main/version-resolver.ts
  - packages/npm-script-allowlist/src/main/environment-verifier.ts
  - packages/npm-script-allowlist/src/main/fetch-package-info.ts
  - packages/npm-script-allowlist/src/main/project-configuration.ts
  - packages/npm-script-allowlist/src/main/types/configuration-loading.ts
  - packages/npm-script-allowlist/src/main/utils.ts
---

# npm-script-allowlist (@ministryofjustice/hmpps-npm-script-allowlist)

`@ministryofjustice/hmpps-npm-script-allowlist` (version `0.1.0`, status "ready to trial") protects a project against malicious `preinstall`/`install`/`prepare`/`postinstall` scripts in dependencies. `.npmrc` sets `ignore-scripts = true` so `npm` never runs them. The tool then runs only the scripts of packages that are explicitly `ALLOW`ed. The README describes the design as inspired by LavaMoat's `allow-scripts`, but keyed on exact or semver versions taken from `package-lock.json`.

Runtime dependencies are `@npmcli/run-script` (`10.0.4`) and `semver`.

## Commands

| Command (`bin`) | File | Purpose |
|---|---|---|
| `hmpps-npm-script-allowlist` | `bin/init.sh` | One-time set-up via `npx`. Writes `.npmrc` (`ignore-scripts`, `save-exact`, `engine-strict`, `foreground-scripts`), writes an empty `.allowed-scripts.mjs`, adds the script `setup = "npm ci && hmpps-npm-script-run-allowlist"`, installs the package as a devDependency at the version returned by `npm show`, and does a first run |
| `hmpps-npm-script-run-allowlist` | `bin/hmpps-allow-scripts` | Node shim that calls `run()` from `dist/index.cjs.js` |

After set-up, developers and CI run `npm run setup` instead of `npm ci`. Changing CI and Dockerfiles is a manual step.

## Library export

`configureAllowedScripts(config)` (`project-configuration.ts:9`) is an identity function used for typing `.allowed-scripts.mjs`:

```js
import { configureAllowedScripts } from '@ministryofjustice/hmpps-npm-script-allowlist'
export default configureAllowedScripts({
  allowlist: { 'node_modules/fsevents@2.3.3': 'FORBID', 'node_modules/unrs-resolver': 'ALLOW' },
  // optional: dependencyScriptsToRun, localScriptsToRun
})
```

`dependencyScriptsToRun` and `localScriptsToRun` both default to `['preinstall', 'install', 'prepare', 'postinstall']` (`configuration-reader.ts:4`).

## How a run works

`Runner.run()` (`runner.ts:20`) receives all I/O as injected `Dependencies`, which is what makes it unit-testable:

1. `verifyEnvironment()` throws unless the checks pass (see below).
2. It reads `package-lock.json` and dynamically imports `${cwd}/.allowed-scripts.mjs`.
3. `readConfiguration` keeps only lockfile entries with `hasInstallScript` and resolves each against the allowlist with `resolvePackage` (`version-resolver.ts:22`). The order of precedence is: exact `path@version`, then a semver range `path@range`, then the bare path (all versions).
4. It prints the "Current configuration". Unconfigured packages are marked `<MISSING>` and configured entries that match no installed package are marked `<REMOVED>`.
5. For `<MISSING>` packages it runs `npm show <name>@<version> --json`, in batches of 10, to print the publish date and the relevant scripts.
6. If anything is missing or stale, it exits `1`. If nothing is `ALLOW`ed, it exits `0`.
7. Otherwise it runs each `dependencyScriptsToRun` event for every `ALLOW`ed path via `@npmcli/run-script`, then each `localScriptsToRun` event for `.`. A failing script is logged and does not stop the run.

## Environment verification

`environmentVerifier` (`environment-verifier.ts:17`) fails with coded errors:

| Code | Condition |
|---|---|
| `ERR-01` | `.npmrc` missing |
| `ERR-02` | `.npmrc` lacks an `ignore-scripts=true` line |
| `ERR-03` / `ERR-04` | A `Dockerfile` exists but does not mention `.npmrc` / `.allowed-scripts.mjs` |
| `ERR-05` / `ERR-06` | A `.dockerignore` exists without `!.npmrc` / `!.allowed-scripts.mjs` |

Setting `NPM_SCRIPT_ALLOWLIST_VERIFICATION_DISABLED=true` skips verification. The README discourages this.

## Caveats

- The README configuration example imports a default export from `@ministryofjustice/hmpps-npm-script-allowlist/index.mjs`. No such file is in the package `files` list (`bin/*`, `dist/**/*`, `*.md`). The named import that `init.sh` writes is the form that matches the build.
- The `homepage` in `package.json` points to `packages/npm-scripts-allowlist` (plural), which does not match the directory name.
