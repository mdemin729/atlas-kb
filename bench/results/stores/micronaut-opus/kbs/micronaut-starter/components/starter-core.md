---
title: starter-core (generator engine)
summary: The micronaut-starter-core library - ProjectGenerator, ContextFactory, GeneratorContext, options enums, build model, Rocker templates and output handlers.
order: 30
sources:
  - starter-core/build.gradle
  - starter-core/src/main/java/io/micronaut/starter/application/generator/DefaultProjectGenerator.java
  - starter-core/src/main/java/io/micronaut/starter/application/generator/GeneratorContext.java
  - starter-core/src/main/java/io/micronaut/starter/application/ContextFactory.java
  - starter-core/src/main/java/io/micronaut/starter/application/ApplicationType.java
  - starter-core/src/main/java/io/micronaut/starter/options/Language.java
  - starter-core/src/main/java/io/micronaut/starter/options/BuildTool.java
  - starter-core/src/main/java/io/micronaut/starter/build/dependencies/DefaultCoordinateResolver.java
  - starter-core/src/main/java/io/micronaut/starter/util/VersionInfo.java
  - starter-core/src/main/java/io/micronaut/starter/diff/FeatureDiffer.java
---

# starter-core (generator engine)

`starter-core` is the published library `io.micronaut.starter:micronaut-starter-core` (`README.md`, `src/main/docs/guide/starterImpls.adoc`). Everything that decides *what* a generated Micronaut project contains lives here; the API and CLI are thin adapters around it. The feature mechanism is large enough to have its own page: [Feature system](feature-system.md).

## Public surface

| Type | Location | Role |
|---|---|---|
| `ProjectGenerator` / `DefaultProjectGenerator` | `application/generator/` | Entry point: `createGeneratorContext(...)` and `generate(...)` |
| `ContextFactory` | `starter-core/src/main/java/io/micronaut/starter/application/ContextFactory.java` | Builds `FeatureContext` and `GeneratorContext`, runs validators |
| `GeneratorContext` | `starter-core/src/main/java/io/micronaut/starter/application/generator/GeneratorContext.java` | Mutable model the features write into: templates, dependencies, build plugins, configuration, profiles, help links |
| `ApplicationType` | `starter-core/src/main/java/io/micronaut/starter/application/ApplicationType.java` | `DEFAULT`, `CLI`, `FUNCTION`, `GRPC`, `MESSAGING` (names lower-cased in URLs: `default`, `cli`, ...) |
| `Options` and enums | `options/` | `Language` (`JAVA`, `GROOVY`, `KOTLIN`, `PYTHON`), `BuildTool` (`GRADLE`, `GRADLE_KOTLIN`, `MAVEN`, `PYRONAUT`), `TestFramework` (`JUNIT`, `SPOCK`, `KOTEST`, `PYTEST`), `JdkVersion` |
| `Project` | `application/Project.java` | Parsed project name/package (`NameUtils.parse`) |
| `OutputHandler` implementations | `io/` | `ZipOutputHandler`, `MapOutputHandler`, `FileSystemOutputHandler` |
| `FeatureDiffer` | `starter-core/src/main/java/io/micronaut/starter/diff/FeatureDiffer.java` | Unified diff between a base project and one with extra features |
| `Generated`, `SelectedFeature` | `analytics/` | Analytics payload sent by the API |
| `GitHubApiClient` | `client/github/v3/` | Declarative HTTP client for GitHub API v3 (service id `github-api-v3`) |
| `VersionInfo` | `starter-core/src/main/java/io/micronaut/starter/util/VersionInfo.java` | Starter, Micronaut platform and core versions |

## Generation pipeline

`DefaultProjectGenerator` (`starter-core/src/main/java/io/micronaut/starter/application/generator/DefaultProjectGenerator.java`) does three things:

1. **Pick the feature universe.** `createGeneratorContext` looks up the `AvailableFeatures` bean qualified by the application type name (e.g. `@Named("default")` on `DefaultAvailableFeatures`).
2. **Resolve features and options** via `ContextFactory.createFeatureContext` then `createGeneratorContext`:
   - unknown feature names raise `IllegalArgumentException("The requested feature does not exist: ...")` (front ends map this to HTTP 400 or a CLI error);
   - language is inferred from features if not given, else `Language.DEFAULT_OPTION`; build tool and test framework default from `Language.getDefaults()` (Java/Kotlin → JUnit + `GRADLE_KOTLIN`, Groovy → Spock + `GRADLE_KOTLIN`, Python → Pytest + `PYRONAUT`);
   - all applicable `DefaultFeature`s are added;
   - `FeatureValidator.validatePreProcessing`, then `ProjectNameValidator`, feature processing, and `validatePostProcessing`.
