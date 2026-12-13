---
title: Feature system
summary: How Feature beans are discovered, filtered per application type, added by default, resolved, validated and applied to a GeneratorContext; how to add a new feature.
order: 40
sources:
  - starter-core/src/main/java/io/micronaut/starter/feature/Feature.java
  - starter-core/src/main/java/io/micronaut/starter/feature/DefaultFeature.java
  - starter-core/src/main/java/io/micronaut/starter/feature/FeatureContext.java
  - starter-core/src/main/java/io/micronaut/starter/feature/FeaturePhase.java
  - starter-core/src/main/java/io/micronaut/starter/feature/BaseAvailableFeatures.java
  - starter-core/src/main/java/io/micronaut/starter/feature/OneOfFeature.java
  - starter-core/src/main/java/io/micronaut/starter/feature/Gitignore.java
  - starter-core/src/main/java/io/micronaut/starter/application/ContextFactory.java
  - starter-core/src/main/java/io/micronaut/starter/feature/validation/OneOfFeatureValidator.java
---

# Feature system

A **feature** is anything that changes the generated project: a library (`data-jdbc`), a build tool (the Gradle build itself), a test framework, a language, a `.gitignore`. Features are the unit users select in the Launch UI (`?features=a,b`) and in the CLI (`--features a,b`). All of them live in `starter-core/src/main/java/io/micronaut/starter/feature/**`, grouped into domain packages (`aws`, `azure`, `build`, `cache`, `database`, `email`, `function`, `json`, `messaging`, `security`, `server`, `test`, `view`, ... and community packages such as `agorapulse`, `camunda`, `jobrunr`).

## The `Feature` contract

`Feature` (`starter-core/src/main/java/io/micronaut/starter/feature/Feature.java`) is annotated `@Indexed(Feature.class)` and implementations are `@Singleton` beans. Key methods:

| Method | Purpose |
|---|---|
| `getName()` | Unique id used in URLs, CLI flags and `micronaut-cli.yml`. Duplicates fail fast in `BaseAvailableFeatures` (`"Duplicate feature found ..."`). |
| `getTitle()`, `getDescription()`, `getCategory()` | Shown by `GET /application-types/{type}/features` and `--list-features`. |
| `supports(ApplicationType)` | **Required.** Decides in which application types the feature is selectable. |
| `supports(Language / BuildTool / TestFramework)` | Optional narrowing; combined in `supports(ApplicationType, Options)`. |
| `isVisible()` | Hidden features (e.g. `gitignore`) cannot be chosen by users but can be added by defaults or other features. |
| `isPreview()`, `isCommunity()` | Flags surfaced to clients. Community features are libraries not maintained by the Micronaut Foundation (`src/main/docs/guide/communityFeature.adoc`). |
| `getOrder()` | Ordering by `FeaturePhase`: `LOWEST(-200)`, `LOW(-100)`, `DEFAULT(0)`, `INFRASTRUCTURE_AS_CODE(200)`, `LANGUAGE(300)`, `TEST(400)`, `BUILD_PLUGIN(400)`, `BUILD(600)`, `HIGH(700)`, `HIGHEST(800)`. |
| `processSelectedFeatures(FeatureContext)` | Phase 1 hook: add (`addFeature`, `addFeatureIfNotPresent`) or remove (`exclude(FeaturePredicate)`) other features. |
| `apply(GeneratorContext)` | Phase 2 hook: add templates, dependencies, build plugins, configuration, help links. |
| `getMicronautDocumentation()`, `getThirdPartyDocumentation()` | Links for the UI and generated README/help. |

### Notable sub-interfaces

