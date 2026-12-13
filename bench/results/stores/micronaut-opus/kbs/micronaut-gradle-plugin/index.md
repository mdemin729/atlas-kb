---
title: Micronaut Gradle Plugin
summary: Family of Gradle plugins (io.micronaut.application, .library, .docker, .graalvm, .aot, .test-resources, …) that configure builds of Micronaut applications and libraries.
order: 0
sources:
  - README.md
  - AGENTS.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
---

# Micronaut Gradle Plugin

This repository (`micronaut-projects/micronaut-gradle-plugin`, version 5.1.0, group `io.micronaut.gradle`) builds the official Gradle plugins for [Micronaut](https://micronaut.io) applications and libraries. Users apply a plugin id such as `io.micronaut.application` and get the Micronaut Platform BOM, the right annotation processors, runtime server or cloud-function dependencies, test framework wiring, a tuned `run` task, layered Docker images, GraalVM native images, and optional Micronaut AOT, CRaC, Test Resources, OpenAPI/JSON Schema code generation, configuration validation and OpenRewrite migrations.

It is a multi-project Gradle build with one published plugin artifact per subproject. `minimal-plugin` owns the shared `micronaut { }` extension. Feature plugins (`docker-plugin`, `graalvm-plugin`, `aot-plugin`, `crac-plugin`, `test-resources-plugin`, generator plugins) build on it, and `gradle-plugin` provides the umbrella `io.micronaut.application` / `io.micronaut.library` ids. There is no server or database: the code runs inside users' Gradle builds and drives external tools (Docker, GraalVM `native-image`, the Micronaut AOT CLI, the Test Resources server, code generators).

Main technologies: Java plugin code using the Gradle API (lazy providers, worker API, TestKit), Groovy/Spock tests, the `com.bmuschko` Docker plugin, GraalVM native-build-tools, Micronaut AOT, Micronaut Test Resources build tools, OpenRewrite, tomlj, and GitHub Actions for CI and publishing to the Gradle Plugin Portal and Maven Central.

```mermaid
flowchart LR
  user["Micronaut project build"]
  subgraph repo["micronaut-gradle-plugin"]
    umbrella["io.micronaut.application / library"]
    core["minimal-plugin (micronaut extension)"]
    features["docker, graalvm, aot, crac,<br/>test-resources, openapi, jsonschema,<br/>configuration.validation, openrewrite"]
    catalog["platform.catalog (settings)"]
  end
  maven["Maven Central / Plugin Portal"]
  tools["Docker, GraalVM native-image,<br/>AOT CLI, Test Resources server"]
  user --> umbrella
  user --> catalog
  umbrella --> core
  umbrella --> features
  features --> core
  core -->|"BOM and dependencies"| maven
  features -->|"run / fork"| tools
```

## Pages

- [Architecture](architecture.md) — How the 12 Gradle plugin modules are layered on minimal-plugin, which external tools they drive, the design rules behind them, and how directories map to modules.
- [Interfaces](interfaces.md) — Gradle plugin ids and Maven artifacts this repository publishes, plus the libraries, tool artifacts, container images and services the plugins pull in at build time.
- [minimal-plugin (core)](components/minimal-plugin.md) — The shared micronaut extension, Micronaut version/BOM resolution, automatic annotation-processor and runtime dependencies, test runtimes, Kotlin/Groovy/Lombok handling and run-task tweaks.
- [Docker and CRaC plugins](components/docker-and-crac.md) — How io.micronaut.docker builds layered JVM and GraalVM native images (base images, build strategies, Lambda ZIPs, Dockerfile editing) and how io.micronaut.crac builds checkpointed images on top.
- [GraalVM and AOT plugins](components/graalvm-and-aot.md) — What io.micronaut.graalvm adds on top of GraalVM native-build-tools, and how io.micronaut.aot runs the Micronaut AOT CLI to produce optimized jars, runs, distributions, native binaries and Docker images.
- [Test Resources plugins](components/test-resources.md) — How io.micronaut.test-resources starts, shares, reuses and stops the Micronaut Test Resources server, injects connection settings into tests and run tasks, and how the consumer plugin shares a server across projects.
- [Generator and tooling plugins](components/generator-and-tooling-plugins.md) — OpenAPI and JSON Schema code generation, configuration validation, OpenRewrite recipes and the Micronaut Platform version-catalog settings plugin — extensions, tasks, defaults and how each loads its tool.
- [Runtime flows](flows.md) — Sequence diagrams of what happens when a user applies io.micronaut.application, runs dockerBuild / dockerBuildNative, runs optimizedRun with AOT, and runs tests with Test Resources.
- [Development, testing and release](development.md) — How to build and test the plugins (module tests, TestKit functional tests, Docker/GraalVM guards), the buildSrc conventions, docs generation, and the CI, snapshot, release and Maven Central workflows.
- [Glossary](glossary.md) — Definitions of project-specific terms such as micronautBoms, automatic dependency, runtime, build strategy, layer, AOT, CRaC, Test Resources, mn catalog and -DUMMY versions.
