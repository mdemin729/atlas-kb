---
title: starter-core (generator engine)
summary: How the feature model, ContextFactory, GeneratorContext, templates and output handlers in starter-core turn user options into a generated Micronaut project.
order: 20
sources:
  - starter-core/build.gradle
  - starter-core/src/main/java/io/micronaut/starter/application/ContextFactory.java
  - starter-core/src/main/java/io/micronaut/starter/application/generator/DefaultProjectGenerator.java
  - starter-core/src/main/java/io/micronaut/starter/feature/Feature.java
  - starter-core/src/main/java/io/micronaut/starter/application/ApplicationType.java
  - starter-core/src/main/java/io/micronaut/starter/io/OutputHandler.java
---

# starter-core (generator engine)

Published as `io.micronaut.starter:micronaut-starter-core` (README badge, `docs/guide/starterImpls.adoc`). It contains no HTTP server or CLI; both front ends depend on it.

## Public surface

| Type | Purpose |
|---|---|
| `ProjectGenerator` / `DefaultProjectGenerator` | `generate(...)` and `createGeneratorContext(...)` entry points |
| `ContextFactory` | Resolves selected features into a `FeatureContext`, then a `GeneratorContext` |
| `Feature` (and many sub-interfaces in `feature/`) | Unit of capability, `@Indexed` |
| `ApplicationType` | Enum `DEFAULT`, `CLI`, `FUNCTION`, `GRPC`, `MESSAGING` (names lowercased for URLs and bean qualifiers) |
| `Options`, `Language`, `BuildTool`, `TestFramework`, `JdkVersion` | User choices (`options/`) |
| `OutputHandler` | Sink: `FileSystemOutputHandler`, `ZipOutputHandler`, `MapOutputHandler` |
| `Template` family | `RockerTemplate`, `PropertiesTemplate`, `BinaryTemplate`, `Config4kTemplate`, `DefaultTemplate` |
| `FeatureDiffer` (`diff/`) | Computes diffs between generated outputs (used by API `/diff` and CLI `feature-diff`) |
| `Generated`, `SelectedFeature` (`analytics/`) | Payload reported to the analytics service |
| `GitHubApiOperations` (`client/github/v3`) | Declarative HTTP client for GitHub |

## Generation pipeline

1. `DefaultProjectGenerator.createGeneratorContext` fetches the `AvailableFeatures` bean whose name equals the application type name (`Qualifiers.byName(applicationType.getName())`). Implementations include `DefaultAvailableFeatures`, `CliAvailableFeatures`, `FunctionAvailableFeatures`, `GrpcAvailableFeatures`, `MessagingAvailableFeatures`.
2. `ContextFactory.createFeatureContext` looks each requested name up (unknown names raise `IllegalArgumentException("The requested feature does not exist: ...")`), infers language (`Language.infer`), picks the build tool and test framework defaults from the language, adds `DefaultFeature`s, and runs `FeatureValidator.validatePreProcessing`.
3. `createGeneratorContext` validates the project name, calls `processSelectedFeatures` on features (they may add/exclude others), computes final features and runs post-processing validation.
4. `generate` sorts feature names, adds `micronaut-cli.yml` for Micronaut projects, calls `generatorContext.applyFeatures()` (each feature's `apply`, ordered by `FeaturePhase`), then renders every template to the `OutputHandler` via `TemplateRenderer`. A render error aborts with the original exception.

## Non-obvious points

- Dependency coordinates are resolved through `DefaultCoordinateResolver`; `buildSrc/.../CoordinatesSourceGenerator.java` and the `io.micronaut.internal.starter.coordinates` plugin generate coordinate sources, and `micronautVersionInfo` (`WriteMicronautVersionInfoTask`) writes version info resources from the BOM (including `micronaut-core`, `micronaut-logging`, `micronaut-grpc`, `micronaut-picocli`).
- `Feature.isPreview()` and `isCommunity()` mark non-stable and community features; `MicronautCommunityFeatureValidator` exists for the latter.
- `starter-core` exposes `io.micronaut:micronaut-http-client`, `jgit`, `java-diff-utils`, `snakeyaml` and `rocker-runtime` as `api` dependencies (`starter-core/build.gradle`).
- `graalvm/RockerTemplateReflectionFeature.java` registers Rocker templates for native-image reflection.

See [flows](flows.md) for the sequence, [glossary](glossary.md) for terms.