- `DefaultFeature` — applied without being selected when `shouldApply(applicationType, options, selectedFeatures)` returns true and its `getTargetFramework()` matches `Options.getFramework()` (build features are exempt from the framework check).
- `OneOfFeature` — declares a mutually exclusive family via `getFeatureClass()`; `OneOfFeatureValidator` rejects more than one member (`"There can only be one of the following features selected: ..."`).
- Language/build-specific markers: `JavaSpecificFeature`, `KotlinSpecificFeature`, `GradleSpecificFeature`, `MavenSpecificFeature`, `PythonSpecificFeature`, `MinJdkFeature`, each backed by a validator in `feature/validation/`.
- `CommunityFeature`, `ThirdPartyLibraryFeature`, `InfrastructureAsCodeFeature`, `MultiProjectFeature`, `RequireKaptFeature` and others express cross-cutting properties.

## Feature universes per application type

`BaseAvailableFeatures` takes every `Feature` bean and keeps those where `supports(applicationType)` is true. One subclass exists per type, each a named singleton: `DefaultAvailableFeatures` (`@Named("default")`), `CliAvailableFeatures`, `FunctionAvailableFeatures`, `GrpcAvailableFeatures`, `MessagingAvailableFeatures` (`starter-core/src/main/java/io/micronaut/starter/application/`). Callers look them up with `Qualifiers.byName(type.getName())`. `getFeatures()` returns only visible features; `getAllFeatures()` includes hidden ones.

## Resolution lifecycle

```mermaid
stateDiagram-v2
  [*] --> Requested: names from API or CLI
  Requested --> Selected: findFeature(name, true) per name
  Selected --> WithDefaults: DefaultFeature.forEach adds defaults
  WithDefaults --> PreValidated: validatePreProcessing
  PreValidated --> Processed: processSelectedFeatures in order
  Processed --> Final: getFinalFeatures applies exclusions
  Final --> PostValidated: validatePostProcessing
  PostValidated --> Applied: GeneratorContext.applyFeatures
  Applied --> Rendered: TemplateRenderer writes templates
  Rendered --> [*]
```

1. **Lookup** — `ContextFactory.createFeatureContext` resolves each requested name, ignoring visibility, and throws `IllegalArgumentException` for unknown names.
2. **Option defaults** — language inferred from features, then build tool and test framework defaults (see [starter-core](starter-core.md)).
3. **Defaults** — `DefaultFeature.forEach` iterates all features of the universe (sorted by `OrderUtil.COMPARATOR.reversed()`) and adds those that should apply. The feature set is an identity set, so a default that is also selected is not duplicated.
4. **Processing** — `FeatureContext.processSelectedFeatures()` sorts by `getOrder()` and calls `processSelectedFeatures` on each feature. A feature added during iteration is inserted into the live list iterator *and* processed immediately.
5. **Exclusions** — `getFinalFeatures(consoleOutput)` drops features matched by any `FeaturePredicate`, printing the predicate's warning (surfaced as CLI warnings; discarded by the API's `ConsoleOutput.NOOP`).
6. **Apply** — `GeneratorContext.applyFeatures()` calls `apply` on the final set; at this point the set is immutable.

## Writing a feature

The simplest real example is `Gitignore` (`starter-core/src/main/java/io/micronaut/starter/feature/Gitignore.java`): a hidden `DefaultFeature` that always applies and adds a `RockerTemplate` rendering `.gitignore` at `Template.ROOT`.

A typical selectable feature:

1. Create a `@Singleton` class in the right domain package implementing `Feature` (or a domain base such as `DatabaseDriverFeature`, `TestFeature`, `EmailFeature`).
2. Implement `getName()`, `getTitle()`, `getDescription()`, `getCategory()` and `supports(ApplicationType)`.
3. In `apply`, call `generatorContext.addDependency(...)` using coordinates from `generatorContext.resolveCoordinate(artifactId)` or `MicronautDependencyUtils`, add configuration and templates (Rocker templates under `starter-core/src/rocker`).
4. If a library version is needed in generated builds, add it to `gradle/templates.versions.toml`; the build regenerates `StarterCoordinates`.
5. Add a Spock spec under `starter-core/src/test/groovy` (e.g. `CdkFeatureSpec.groovy` shows the pattern of asserting build-file content); end-to-end builds of generated projects are covered by the `test-*` modules.

Because features are DI beans, no registration is needed: they appear in the API, CLI completion and `--list-features` automatically.
