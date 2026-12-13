---
title: Development, testing and release
summary: Gradle build layout, convention plugins, JDK 25 toolchain, the per-backend test suites sharing test-suite-tck, static analysis (NullAway, Checkstyle, Sonar), and the GitHub Actions CI/release workflows.
order: 90
sources:
  - settings.gradle.kts
  - build.gradle.kts
  - gradle.properties
  - gradle/libs.versions.toml
  - buildSrc/src/main/groovy
  - test-suite-tck/README.md
  - test-suite-java/build.gradle.kts
  - test-suite-bytecode/build.gradle.kts
  - test-suite-bytecode-jdk/build.gradle.kts
  - test-suite-kotlin/build.gradle.kts
  - .github/workflows/gradle.yml
  - .sdkmanrc
  - README.md
---

# Development, testing and release

## Tooling

| Item | Value | Evidence |
|---|---|---|
| Build | Gradle (wrapper), Kotlin DSL, `TYPESAFE_PROJECT_ACCESSORS` | `settings.gradle.kts:35` |
| Shared Micronaut build | `io.micronaut.build.shared.settings` 8.1.2; imports the Micronaut, micronaut-data and micronaut-validation catalogs | `settings.gradle.kts:8-41` |
| JDK | 25 (`java=25.0.1-graal` in `.sdkmanrc`; CI matrix `java: ['25']`) | `.sdkmanrc`, `.github/workflows/gradle.yml:32` |
| Output bytecode level | Java 17 (ASM `V17`, JDK writer `--release 17`) | see [Bytecode backends](components/bytecode-backends.md) |
| Group / version | `io.micronaut.sourcegen` / `2.2.4` | `gradle.properties:1-2` |
| Micronaut | core `5.2.5`, platform `5.1.5` | `gradle/libs.versions.toml:16-17` |

Gradle runs with parallel execution and build caching on, and the configuration cache off (`gradle.properties:10-14`).

## Commands

| Goal | Command |
|---|---|
| Build and run all checks (what CI runs) | `./gradlew check jacocoReport` |
| Build docs (Asciidoc guide in `src/main/docs/guide`) | `./gradlew docs` |
| Publish snapshot | `./gradlew publishToSonatype` (CI only, needs Sonatype credentials) |
| Static analysis | `./gradlew sonar` (CI only, needs `SONAR_TOKEN`) |

## Convention plugins (buildSrc)

| Plugin id | Applies | Used by |
|---|---|---|
| `io.micronaut.build.internal.sourcegen-base` | `mavenCentral()` repository | everything |
| `io.micronaut.build.internal.sourcegen-module` | base + `io.micronaut.build.internal.module` (publishing, binary-compat checks, Checkstyle/Spotless) + nullaway; sets `parentModuleId = io.micronaut.sourcegen:micronaut-sourcegen-annotations` | every published `sourcegen-*` module |
| `io.micronaut.build.internal.sourcegen-nullaway` | Error Prone with `NullAway` and `MissingOverride` at ERROR for `io.micronaut.sourcegen` packages; disabled for test tasks and the TCK | via module plugin |
| `io.micronaut.build.internal.sourcegen-testsuite` | `io.micronaut.build.internal.common`, JUnit Platform, Checkstyle off, Sonar skipped | every `test-suite-*` project |

The root `build.gradle.kts` removes `test-suite*` projects from Javadoc and JaCoCo aggregation. `test-suite-java` and `test-suite-bytecode` generate classes with the same names, which would break the aggregate report. It also excludes `**/io/micronaut/sourcegen/bytecode/tck/**` from Sonar.

## Test strategy

Testing happens on three levels.

### 1. Module unit tests
Every module has its own tests under `src/test`. Examples: `sourcegen-generator-java` uses Google `compile-testing`, Truth and Jimfs. `sourcegen-bytecode-writer` uses the IntelliJ Java decompiler (`com.jetbrains.intellij.java:java-decompiler-engine`, fetched from the JetBrains repository declared in `sourcegen-bytecode-writer/build.gradle.kts:5-9`) to compare bytecode output.

### 2. Bytecode writer TCK
Each writer module runs `ByteCodeWriterTck` from `sourcegen-bytecode-writer-tck` (`AsmByteCodeWriterTckTest`, `JdkByteCodeWriterTckTest`).

