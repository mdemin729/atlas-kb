---
title: Development, testing and release
summary: Building with Gradle and Java 25, buildSrc convention plugins and generated sources, test module layout, GitHub Actions CI, snapshot deployments and the multi-channel release pipeline.
order: 90
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - buildSrc/src/main/groovy/io.micronaut.internal.starter.convention.gradle
  - buildSrc/src/main/groovy/io.micronaut.internal.starter.base-module.gradle
  - buildSrc/src/main/groovy/io.micronaut.internal.starter.coordinates.gradle
  - gradle/templates.versions.toml
  - .github/workflows/gradle.yml
  - .github/workflows/gradle-func.yml
  - .github/workflows/release.yml
  - .github/workflows/gcr-snapshot.yml
---

# Development, testing and release

## Tooling

| Item | Value | Source |
|---|---|---|
| Build | Gradle wrapper, settings plugin `io.micronaut.build.shared.settings` 8.0.0-M18 | `settings.gradle` |
| JDK | Toolchain Java 25 for all modules | `buildSrc/src/main/groovy/io.micronaut.internal.starter.convention.gradle` |
| Versions | `projectVersion=5.2.8`, `micronautVersion=5.2.8` (platform), `micronautCoreVersion=5.2.25`, `groovyVersion=5.0.5`, `spockVersion=2.4-groovy-5.0`, `rockerVersion=2.4.0` | `gradle.properties` |
| Tests | Spock (Groovy) specs, Micronaut Test; `forkEvery = 100`, half the CPUs in parallel, 2 GB heap | convention plugin |
| Style | Checkstyle (`config/checkstyle`), Spotless with license header (`config/spotless.license.java`) | `config/` |
| Native | GraalVM 25 for `micronaut-cli:nativeCompile`, `test-suite-graal:nativeTest` | workflows |

Gradle caching and parallel execution are on (`org.gradle.caching=true`, `org.gradle.parallel=true`). Builds report to Develocity (`ge.micronaut.io`).

## buildSrc convention plugins

| Plugin id | Applied by | Does |
|---|---|---|
| `io.micronaut.internal.starter.base-module` | all | Repositories (Maven Central + Sonatype snapshots), group/version, forces `micronaut-core-bom` to `micronautCoreVersion`, Groovy/Spock versions |
| `io.micronaut.internal.starter.convention` | most | Micronaut platform BOM, `micronaut-inject-java` processor, Java 25 toolchain, test settings |
| `io.micronaut.internal.starter.published-module` | core, api, cli, aws-cdk | Maven publishing via the Micronaut build plugin, Java 25 source/target |
| `io.micronaut.internal.build.starter-openapi-module` | api, aws-cdk | Writes `openapi.properties` (Swagger UI, ReDoc, RapiDoc, OpenAPI Explorer enabled) and passes it to the compiler |
| `io.micronaut.internal.build.starter-cli-module` | cli | Shadow JAR, man pages, bash completion, distribution, SDKMAN! vendor plugin |
| `io.micronaut.internal.starter.coordinates` | core | `generateCoordinateUtils` → `StarterCoordinates` from `gradle/templates.versions.toml` |
| `io.micronaut.internal.starter.test-module` | test-* | Test-only modules |
| `io.micronaut.internal.starter.aggregator` | root | Aggregation (docs etc.) |

Generated sources to be aware of: Rocker output in `starter-core/src/generated/rocker` and `starter-cli/src/generated/rocker`; `build/generated-sources/coordinates`; `build/version-info/micronaut-versions.properties`.

**Two version catalogs:** `gradle/templates.versions.toml` (accessor `templateLibs`) pins versions that end up *in generated projects* and the Micronaut Gradle plugin used by this build; it is not the build's own dependency catalog.

## Common commands

```bash
./gradlew check                                  # unit tests + checkstyle (as CI, minus functional suites)
./gradlew starter-core:test --tests '*CdkFeatureSpec'
./gradlew starter-web-netty:run                  # Launch API on http://localhost:8080
./gradlew micronaut-cli:assemble                 # JVM CLI distribution, then build/exploded/bin/mn
./gradlew micronaut-cli:nativeCompile [-Pmusl]   # native mn
./gradlew test-features:test                     # functional: generate and build projects
./gradlew :test-suite-graal:nativeTest
./gradlew docs                                   # Asciidoc guide from src/main/docs
```

