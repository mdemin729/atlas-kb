---
title: Development, testing and release
summary: Building and testing micronaut-validation with Gradle - modules, test suites per language, the Jakarta Validation TCK, JMH benchmarks, CI workflows, and the release process.
order: 80
sources:
  - settings.gradle
  - build.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - .sdkmanrc
  - buildSrc/src/main/groovy/io.micronaut.build.internal.validation-module.gradle
  - tests/jakarta-validation-tck/build.gradle
  - test-suite-python/build.gradle
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - README.md
---

# Development, testing and release

## Tooling

| Item | Value | Source |
|---|---|---|
| JDK | `java=25.0.1-graal` (GraalVM 25); CI uses Java 25 | `.sdkmanrc`, `.github/workflows/gradle.yml` |
| Build | Gradle wrapper with the `io.micronaut.build.shared.settings` plugin `8.1.2` | `settings.gradle` |
| Version | `projectVersion=5.2.1`, `projectGroup=io.micronaut.validation` | `gradle.properties` |
| Micronaut core | `micronaut = "5.2.3"` (core BOM), plus the reactor, rxjava3 and kotlin catalogs | `gradle/libs.versions.toml`, `settings.gradle` |
| Jakarta Validation API | `managed-validation = "3.1.1"` | `gradle/libs.versions.toml` |
| Code style | Checkstyle (`config/checkstyle/`), Spotless with the license header (`config/spotless.license.java`, `config/HEADER`) | `config/` |

Shared conventions come from `buildSrc`:

- `io.micronaut.build.internal.validation-base`: Maven Central repository, no caching of changing modules
- `io.micronaut.build.internal.validation-module`: applies Micronaut's internal `module` plugin to published modules
- `io.micronaut.build.internal.validation-test-suite`: test-suite projects

`useStandardizedProjectNames` makes the Gradle projects publish as `micronaut-validation`, `micronaut-validation-processor` and `micronaut-validation-bom`. Projects reference each other through type-safe accessors such as `projects.micronautValidationProcessor`.

## Common commands

| Goal | Command |
|---|---|
| Full check, as CI runs it | `./gradlew check jacocoReport --continue` |
| Runtime module tests | `./gradlew :micronaut-validation:test` |
| TCK | `./gradlew :tests:jakarta-validation-tck:test` (depends on `methodsTest2`) |
| Python test suite | `./gradlew pythonCheck -Ppython-ci` |
| Docs | `./gradlew docs` (guide sources in `src/main/docs/guide/`) |
| JMH benchmarks | `./gradlew :micronaut-validation:jmh` (benchmarks in `validation/src/jmh/java`) |

The exact task paths depend on standardized naming. The project path for `tests:jakarta-validation-tck` is as written in `settings.gradle`; how naming applies to it has not been verified.

## Test layout

| Project | What it tests | Notes |
|---|---|---|
| `validation/src/test` | Validator, interceptor, HTTP handler | Groovy/Spock and JUnit 5. Uses Netty server, HTTP client, RxJava3 and Jackson |
| `validation-processor/src/test` | Visitor output, such as `ValidatedParseSpec` and `ValidatedTypeArgumentInheritanceSpec` | Compiles sources in-process via `inject-java-test` and `inject-groovy-test` |
| `test-suite` | Java end-to-end tests, including the documentation snippets | |
| `test-suite-groovy` | Groovy compiler front end | |
| `test-suite-kotlin` | Kotlin via KSP (`kspTest(projects.micronautValidationProcessor)`) | |
| `test-suite-python` | Micronaut's Python front end (`mn.micronaut.inject.python.test`, `micronaut-context-python`) | The processor must be `testImplementation`, because the Python compiler uses the compile classpath as its processor path. Sets `micronaut.python.pool.enabled=false`. Runs only with `-Ppython-ci` |
| `tests/jakarta-validation-tck` | Jakarta Bean Validation TCK `3.0.1` (`jakarta.validation:beanvalidation-tck-tests`) on TestNG with an Arquillian container | `validation.provider=io.micronaut.validation.tck.runtime.TckValidationProvider`. Suites `tck-tests.xml`, `tck-methods.xml` and `tck-methods2.xml`. Method tests are split out because of flaky class loading (comment in the build file). `singleTest` runs one TCK class |

The TCK harness (`tests/jakarta-validation-tck/src/main/java/io/micronaut/validation/tck/`) compiles each TCK deployment archive with the Micronaut annotation processors (`ArchiveCompiler`) and loads it in a `DeploymentClassLoader`. It registers a `jakarta.validation.spi.ValidationProvider` and a test `TypeElementVisitor` through `META-INF/services`.

The multi-language documentation snippets (Java, Kotlin, Groovy, Python) were introduced in release 5.2.0, per the commit log.

## CI workflows (`.github/workflows/`)

Most workflow files say they are synced from `micronaut-project-template` and should not be edited locally.

| Workflow | Trigger | What it does |
|---|---|---|
| `gradle.yml` (Java CI) | push/PR to `master`, `main`, `X.Y.x` | `./gradlew check jacocoReport`, Sonar (if a token is present), test report, binary-compatibility report. On push it also publishes snapshots (`publishToSonatype docs`) and docs to GitHub Pages. It then calls `graalvm-latest.yml` for native tests |
| `python.yml` (Python CI) | same | Detects projects applying `io.micronaut.build.internal.python`, then runs `./gradlew pythonCheck -Ppython-ci` on GraalVM 25.3 |
| `graalvm-latest.yml` | `workflow_call` from `gradle.yml` | Native-image tests |
| `graalvm-dev.yml` | `schedule` (Saturdays, gated to every other week) | Native tests against GraalVM dev builds |
| `release.yml` | `release: published` | Release build and publishing |
| `central-sync.yml` | `workflow_dispatch` | Maven Central sync |
| `sonatype.yml` | `pull_request` | Sonatype-related checks (not inspected in detail) |
| `publish-snapshot.yml`, `sonar-pr.yml` | `workflow_dispatch` | Manual snapshot publish / Sonar on a PR |
| `update-gradle-wrapper.yml` | `schedule` (Saturdays) | Gradle wrapper updates |

`.github/scripts/vulnerability-audit.sh` and `vulnerability-audit-filter.py` support dependency auditing. Their wiring into workflows was not traced.

## Release

From `README.md`:

1. Publish the draft GitHub release. The tag must start with `v`, for example `v5.2.1`.
2. Watch the Release workflow.
3. Trigger the "Maven Central Sync" workflow.

Commits such as `[skip ci] Release v5.2.1` and `chore: Bump version to 5.2.1-SNAPSHOT` show the automated version bumps.

## Repository guidance for AI agents

The repository contains agent-oriented guidance:

- `.agents/skills/*`
- `.clinerules/`
- `.github/instructions/coding.instructions.md`
- `.github/instructions/docs.instructions.md`

These describe the project's coding and docs conventions for assistants. They are not part of the build.