### 3. Annotation-processor test suites
These projects compile real fixtures through a real processor path:

```mermaid
flowchart LR
    tck["test-suite-tck sources<br/>not a Gradle project"]
    customGen["test-suite-custom-generators<br/>custom TypeElementVisitors"]
    customAnn["test-suite-custom-annotations"]
    tsJava["test-suite-java<br/>backend java"]
    tsAsm["test-suite-bytecode<br/>backend bytecode"]
    tsJdk["test-suite-bytecode-jdk<br/>backend bytecode-jdk"]
    tsKotlin["test-suite-kotlin<br/>KSP"]
    customGenKt["test-suite-custom-generators-kotlin"]
    tck --> tsJava
    tck --> tsAsm
    tck --> tsJdk
    tsAsm -->|"sources reused"| tsJdk
    customGen --> tsJava
    customGen --> tsAsm
    customGen --> tsJdk
    customGen --> tsKotlin
    customGenKt --> tsKotlin
    customAnn --> customGen
```

| Suite | Processor path | `sourcegen.backend` |
|---|---|---|
| `test-suite-java` | `sourcegen-generator-java`, custom generators, micronaut-data and validation processors; incremental processing enabled | `java` |
| `test-suite-bytecode` | `micronaut-inject-java`, `sourcegen-generator-bytecode`, custom generators | `bytecode` |
| `test-suite-bytecode-jdk` | `micronaut-inject-java`, `sourcegen-generator-bytecode-jdk`, custom generators; passes `-Amicronaut.sourcegen.bytecode.jdk.sourcepath=…` for the shared source roots | `bytecode-jdk` |
| `test-suite-kotlin` | KSP: `micronaut-inject-kotlin`, `sourcegen-generator-kotlin`, both custom generator projects, validation processor | (not set) |

`test-suite-tck/` holds shared fixtures and tests. Each Java backend suite adds them to its own source sets, so they are processed and run once per backend. When a test cannot pass on one backend, it stays in the TCK and is disabled with `@DisabledIfSystemProperty(named = "sourcegen.backend", …)` and a reason, rather than copied into a backend-specific file (`test-suite-tck/README.md`). `test-suite-groovy` exists but is commented out in `settings.gradle.kts:30`.

The custom generator projects contain the visitors registered in their `META-INF/services/io.micronaut.inject.visitor.TypeElementVisitor` (for example `GenerateMyBean1Visitor`, `GenerateLambdaVisitor`, `GenerateGenericBridgesVisitor`). Together they cover most model features and also provide the examples the guide links to.

## CI and release (GitHub Actions)

| Workflow | File | What it does |
|---|---|---|
| Java CI | `.github/workflows/gradle.yml` | On push/PR to `master`, `main`, `N.N.x`: GraalVM JDK 25, `./gradlew check jacocoReport`, Sonar if a token is set, test report, binary-compat report artifact. On push it also publishes snapshots (`publishToSonatype docs`) and docs to GitHub Pages (`gh-pages`). Native tests follow through `graalvm-latest.yml` |
| GraalVM Latest / Dev CI | `graalvm-latest.yml`, `graalvm-dev.yml` | native/GraalVM test matrices |
| Release | `release.yml` | runs when a GitHub release is published (tag `vX.Y.Z`): vulnerability audit, pre-release, publish to Sonatype OSSRH, upload artifacts and SHA-256 sums, generate docs, publish to GitHub Pages |
| Maven Central Sync | `central-sync.yml` | manual follow-up that publishes to Maven Central |
| Publish snapshot release | `publish-snapshot.yml` | `./gradlew publishToSonatype` |
| Sonar PR, Vulnerability Audit, Files sync, Update Gradle Wrapper | `sonar-pr.yml`, `sonatype.yml`, `files-sync.yml`, `update-gradle-wrapper.yml` | housekeeping |

`gradle.yml` notes it is synced from the `micronaut-project-template` repository and should not be edited locally. The release steps (publish draft release → watch the Release workflow → run Maven Central Sync) are described in `README.md`. Credentials come from GitHub secrets (Sonatype, Sonar, Develocity, GH tokens); their values are not in the repository.

## Repository extras

`.agents/skills/`, `.clinerules/` and `.github/instructions/` contain guidance for AI coding assistants (coding, docs, Gradle conventions and a sourcegen cookbook). They are not part of the build.
