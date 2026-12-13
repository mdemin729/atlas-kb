---
title: Development, testing and release
summary: Building micronaut-openapi with Gradle, the convention plugins in buildSrc, test suites (Spock, kapt/ksp, Spring, JAX-RS, generator, Python), CI workflows and publishing.
order: 90
sources:
  - settings.gradle.kts
  - gradle.properties
  - gradle/libs.versions.toml
  - buildSrc/src/main/kotlin
  - .github/workflows/gradle.yml
  - .github/workflows/python.yml
  - .github/workflows/release.yml
  - README.md
---

# Development, testing and release

## Tooling

- **Gradle** with Kotlin DSL. Settings use the `io.micronaut.build.shared.settings` plugin (version `8.1.5`), which imports the Micronaut version catalogs: `mn`, `mnSecurity`, `mnViews`, `mnSerde`, `mnData`, `mnSpring` and others (`settings.gradle.kts`).
- **JDK**: CI builds with GraalVM CE, Java `25` (`.github/workflows/gradle.yml`). `.sdkmanrc` pins the local SDK.
- Library versions are in `gradle/libs.versions.toml`, for example `managed-swagger`, `openapi-generator`, `micronaut`, and the `js-*` versions of the UI bundles.
- Project version and group: `gradle.properties` (`projectVersion=7.3.2`, `projectGroup=io.micronaut.openapi`).

## Convention plugins (`buildSrc/src/main/kotlin`)

| Plugin | Used by |
|---|---|
| `io.micronaut.build.internal.openapi-base` | all |
| `io.micronaut.build.internal.openapi-module` | `openapi` (adds `micronaut-module-info`, parent module `micronaut-openapi-annotations`) |
| `io.micronaut.build.internal.openapi-simple-module` | `openapi-annotations`, `openapi-common`, `openapi-adoc`, `openapi-generator` |
| `io.micronaut.build.internal.openapi-{java,kotlin-kapt,kotlin-ksp}-generator-test-suite` | `test-suite-*-generator-*`. Registers `generateOpenApi` (`OpenApiGeneratorTask`) |
| `io.micronaut.build.internal.openapi-test-java` | processor test suites |
| `io.micronaut.build.internal.openapi-example-{java,groovy,kotlin,python}` | `docs-examples:*` |

Custom tasks:

- `OpenApiGeneratorTask` runs `javaexec` on `io.micronaut.openapi.testsuite.GeneratorMain`.
- `RemoteDownloadTask` downloads the UI bundles from `cdn.jsdelivr.net`. `./gradlew :micronaut-openapi:downloadResources` fetches all of them.

## Common commands

```bash
./gradlew check                      # all tests + checkstyle etc. (what CI runs, with jacocoReport)
./gradlew :micronaut-openapi:test    # processor tests (Spock, parallel forks, 2 GB heap)
./gradlew :micronaut-openapi-generator:test
./gradlew :test-suite-server-generator-java:test
./gradlew docs                       # user guide from src/main/docs/guide
```

Project paths follow the standardized names (`:micronaut-openapi`, `:micronaut-openapi-generator`, ...) because `useStandardizedProjectNames = true`. Test-suite and example paths keep their directory names.

## Tests

| Location | What it covers |
|---|---|
| `openapi/src/test` | Most processor tests. Spock specs compile Java, Groovy and Kotlin sources in-process (the `micronaut.openapi.test.processor.classpath` system property gives the compiler its classpath) and assert on `Utils.testReference`. The test classpath includes security, management, session, serde, rxjava3, data, validation, protobuf and several nullability-annotation libraries. |
| `openapi-generator/src/test` + `testFixtures` | Codegen unit tests. Kotlin output is compiled with `kotlin-compile-testing`. |
| `test-suite-{client,server}-generator-{java,kotlin-kapt,kotlin-ksp}` | Generate from `spec.yaml`, compile, run. The server suite also runs the processor over the generated code (`-Dmicronaut.openapi.views.spec=swagger-ui.enabled=true`). |
| `test-suite-spring-{java,kotlin-kapt,kotlin-ksp}` | Processor on Spring Boot apps through micronaut-spring annotation mapping |
| `test-suite-jaxrs-java` | Processor on JAX-RS annotated resources |
| `docs-examples:*` | Snippets included in the guide, in Java, Groovy, Kotlin (kapt/ksp) and Python |

Python examples run only when the `python-ci` Gradle property is set. The `Python CI` workflow (`.github/workflows/python.yml`) runs them on GraalVM. The Python compiler takes the OpenAPI visitor as a normal `implementation` dependency.

Debugging annotation processing: `gradle.properties` has commented-out switches (`org.gradle.debug`, `kotlin.compiler.execution.strategy=in-process`, KSP/KAPT options) and a `kotlin.daemon.jvmargs` block with `--add-opens` that kapt needs on newer JDKs.

## CI and publishing

| Workflow | Trigger | Does |
|---|---|---|
| `gradle.yml` (Java CI) | push / PR to `main`, `master`, `N.N.x` | `./gradlew check jacocoReport`, Sonar, binary-compat report. On push: `publishToSonatype docs` (snapshots) and GitHub Pages docs. Then calls `graalvm-latest.yml` (native) and `python.yml`. |
| `graalvm-latest.yml` | called by `gradle.yml` | Native-image tests on the latest GraalVM |
| `graalvm-dev.yml` | schedule (Saturdays, gated to every other week) | Native-image tests on GraalVM dev builds |
| `python.yml` | called by `gradle.yml` | Python example tests (`pythonCheck`) |
| `release.yml` | GitHub `release` event | Release to Maven Central and publish docs (README: tag must start with `v`) |
| `central-sync.yml` | `workflow_dispatch` | Maven Central sync |
| `publish-snapshot.yml` | `workflow_dispatch` | Manual snapshot publish |
| `sonatype.yml` (Vulnerability Audit) | pull request | Dependency vulnerability audit (`.github/scripts/vulnerability-audit.sh`) |
| `sonar-pr.yml` | `workflow_dispatch` / PR-related events | Sonar analysis for PRs |

Workflow files carry a header saying they are synced from `micronaut-projects/micronaut-project-template` and should be edited there. Secrets such as Sonatype credentials, the Sonar token and the Develocity keys are provided as GitHub secrets. Their names appear in the workflow files.

## Binary compatibility

`openapi-common` applies `io.micronaut.build.internal.binary-compatibility-check`. Accepted API breaks are listed in `config/accepted-api-changes.json`. The BOM (`openapi-bom/build.gradle.kts`) suppresses some version-regression checks (freemarker, swagger, slf4j, jakarta-validation-api, `micronaut-openapi-generator`).