3. **Render.** `generate` adds a `micronaut-cli.yml` Rocker template when the target framework is Micronaut (this file is what the CLI later reads to enable code-gen commands), calls `generatorContext.applyFeatures()`, and renders every template through a `TemplateRenderer` bound to the chosen `OutputHandler`. The first render error is rethrown.

## Templates

`starter-core/src/main/java/io/micronaut/starter/template/` holds template types: `RockerTemplate`, `StringTemplate`, `URLTemplate`, `BinaryTemplate` (e.g. wrapper JARs), `YamlTemplate`, `PropertiesTemplate`, `TomlTemplate`, `Config4kTemplate`. Rocker sources live under `starter-core/src/rocker` and are compiled at build time by the `nu.studer.rocker` plugin into `src/generated/rocker` with `optimize = true` and `discardLogicWhitespace = true` (`starter-core/build.gradle`). The API home page itself is a Rocker template (`starter-core/src/rocker/io/micronaut/starter/rocker/template/api/starterApi.rocker.raw`).

## Build model and dependency coordinates

- `build/gradle/` and `build/maven/` model build files (`GradleBuild`, `MavenBuild`, plugins, repositories, scopes); build features render them.
- `build/dependencies/` defines `Dependency`, `Coordinate`, `Scope`, `Phase`, `Priority`. `GeneratorContext.resolveCoordinate(artifactId)` delegates to `DefaultCoordinateResolver`, which asks every `CoordinateResolver` bean in turn.
- `DefaultPomDependencyVersionResolver` serves coordinates from `StarterCoordinates.ALL_COORDINATES`, a class generated at build time from `gradle/templates.versions.toml` (aliases starting with `bom-` are marked as POM/BOM). To bump a library version in generated projects, edit that TOML file.
- Repositories added to generated builds include `MavenCentral`, `MavenLocal`, `S01SonatypeSnapshots` and `CentralSnapshotRepository` (snapshots are used when the Micronaut version is a snapshot — exact rule in `DefaultRepositoryResolver`, not traced here).

## Version information

`VersionInfo` reads `/micronaut-versions.properties` (written by the `micronautVersionInfo` task in `starter-core/build.gradle` from `micronautVersion`, `micronautCoreVersion` and selected BOM properties). If the file is missing it falls back to `"5.0.0"`. The starter version comes from the JAR manifest `Implementation-Version`.

## Feature diffing

`FeatureDiffer.produceDiff` generates the project twice into `MapOutputHandler`s — once with no selected features, once with the real `GeneratorContext` — and emits unified diffs (via `java-diff-utils`) for changed/added files. Used by `GET /diff/...` and the CLI `feature-diff` command.

## Notable dependencies

`rocker-runtime`, `micronaut-inject`, `micronaut-http-client`, `micronaut-serde-jackson`, `java-diff-utils`, `org.eclipse.jgit` (used by `GitHubUtil.initAndPushToGitHubRepository`), `snakeyaml`, `com.typesafe:config`, `commons-compress`, `micronaut-test-resources-build-tools` (`starter-core/build.gradle`).

## starter-aws-cdk

The small sibling library `starter-aws-cdk` (`io.micronaut.starter:micronaut-starter-aws-cdk`) depends on `starter-core` and `software.amazon.awscdk:aws-cdk-lib`. `MicronautFunction.create(applicationType, graalVMNative, scope, id)` (`starter-aws-cdk/src/main/java/io/micronaut/aws/cdk/function/MicronautFunction.java`) returns a CDK `Function.Builder` with runtime `PROVIDED_AL2023` for native images or `JAVA_21` otherwise, and the Micronaut Lambda handler for `DEFAULT` apps. Generated projects with the `aws-cdk` feature depend on it (`starter-core/src/main/java/io/micronaut/starter/feature/aws/Cdk.java`).
