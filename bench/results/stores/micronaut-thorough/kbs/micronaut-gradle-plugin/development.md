---
title: Development
summary: How to build, test, document and release the Micronaut Gradle plugins, including CI, required tooling and test conventions.
order: 70
sources:
  - AGENTS.md
  - MAINTAINING.md
  - .github/workflows/gradle.yml
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy/io.micronaut.internal.build.gradle-plugin.gradle
  - openapi-plugin/build.gradle
---

# Development

## Tooling

- Gradle wrapper (`./gradlew`); the root build uses `io.micronaut.build.shared.settings` 8.0.0 and typesafe project accessors (`projects.micronautMinimalPlugin`).
- JDK: CI uses GraalVM Community, Java 25 (`.github/workflows/gradle.yml`). Docker and GraalVM `native-image` are needed for the tests that use them; tests use availability guards in `AbstractGradleBuildSpec`.
- Sources are Java; tests are Groovy Spock specs using Gradle TestKit. Versions of tools are centralised in `gradle/libs.versions.toml`.

## Commands

| Goal | Command |
|---|---|
| Full verification (CI) | `./gradlew check --no-daemon --continue` |
| One module | `./gradlew :micronaut-docker-plugin:test` |
| Cross-plugin | `./gradlew :functional-tests:test --tests ...` |
| User guide | `./gradlew docs` (output `build/docs`) |
| Publish local test repo | `publishPluginToProjectRepo` (per module, output `build/repo`) |

Module project names are standardised (`micronaut-<module>`), except `functional-tests`.

## Testing conventions

Samples under `samples/` are copied into TestKit builds. Do not hard-code generated output paths in tests; use task properties. The OpenAPI module's tests run with `maxParallelForks = 1`. Predictive test selection is enabled on pull requests (`PREDICTIVE_TEST_SELECTION`).

## Documentation

The guide is the single file `src/docs/asciidoc/index.adoc` (AsciiDoctor attributes include native-build-tools, Kotlin, Micronaut, Gradle and Shadow versions, from `build.gradle`). Javadoc aggregates all plugin modules.

## CI and release

- `gradle.yml` (synced from `micronaut-project-template`; do not edit locally) runs `check`, optional `sonar`, publishes test reports, and on push publishes snapshots (`publishToSonatype docs`) and docs to GitHub Pages `gh-pages`. Other workflows: `graalvm-latest.yml`, `graalvm-dev.yml`, `publish-snapshot.yml`, `release.yml`, `central-sync.yml`, `update-gradle-wrapper.yml`.
- Releases: publish a GitHub release tagged `vX.Y.Z`; the release workflow sets `projectVersion`, publishes docs, opens a BOM-update PR to Micronaut Core and bumps to the next snapshot; Maven Central publishing is then triggered manually (`MAINTAINING.md`). A vulnerability audit (`.github/scripts/vulnerability-audit.sh`) blocks GA releases.
- Dependency updates arrive through Renovate and the `micronaut-build` automation.

## Anti-patterns (from `AGENTS.md`)

No network/Docker/native-image work at configuration time; do not duplicate lower-level plugin logic in `gradle-plugin`; keep docs aligned with samples and tests.
