---
title: Architecture
summary: C4-style view of micronaut-build — two published Gradle plugin artifacts, the plugin layering (settings → base → common → module/bom/parent), external systems, and directory layout.
order: 10
sources:
  - settings.gradle.kts
  - build.gradle.kts
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.gradle-plugin.gradle.kts
  - buildSrc/src/main/kotlin/io.micronaut.build.internal.parent.gradle.kts
  - micronaut-gradle-plugins/build.gradle.kts
  - micronaut-kotlin-build-plugins/build.gradle.kts
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBaseModulePlugin.groovy
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBuildCommonPlugin.groovy
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautSharedSettingsPlugin.java
---

# Architecture

micronaut-build is not a service: it is a **build-time library** — a suite of Gradle plugins that the Micronaut framework repositories (micronaut-core, micronaut-data, micronaut-aws, …) apply to standardise compilation, testing, quality checks, BOM/version-catalog generation, publishing to Maven Central and user-guide generation. Nothing here runs in production; everything runs inside a Gradle daemon of a downstream build.

## Context view

```mermaid
flowchart LR
    dev["Micronaut maintainers<br/>and CI workflows"]
    subgraph downstream["Downstream Micronaut repositories"]
        settingsGradle["settings.gradle<br/>applies io.micronaut.build.shared.settings"]
        buildScripts["build scripts / buildSrc<br/>apply io.micronaut.build.internal.*"]
    end
    mb["micronaut-build plugins<br/>(this repository)"]
    central["Maven Central<br/>repo1.maven.org, central.sonatype.com"]
    ossrh["Sonatype OSSRH staging API"]
    gh["GitHub API<br/>api.github.com"]
    dv["Develocity<br/>develocity.micronaut.io"]
    sonar["SonarCloud<br/>sonarcloud.io"]
    gitrepos["github.com/micronaut-projects/*.git"]

    dev --> downstream
    settingsGradle --> mb
    buildScripts --> mb
    mb -->|"resolve deps, find baseline,<br/>check POMs, upload bundle"| central
    mb -->|"nexus publish / staging"| ossrh
    mb -->|"GET /repos/{slug}/tags"| gh
    mb -->|"build scans, remote cache"| dv
    mb -->|"sonar analysis config"| sonar
    mb -->|"includeGit source deps"| gitrepos
```

The plugins themselves are resolved by downstream builds from Maven Central under group `io.micronaut.build.internal` (see [Interfaces](interfaces.md)).

## Container view: the two published artifacts

| Gradle project | Published artifact | Contents | Depends on |
|---|---|---|---|
| `micronaut-gradle-plugins` | `io.micronaut.build.internal:micronaut-gradle-plugins` | All core plugins (21 plugin IDs), the docs engine (`io.micronaut.docs.*`), and the bundled `grails-doc-files.jar` of guide templates | Spotless, Sonar, japicmp, Develocity, nexus-publish, GraalVM native build tools, Asciidoctorj, Maven model builder, includegit, errorprone plugin, … (`micronaut-gradle-plugins/build.gradle.kts`) |
| `micronaut-kotlin-build-plugins` | `io.micronaut.build.internal:micronaut-kotlin-build-plugins` | `kotlin`, `kotlin-kapt`, `kotlin-ksp` plugins | `micronaut-gradle-plugins` plus the Kotlin JVM, Kapt and KSP Gradle plugins (`micronaut-kotlin-build-plugins/build.gradle.kts`) |
| `buildSrc` | not published | Convention plugins used to build this repository itself (`io.micronaut.build.internal.gradle-plugin`, `…parent`, `…functional-testing`) and `VersionsWriterTask` | — |

Kotlin plugins are split into a separate artifact so that the Kotlin Gradle plugin is not forced onto the classpath of every Micronaut build. `MicronautBuildKotlinBasePlugin` (which lives in the core artifact) configures Kotlin's `jvmTarget` purely by reflection for the same reason — see the comment in `micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildKotlinBasePlugin.java:23`.

## Component view: plugin layering

Plugins are composed by applying each other. The diagram shows the main "apply" edges (arrow = "applies").

```mermaid
flowchart TD
    shared["shared.settings<br/>MicronautSharedSettingsPlugin"]
    settingsP["MicronautBuildSettingsPlugin<br/>micronautBuild settings ext"]
    develocity["develocity<br/>MicronautDevelocityPlugin"]
    base["base<br/>MicronautBasePlugin"]
    javaBase["java-base"]
    common["common<br/>MicronautBuildCommonPlugin"]
    quality["quality-checks"]
    baseModule["base-module"]
    module["module"]
    aot["aot-module"]
    bom["bom<br/>MicronautBomPlugin"]
    pub["publishing"]
    compat["binary-compatibility-check"]
    parent["parent"]
    docs["docs"]
    reporting["quality-reporting"]
    parentPub["parent-publishing"]

    shared --> settingsP
    shared --> develocity
    common --> base
    common --> javaBase
    common --> quality
    baseModule --> common
    baseModule --> pub
    baseModule --> compat
    module --> baseModule
    aot --> baseModule
    bom --> pub
    bom --> compat
    parent --> docs
    parent --> reporting
    parent --> parentPub
```

