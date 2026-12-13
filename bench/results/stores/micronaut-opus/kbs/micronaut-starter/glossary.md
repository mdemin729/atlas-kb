---
title: Glossary
summary: Definitions of project-specific terms - Launch, starter, feature, default/one-of/community feature, application type, generator context, output handler, micronaut-cli.yml, Pyronaut, runtime shell.
order: 100
sources:
  - starter-core/src/main/java/io/micronaut/starter/feature/Feature.java
  - starter-core/src/main/java/io/micronaut/starter/application/ApplicationType.java
  - starter-core/src/main/java/io/micronaut/starter/options/BuildTool.java
  - src/main/docs/guide/communityFeature.adoc
---

# Glossary

| Term | Meaning |
|---|---|
| **Micronaut Launch** | The public web product for generating projects: API at `launch.micronaut.io`, UI at `micronaut.io/launch`. Implemented by `starter-api` + `starter-web-netty`. |
| **Starter** | This repository / the generator as a whole (`io.micronaut.starter` group). |
| **mn** | The CLI executable built from `starter-cli` (Gradle project `micronaut-cli`). |
| **Application type** | `ApplicationType` enum: `default`, `cli`, `function`, `grpc`, `messaging`. Selects the feature universe and default features. |
| **Feature** | A `@Singleton` implementing `Feature` that contributes to a generated project; identified by `getName()`. See [Feature system](components/feature-system.md). |
| **Default feature** | `DefaultFeature` applied automatically when `shouldApply(...)` is true (e.g. `gitignore`, the build feature). |
| **One-of feature** | `OneOfFeature`; only one feature of a family may be present (validated by `OneOfFeatureValidator`). |
| **Visible / hidden feature** | `isVisible()`; hidden features are not offered to users but can be added by defaults or other features. |
| **Community feature** | Adds a library not maintained by the Micronaut Foundation (Agorapulse, Camunda, JobRunr, ...). |
| **Preview feature** | `isPreview()`; feature subject to change. Unrelated to the `/preview` endpoint. |
| **Feature phase** | `FeaturePhase` order constants that control processing order (`LANGUAGE`, `TEST`, `BUILD`, ...). |
| **AvailableFeatures** | Named bean per application type listing the features that `supports` it. |
| **FeatureContext** | Phase-1 state: options and the mutable feature list during `processSelectedFeatures`. |
| **GeneratorContext** | Phase-2 state: final features plus everything they contribute (templates, dependencies, build plugins, configuration). |
| **Options** | Language, test framework, build tool, JDK version, framework and extra options for one generation. |
| **OutputHandler** | Where rendered files go: `ZipOutputHandler` (download), `MapOutputHandler` (preview/diff, in memory), `FileSystemOutputHandler` (CLI). |
| **Rocker template** | Type-safe template (`*.rocker.raw`) compiled to Java at build time; used for most generated files. |
| **Coordinate** | A Maven groupId/artifactId/version for generated builds, resolved from `gradle/templates.versions.toml` via `StarterCoordinates`. |
| **templateLibs** | Gradle accessor for `gradle/templates.versions.toml` — versions for generated projects. |
| **micronaut-cli.yml** | File written into each generated Micronaut project describing its options and features; enables context-sensitive `mn` code-gen commands. |
| **Code-gen command** | `CodeGenCommand` subclass (`create-controller`, `create-bean`, ...) only available inside a generated project when `applies()` is true. |
| **Pyronaut** | `BuildTool.PYRONAUT` — the Python build option (`pyproject.toml`, `dist/*.whl`) used with `Language.PYTHON` and `TestFramework.PYTEST`. |
| **Runtime shell** | One of the modules packaging `starter-api` for a runtime: Netty, Servlet, AWS Lambda, Azure Functions, GCP Functions. |
| **Generated** | Analytics payload describing a generated project, posted to `/analytics/report`. |
| **RequestInfo** | Per-request info (server URL, path, locale, User-Agent) injected into API controllers for links and localisation. |
