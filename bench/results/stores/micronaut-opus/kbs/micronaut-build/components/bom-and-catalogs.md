---
title: BOM and version catalogs
summary: How the bom plugin turns a project's libs.versions.toml (managed-/boms- aliases) into a published Maven BOM plus Gradle version catalog, including nested catalog/BOM inlining, POM checks and catalog update tasks.
order: 50
sources:
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBomPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/pom/MicronautBomExtension.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/pom/VersionCatalogConverter.groovy
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/pom/CheckPomAction.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/pom/PomCheckerUtils.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/compat/VersionCatalogCompatibilityCheck.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/catalogs/MicronautVersionCatalogUpdatePlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/catalogs/tasks/VersionCatalogUpdate.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/catalogs/internal/LenientVersionCatalogParser.java
---

# BOM and version catalogs

Every Micronaut module repository publishes a `micronaut-<name>-bom` artifact that is both a Maven BOM (`pom` packaging with `<dependencyManagement>`) and a Gradle version catalog (`.toml` variant). `MicronautBomPlugin` (`io.micronaut.build.internal.bom`) generates both from the repository's own `gradle/libs.versions.toml`. The repository's `AGENTS.md` marks this area as high impact and asks for focused tests (`src/test/groovy/io/micronaut/build/catalogs/`, functional fixtures such as `src/functionalTest/gradle-projects/test-bom-module`).

## Catalog naming convention

The plugin decides what goes into the BOM by alias prefix in the project catalog (default catalog `libs`, configurable with `micronautBom.catalogName`):

| Alias prefix in TOML | Effect |
|---|---|
| `managed-<name>` | Added as a **dependency constraint** on the platform's `api` configuration; the POM gets property `<name with dots>.version` and the dependency's `<version>` becomes `${…version}` |
| `boms-<name>` | Added as an imported **platform** (`<scope>import</scope>` in the POM) and to the `inlinedCatalogs` / `allBoms` configurations for inlining |
| anything else | Only used to build the project, not published |

Version aliases `managed-*` become POM `<properties>`. Property names are derived by splitting camelCase / dashes into dots (`toPropertyName`), overridable with `catalogToPropertyNameOverrides` for legacy names.

Project modules are added automatically: every subproject that is not excluded and (with `inferProjectsToInclude`, default `true`) applies `MicronautPublishingPlugin` gets a constraint `<group>:<micronaut-name>:<version>` and shares the property `micronaut.<mainProjectId>.version`, where `mainProjectId` is the root project name without `-parent`, dashes → dots (overridable with `propertyName`). The default exclusion spec drops projects whose name contains `bom`, starts with `test-suite`, or has subprojects; `extraExcludedProjects` adds more.

## Generation pipeline

```mermaid
flowchart TD
    toml["gradle/libs.versions.toml"]
    conv["VersionCatalogConverter<br/>parses TOML, populates catalog builder"]
    constraints["javaPlatform api<br/>constraints + platforms"]
    inline["maybeInlineNestedCatalogs<br/>+ inlineRegularBoms"]
    infer["performVersionInference<br/>inferredManagedDependencies"]
    catalogOut["generateCatalogAsToml<br/>published .toml variant"]
    pom["generatePomFileForMavenPublication<br/>withXml rewrite"]
    log["build/logs/inlining-*.log"]
    checkBom["checkBom / checkPom<br/>PomChecker"]
    compat["checkVersionCatalogCompatibility"]

    toml --> conv
    toml --> constraints
    conv --> inline
    inline --> infer
    infer --> catalogOut
    constraints --> pom
    inline --> pom
    inline --> log
    pom --> checkBom
    catalogOut --> compat
```

Steps (`MicronautBomPlugin.configureLate`, `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBomPlugin.java:281`):

