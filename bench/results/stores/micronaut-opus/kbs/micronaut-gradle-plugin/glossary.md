---
title: Glossary
summary: Definitions of project-specific terms such as micronautBoms, automatic dependency, runtime, build strategy, layer, AOT, CRaC, Test Resources, mn catalog and -DUMMY versions.
order: 100
sources:
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautComponentPlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/internal/AutomaticDependency.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautRuntime.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/docker/DockerBuildStrategy.java
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/model/LayerKind.java
  - platform-catalog-plugin/src/main/java/io/micronaut/gradle/catalog/MicronautCatalogSettingsPlugin.java
  - buildSrc/src/main/groovy/io.micronaut.internal.build.gradle-plugin.gradle
---

# Glossary

| Term | Meaning |
|---|---|
| **Micronaut** | JVM framework that does dependency injection at compile time via annotation processors; the plugins exist to wire those processors and runtime modules into Gradle |
| **Micronaut Platform** | The BOM / version catalog `io.micronaut.platform:micronaut-platform` that pins versions of all Micronaut modules |
| **`micronautBoms`** | Non-resolvable configuration created by `MicronautBasePlugin`; holds the platform BOM and is extended by compile, processor and `developmentOnly` configurations |
| **`mn` catalog** | Version catalog created by the `io.micronaut.platform.catalog` settings plugin; automatic dependencies look versions up in it |
| **Automatic dependency** | A dependency the plugin adds on the user's behalf (`AutomaticDependency`); can be suppressed with `micronaut.ignoredAutomaticDependencies` and versioned via DSL/Gradle properties |
| **Component plugin** | `io.micronaut.component` — common configuration for both libraries and applications |
| **Minimal plugins** | `io.micronaut.minimal.application` / `.minimal.library`: Micronaut support without Docker or GraalVM |
| **Runtime** (`MicronautRuntime`) | Selected server or function target (`NETTY`, `JETTY`, `LAMBDA_PROVIDED`, `ORACLE_FUNCTION`, …) that determines added dependencies and Docker build strategy |
| **Test runtime** (`MicronautTestRuntime`) | Test framework choice (`JUNIT_5`, `SPOCK_2`, `KOTEST_4`, `KOTEST_5`) |
| **Serialization** (`MicronautSerialization`) | `SERDE_JACKSON` or `JACKSON` runtime JSON implementation added automatically |
| **Docker build strategy** | `DEFAULT`, `LAMBDA`, `ORACLE_FUNCTION`; controls Dockerfile shape |
| **Layer** (`LayerKind`) | One slice of a Docker image: `LIBS`, `SNAPSHOT_LIBS`, `PROJECT_LIBS`, `APP`, `EXPANDED_RESOURCES` |
| **Runner jar** | `runnerJar` / `optimizedRunner*Jar`: main classes with a manifest `Class-Path` pointing at `libs/`, used inside images |
| **`developmentOnly`** | Configuration for dependencies only on the `run` classpath (not packaged) |
| **AOT** | Micronaut AOT: build-time analysis that generates optimized classes; run through `io.micronaut.aot.cli.Main` |
| **JIT vs NATIVE** (`OptimizerIO.TargetRuntime`) | The two AOT targets: optimized JVM jar vs input for GraalVM native image |
| **native-build-tools** | GraalVM's official Gradle plugin (`org.graalvm.buildtools.native`), which `io.micronaut.graalvm` applies |
| **Native Lambda** | AWS Lambda running a native executable on the provided runtime; `micronaut.nativeLambda` picks the runtime main class |
| **CRaC** | Coordinated Restore at Checkpoint: snapshot a warmed-up JVM and restore it for fast startup; implemented with an Azul Zulu CRaC JDK in Docker |
| **Test Resources** | Micronaut module that provisions test dependencies (e.g. databases) through a separate server process |
| **Standalone / shared server** | Test Resources server that outlives the build (`startTestResourcesService` alone, or `sharedServer=true`) |
| **Settings directory** | Directory with `test-resources.properties` telling clients how to reach the Test Resources server |
| **`-DUMMY` version** | Version suffix replacing `-SNAPSHOT` in the local repos used by TestKit tests, to avoid clashing with real snapshots |
| **TestKit** | Gradle's API for running real builds in tests; used via `AbstractGradleBuildSpec` |
| **Template-synced files** | Workflows and config copied from `micronaut-project-template`; local edits get overwritten |