`base-module` additionally applies `dependency-updates`, `SonatypeConfigurationPlugin` (OSS Index scan), `MicronautModuleInfoPlugin`, optional `nullaway` and the lambda-desugaring trial (`micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBaseModulePlugin.groovy:22`). `base` applies the dependency-resolution conventions, creates the `micronautBuild` project extension, and wires `ConfigurationPropertiesPlugin`, `AggregatedJavadocParticipantPlugin` and `NativeImageSupportPlugin` (`micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBasePlugin.groovy:33`).

Typical downstream usage:

| Where in a downstream build | Plugin(s) applied |
|---|---|
| `settings.gradle` | `io.micronaut.build.shared.settings` |
| root `build.gradle` | `io.micronaut.build.internal.parent` (docs, quality-reporting, parent-publishing) |
| library subproject | `io.micronaut.build.internal.module` (or `base-module` for non-DI libraries, `aot-module` for AOT extensions) |
| `*-bom` subproject | `io.micronaut.build.internal.bom` |
| Kotlin subproject | additionally `io.micronaut.build.internal.kotlin` / `kotlin-kapt` / `kotlin-ksp` |
| `test-suite-python` | `io.micronaut.build.internal.python` |

Component pages: [Settings plugins](components/settings-plugins.md), [Module conventions](components/module-conventions.md), [BOM and version catalogs](components/bom-and-catalogs.md), [Publishing and binary compatibility](components/publishing-and-compat.md), [Documentation plugin](components/docs.md).

## Key design decisions

### Settings plugin as the entry point
`io.micronaut.build.shared.settings` is applied in `settings.gradle`, so the plugin classes load in the settings classloader — above every project classloader. This lets it parse `gradle/*.versions.toml` itself (the `libs` catalog does not exist yet at settings time) to determine the Micronaut version, import `mn`/`mnTest`/`mnLogging` catalogs, set version/group on every project, rename projects to `micronaut-*`, and configure Develocity. The same classloader position is why Kotlin integration must use reflection.

### `micronautBuild` registers once per build and checks the settings plugin
`MicronautBaseModulePlugin.assertSettingsPluginApplied` and `MicronautSharedSettingsPlugin` both register the shared build service `InternalStateCheckingService` with a flag recording who registered it first, enabling a check that the settings plugin was applied (`micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBaseModulePlugin.groovy:56`).

### Default versions are generated at build time
`buildSrc`'s `VersionsWriterTask` turns `versionsMap` entries from `gradle/libs.versions.toml` into a generated `io.micronaut.build.utils.DefaultVersions` class (and `io.micronaut.build.kotlin.DefaultVersions`), e.g. `SPOCK_VERSION`, `MICRONAUT_BUILD_VERSION`. Plugins fall back to these when a downstream catalog or `gradle.properties` does not specify a version (`VersionHandling.versionProviderOrDefault`, `micronaut-gradle-plugins/src/main/java/io/micronaut/build/utils/VersionHandling.java:73`).

### Version lookup order
For a library alias, `VersionHandling` checks the named catalogs (default `libs`, sometimes `mn`, `mnTest`, `mnLogging`) for `alias` and then `managed.alias`, then the Gradle property `<camelCase>Version`, then the generated default.

### Strict guardrails over silent behaviour
Many plugins fail fast: a `projectVersion` not starting with a digit (`MicronautBasePlugin`), a resolved `micronaut-core` whose major.minor differs from the declared Micronaut version (`MicronautBuildCommonPlugin.groovy:146`), `enforcedPlatform = true`, importing the platform BOM into a module build (cycle), duplicate project names, BOM constraints without versions.

### No network during configuration
Network access (GitHub tags, Maven metadata, POM downloads, Central uploads) lives in tasks and Gradle build services (`GitHubApiService`, `ExternalURLService`) that serialise and cache requests per host. `AGENTS.md` makes this a repository rule.

## Directory layout

| Path | Role |
|---|---|
| `buildSrc/src/main/kotlin/` | Conventions to build this repo; `MicronautBuildPluginExtension.definePlugin` maps short names to `io.micronaut.build.internal.<name>` IDs |
| `buildSrc/src/main/java/io/micronaut/internal/VersionsWriterTask.java` | Generates `DefaultVersions` classes |
| `micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/` | Plugins written in Groovy or Java (both compiled by the Groovy joint compiler): common, module, docs, bom, publishing, `compat/`, `pom/`, `docs/`, `graalvm/`, `aot/` |
| `micronaut-gradle-plugins/src/main/java/io/micronaut/build/` | Java-only plugins and helpers: settings, develocity, quality, `catalogs/`, `python/`, `desugar/`, `info/`, `nullaway/`, `utils/` |
| `micronaut-gradle-plugins/src/main/groovy/io/micronaut/docs/` | Asciidoc/gdoc documentation engine and Asciidoctor macros |
| `micronaut-gradle-plugins/src/main/template/` | CSS/JS/fonts/layout packaged as `grails-doc-files.jar` inside the plugin jar |
| `micronaut-gradle-plugins/src/test/` | Spock unit tests |
| `micronaut-gradle-plugins/src/functionalTest/` | Gradle TestKit functional tests and fixture builds under `gradle-projects/` |
| `micronaut-kotlin-build-plugins/src/main/java/` | Three Kotlin plugins |
| `.github/workflows/` | CI (`gradle.yml`), release (`release.yml`) |
