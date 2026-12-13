---
title: Architecture
summary: Structure of micronaut-build, the internal Gradle plugin suite for Micronaut repos - context, modules, plugin layering, design decisions and directory map.
order: 10
sources:
  - micronaut-gradle-plugins/build.gradle.kts
  - micronaut-kotlin-build-plugins/build.gradle.kts
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.gradle-plugin.gradle.kts
  - AGENTS.md
---

# Architecture

`micronaut-build` is not an application. It is a set of Gradle plugins (published to Maven Central under group `io.micronaut.build.internal`) that every other Micronaut repository applies to get uniform compilation, dependency management, quality, documentation and publishing behaviour. The README states they are "not intended to be used in user's projects".

## Context view

```mermaid
flowchart LR
    subgraph consumers["Micronaut repositories"]
        core["micronaut-core and modules"]
        boms["BOM / platform projects"]
    end
    subgraph this["micronaut-build"]
        gp["micronaut-gradle-plugins"]
        kp["micronaut-kotlin-build-plugins"]
    end
    mavenCentral["Maven Central / Sonatype"]
    develocity["develocity.micronaut.io"]
    github["GitHub API and git repos"]
    sonar["SonarQube"]
    core -->|"apply plugins from buildscript classpath"| gp
    boms --> gp
    core --> kp
    kp -->|"implementation dependency"| gp
    gp -->|"publishes artifacts"| mavenCentral
    gp -->|"build scans and remote cache"| develocity
    gp -->|"tags for release dropdown, git includes"| github
    gp -->|"reports"| sonar
```

Users are Micronaut maintainers and CI jobs. The plugins are loaded from the consumer's `buildscript` classpath (`io.micronaut.build.internal:micronaut-gradle-plugins:<version>`), see `README.md`.

## Containers / modules

| Module | Role | Evidence |
|---|---|---|
| `micronaut-gradle-plugins` | Main plugin suite: project, settings and docs plugins plus the docs engine | `micronaut-gradle-plugins/build.gradle.kts` |
| `micronaut-kotlin-build-plugins` | `kotlin`, `kotlin-kapt`, `kotlin-ksp` plugins; depends on `projects.micronautGradlePlugins` | `micronaut-kotlin-build-plugins/build.gradle.kts` |
| `buildSrc` | Convention plugins that build *this* repo (`io.micronaut.build.internal.gradle-plugin`, `parent`, `functional-testing`) and `VersionsWriterTask` | `buildSrc/src/main/kotlin/` |
| Functional test fixtures | Throwaway Gradle projects driven by Spock tests | `micronaut-gradle-plugins/src/functionalTest/gradle-projects/` |

See [Plugin catalog](components/plugin-catalog.md) for the plugin IDs and their composition.

## Plugin layering

Plugins compose by applying each other. The main chain, from the sources:

```mermaid
flowchart TD
    module["module (MicronautModulePlugin)"] --> baseModule["base-module"]
    baseModule --> common["common (MicronautBuildCommonPlugin)"]
    common --> base["base (MicronautBasePlugin)"]
    common --> quality["quality-checks"]
    common --> javaBase["java-base (MicronautBuildJavaBasePlugin)"]
    javaBase --> base
    base --> ext["MicronautBuildExtensionPlugin: micronautBuild extension"]
    bom["bom (MicronautBomPlugin)"] --> publishing["publishing"]
    bom --> compat["binary-compatibility-check"]
    bom --> ext
    publishing --> ext
    compat --> ext
    shared["shared.settings (MicronautSharedSettingsPlugin)"] --> develocity["develocity"]
    shared --> settingsExt["MicronautBuildSettingsPlugin"]
```

`MicronautBuildCommonPlugin` (`micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBuildCommonPlugin.groovy:24`) applies base + quality checks, then configures Java, dependencies (Micronaut BOM platform in a `globalBoms` configuration), IDEA, Spotless license headers and test-logger. `MicronautModulePlugin` adds `micronaut-inject-java` as annotation processor, `micronaut-inject` as `api`, and the test framework dependencies (Spock or JUnit 6 via `micronautBuild.testFramework`).

## Key design decisions

- **Generated default versions.** `micronautBuildPlugin { versionsMap }` feeds `VersionsWriterTask`, which generates `io.micronaut.build.utils.DefaultVersions` (Groovy, Spock, logback, nullaway, ...) from `gradle/libs.versions.toml`. Consumers can still override via their own `libs`/`mn`/`mnTest`/`mnLogging` catalogs or properties (`versionProviderOrDefault`).
- **Settings plugin resolves the Micronaut version early.** Because the `libs` catalog does not exist at settings time, `MicronautBuildSettingsExtension` parses `gradle/*.versions.toml` itself with `LenientVersionCatalogParser` (`micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildSettingsExtension.java:157`) and falls back to `micronautVersion` Gradle properties.
- **Lazy, configuration-cache-friendly API.** Provider API everywhere; `AGENTS.md` forbids network work at configuration time.
- **Toolchains are opt-in.** Default is source/target compatibility on the current JDK; `USE_GRADLE_TOOLCHAINS` enables toolchains (`README.md`). Default `javaVersion` is 25 (`MicronautBuildExtension.DEFAULT_JAVA_VERSION`).
- **BOM from a version catalog.** Catalog aliases prefixed `managed-`/`boms-` become BOM entries; nested catalogs can be inlined (see [BOM and catalogs](components/bom-and-version-catalogs.md)).
- **Signing is skipped for `-SNAPSHOT` or `-PskipSigning`** (`MicronautPublishingPlugin.shouldSign`).
- **Compiled against Gradle's Groovy 4**, while the produced projects use Groovy 5: tests pin a Groovy-4 Spock (`micronaut-gradle-plugins/build.gradle.kts:40`).

## Directory map

| Path | Contents |
|---|---|
| `micronaut-gradle-plugins/src/main/java/io/micronaut/build/` | Core plugins and extensions; subpackages `catalogs`, `compat`, `desugar`, `docs`, `info`, `nullaway`, `pom`, `python`, `utils` |
| `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/` | Groovy/Java plugins (common, module, bom, docs, publishing, compat, pom, graalvm, aot) |
| `micronaut-gradle-plugins/src/main/groovy/io/micronaut/docs/` | Asciidoc documentation engine and macros, see [Docs engine](components/docs-engine.md) |
| `micronaut-gradle-plugins/src/main/template/` | Shared guide CSS/JS/fonts, packed into `grails-doc-files.jar` |
| `micronaut-gradle-plugins/src/functionalTest/` | Spock functional tests and `gradle-projects/` fixtures |
| `micronaut-kotlin-build-plugins/src/main/java/io/micronaut/build/kotlin/` | Kotlin plugins |
| `.github/workflows/` | `gradle.yml` (CI + snapshot publish), `release.yml`, `update-gradle-wrapper.yml` |