## Test modules

| Module | Focus |
|---|---|
| `starter-core/src/test` | Unit specs per feature (assert build files, config, templates) |
| `starter-api/src/test`, `starter-web-*/src/test`, function shells | Controller and deployment-shell tests, OpenAPI, analytics reporting |
| `starter-cli/src/test` | CLI command specs (some use Testcontainers) |
| `test-core`, `test-features`, `test-buildtool`, `test-cli`, `test-aws`, `test-cloud` | Functional tests that generate projects and run their builds; slow, run in `gradle-func.yml` |
| `test-utils` | Shared helpers, e.g. `io.micronaut.starter.test.github.WorkflowSpec` (uses `GitHubApiClient`) |
| `test-suite-graal` | Native-image tests |

## CI workflows (`.github/workflows`)

| Workflow | Trigger | Does |
|---|---|---|
| `gradle.yml` (Java CI) | push/PR on `N.N.x` branches | `check` excluding functional suites; assemble and smoke-test `mn --version`; on push publish snapshots to Sonatype and docs to GitHub Pages |
| `gradle-func.yml` | push/PR on `N.N.x` | Functional suites `test-cli`, `test-core`, `test-aws`, `test-features`, `test-cloud`, `test-buildtool` |
| `python.yml` | push/PR on `N.N.x` | `micronaut-cli:test --tests '*CreateAppCommandSpec'` for Python generation |
| `mn-{linux,macos,windows}-snapshot.yml` | push/PR on `N.N.x` | Build native `mn` snapshots |
| `graalvm-dev.yml`, `graalvm-latest.yml` | cron weekdays / `master` | Native tests against GraalVM builds |
| `gcr-snapshot.yml` | push to `5.2.x` | Test, build Docker image, push to GCR, deploy Cloud Run with `HOSTNAME=snapshot.micronaut.io` |
| `aws-lambda-snapshot.yml` | push to `5.2.x` | `buildNativeLambda`, deploy to `micronaut-starter-snapshot` |
| `gcf-snapshot.yml` | push to `5.2.x` | Deploy `starter-gcp-function` shadow JAR as gen2 function |
| `azure-function-snapshot.yml` | push to `azure-function-deploy` | Deploy Azure Function app `micronaut-starter` |
| `release.yml` | GitHub release published | See below |
| `mavenCentral.yml`, `release-manually.yml` | manual | Maven Central sync / manual release (contents not traced) |

## Release pipeline

```mermaid
flowchart TD
  rel["GitHub release published (tag vX.Y.Z)"]
  build["build: check versions are not snapshots,<br/>assemble CLI, publish to Maven Central,<br/>upload micronaut-cli zip, docs to gh-pages"]
  natives["linux / macos / macos-arm / windows:<br/>native mn, smoke test create-app, upload zips"]
  gcr["gcr: Docker image, Cloud Run<br/>micronaut-starter-latest and per-version"]
  sdk["sdkman: sdkRelease"]
  brew["homebrew: update Casks/micronaut.rb"]
  choco["chocolatey: pack and push micronaut"]
  back["backtosnapshots: bump core and platform<br/>to next snapshot in gradle.properties"]
  rel --> build
  build --> natives
  build --> gcr
  natives --> sdk
  natives --> brew
  natives --> choco
  sdk --> back
  gcr --> back
  brew --> back
  choco --> back
```

Pre-release guards are Gradle tasks registered in the root `build.gradle`: `projectVersionNotSnapshot`, `micronautCoreNotSnapshot`, `micronautPlatformNotSnapshot`; post-release, `micronautCoreNextSnapshot` and `micronautPlatformNextSnapshot` rewrite `gradle.properties`. The `README.md` describes the human side: publish the drafted GitHub release with a `v`-prefixed tag and monitor the workflow.