1. Applies `java-platform` (with `allowDependencies()`), `version-catalog`, `publishing`, dependency-resolution conventions and `binary-compatibility-check`.
2. Publication `maven` gets artifactId `micronaut-<project>` (via `MicronautPlugin.moduleNameOf`), packaging `pom`, from component `javaPlatform`. If `publishCatalog` (default `true`) the catalog variant is added to `javaPlatform` mapped to Maven scope `compile`/optional, and with `includeBomInCatalog` the BOM itself appears in the catalog.
3. POM `withXml`: replaces versions of managed/bom dependencies and project modules by `${property}` references, appends properties collected during inlining, appends inlined dependencies, sorts properties, and moves `import`-scoped entries last.
4. When `generateCatalogAsToml` runs, `VersionCatalogConverter.populateModel()` triggers `afterBuildingModel`, which:
   - checks every constraint has a version (`InvalidUserDataException` otherwise);
   - inlines nested catalogs and BOMs (below), logging decisions to `build/logs/inlining-<timestamp>.log`;
   - performs version inference;
   - logs unresolved inlining dependencies as a warning.

### Nested catalog inlining
With `inlineNestedCatalogs` (default `true`), each catalog published by an imported `boms-*` BOM is parsed with `LenientVersionCatalogParser`; its libraries, plugins and versions are copied into the generated catalog unless an alias already exists (with a warning naming the sources). This gives users type-safe accessors for transitively-managed libraries without importing every catalog. A `.pom` that has a matching catalog is ignored for regular inlining.

With `inlineRegularBOMs` (default `false`) BOMs that publish no catalog are expanded with Maven's `DefaultModelBuilder` (configured by hand in `createMavenModelBuilder`, resolving parents via `SimpleMavenModelResolver`) and their `dependencyManagement` entries become aliases named from the normalised artifact id (`convertToAlias`). `boms-*` entries found inside inlined catalogs are resolved recursively through the `extraBomsInlining` configuration.

Include/exclude: `inlinedAliases` and `excludeFromInlining` (keyed by the inlined artifact's base name, `*` for all; `excludedInlinedAliases` is shorthand for `*`), entries ending in `*` are prefixes. `shouldInclude` documents every outcome with a reason string written to the log.

### Version inference
`inferredManagedDependencies` lists `group:artifact` → alias for modules that should be managed but whose version is taken from what Gradle resolves: all catalog libraries with versions are resolved in `bomVersionInference`, and matching modules are added as versions, libraries, POM properties and POM dependencies. A listed module missing from the graph fails the build.

## POM validation (`checkPom`, `checkBom`)

`PomCheckerUtils.registerPomChecker` registers a `PomChecker` task that runs `CheckPomAction` in a worker. It verifies that (`micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/pom/CheckPomAction.java:40`):

- every dependency in the POM exists in a repository (downloaded via `PomDownloader` from the project's Maven repositories, defaulting to `https://repo.maven.apache.org/maven2/`, with snapshot metadata handling and retry-after support);
- for a BOM, managed dependencies belong to the BOM's group, and the BOM doesn't import other BOMs.

Violations can be suppressed through `micronautBom.suppressions` / `micronautBuild.bomSuppressions` (`BomSuppressions`). On BOM projects, `checkPom` is an alias that depends on `checkBom`.

## Catalog compatibility

On BOM projects the binary-compatibility plugin registers `checkVersionCatalogCompatibility` (`VersionCatalogCompatibilityCheck`), comparing the generated TOML against the previous release's `@toml` artifact and reporting to `build/reports/version-catalog-compatibility.txt`. Accepted regressions come from `suppressions.acceptedVersionRegressions` / `acceptedLibraryRegressions`. See [Publishing and binary compatibility](publishing-and-compat.md).

## Catalog updates (`version-catalog-updates`)

`MicronautVersionCatalogUpdatePlugin` (root project only — throws otherwise) registers:

| Task | Behaviour |
|---|---|
| `updateVersionCatalogs` (`VersionCatalogUpdate`) | Reads `gradle/*.versions.toml`, fetches `maven-metadata.xml` from each Maven repository of the project, writes updated catalogs to `build/catalogs-update`. Rejects qualifiers `alpha, beta, rc, cr, m, preview, b, ea`; minor updates allowed, major not, by default. |
| `useLatestVersions` | Copies the updated catalogs back into `gradle/` |
| `dependencyUpdates` | No-op compatibility task |

In practice Micronaut repositories rely on Renovate (see `.github/renovate.json`); the deprecated tasks in `dependency-updates` say so explicitly.

## Settings-side catalog handling

Importing BOMs as catalogs (`mn`, `mnTest`, `mnLogging`, `mnAws`…) and `override.*` properties are done by the settings extension — see [Settings plugins](settings-plugins.md#the-micronautbuild-settings-extension).
