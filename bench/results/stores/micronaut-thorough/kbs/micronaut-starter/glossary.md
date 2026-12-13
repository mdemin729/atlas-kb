---
title: Glossary
summary: Project-specific terms in micronaut-starter - Launch, mn, feature, application type, GeneratorContext, Rocker, OutputHandler.
order: 80
sources:
  - starter-core/src/main/java/io/micronaut/starter/feature/Feature.java
  - starter-core/src/main/java/io/micronaut/starter/application/ApplicationType.java
  - starter-core/src/main/java/io/micronaut/starter/io/OutputHandler.java
---

# Glossary

| Term | Meaning |
|---|---|
| Micronaut Launch | The hosted web/API product (`launch.micronaut.io`, UI at `micronaut.io/launch`) backed by `starter-api` |
| `mn` | The CLI executable from `starter-cli` |
| Feature | A `Feature` bean that changes the generated project (dependencies, config, templates); selected by unique name |
| Application type | `ApplicationType`: `default`, `cli`, `function`, `grpc`, `messaging` |
| `AvailableFeatures` | Per-application-type registry of selectable features, looked up by type name |
| `DefaultFeature` | Feature auto-added when `shouldApply` holds for the options |
| `FeaturePhase` | Ordering constants controlling when `apply` runs |
| `FeatureContext` | Mutable feature selection during resolution |
| `GeneratorContext` | Final features, options and templates collected during generation |
| `OutputHandler` | Destination for rendered templates (file system, zip, map) |
| Rocker | Compile-time Java template engine used for all generated files |
| Community feature | Feature contributed by third parties (`isCommunity()`) |
| Preview feature | Feature subject to change (`isPreview()`) |
| `micronaut-cli.yml` | Metadata file generated into projects so `mn` knows language, build tool, features |
| CodeGenCommand | `mn` subcommand available only inside an existing generated project |
