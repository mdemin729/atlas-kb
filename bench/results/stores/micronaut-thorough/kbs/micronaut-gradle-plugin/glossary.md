---
title: Glossary
summary: Definitions of project-specific terms such as micronautBoms, runtime, testRuntime, layers, AOT, CRaC, Test Resources and developmentOnly.
order: 80
sources:
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautExtension.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/MicronautComponentPlugin.java
  - docker-plugin/src/main/java/io/micronaut/gradle/docker/MicronautDockerPlugin.java
---

# Glossary

| Term | Meaning |
|---|---|
| Micronaut Platform BOM | `io.micronaut.platform:micronaut-platform`, imported automatically unless `importMicronautPlatform` is false. |
| `micronautBoms` | Non-resolvable configuration holding BOMs; compile/annotation-processor configurations extend it. |
| `runtime` | `MicronautRuntime` enum selecting the server/packaging target (NETTY, LAMBDA_PROVIDED, ...). |
| `testRuntime` | `MicronautTestRuntime` selecting the test framework (JUnit 5, Spock, Kotest, ...; exact list not enumerated here). |
| `developmentOnly` | Configuration whose dependencies are on the `run` classpath but not packaged. |
| Layer | A group of files in a Docker image (`LayerKind`: LIBS, SNAPSHOT_LIBS, PROJECT_LIBS, APP, EXPANDED_RESOURCES). |
| Runner jar | Thin jar with a `Class-Path` manifest pointing to `libs/`, used in Docker images. |
| AOT | Micronaut ahead-of-time optimizations (`io.micronaut.aot`), run for `JIT` or `NATIVE` targets. |
| CRaC | Coordinated Restore at Checkpoint; `io.micronaut.crac` builds checkpointed Docker images. |
| Test Resources | Micronaut service that provisions test infrastructure; started by `io.micronaut.test-resources`. |
| Shared server | One Test Resources server reused across builds, enabled by `shared.test.resources`. |
| Thin / fat server | `micronaut-test-resources-server-thin` vs bundled `micronaut-test-resources-server`. |
| Component plugin | `io.micronaut.component`, the base of both library and application plugins. |
| TestKit | Gradle's functional-test harness used by `functional-tests` and module tests. |
