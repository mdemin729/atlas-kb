---
title: Flows
summary: Sequence diagrams of the key runtime scenarios — settings evaluation of a downstream build, binary compatibility check, BOM/catalog generation, and publishing to Maven Central (bundle API and Nexus staging).
order: 80
sources:
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautSharedSettingsPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/MicronautBuildSettingsExtension.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/compat/MicronautBinaryCompatibilityPlugin.java
  - micronaut-gradle-plugins/src/main/java/io/micronaut/build/compat/FindBaselineTask.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautBomPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MicronautParentPublishingPlugin.java
  - micronaut-gradle-plugins/src/main/groovy/io/micronaut/build/MavenCentralPublishTask.java
  - .github/workflows/release.yml
---

# Flows

All flows run inside the Gradle daemon of a downstream Micronaut repository (or, for the last one, of this repository's own release).

## Settings evaluation of a downstream build

```mermaid
sequenceDiagram
    participant gradle as Gradle
    participant shared as MicronautSharedSettingsPlugin
    participant ext as MicronautBuildSettingsExtension
    participant dv as MicronautDevelocityPlugin
    participant fs as gradle dir and buildSrc
    participant mc as Maven Central

    gradle->>shared: apply to settings
    shared->>shared: register InternalStateCheckingService
    shared->>ext: create micronautBuild extension
    ext->>fs: parse gradle/*.versions.toml
    ext-->>ext: micronautVersion, test and logging versions
    shared->>dv: apply
    dv->>dv: configure server, scans, build cache
    shared->>fs: write micronaut-build-version to buildSrc and build-logic gradle.properties
    gradle->>ext: settings script calls importMicronautCatalog()
    ext->>mc: resolve micronaut-core-bom catalog as mn
    gradle->>shared: settingsEvaluated
    shared->>shared: rename projects to micronaut-* if enabled
    gradle->>shared: projectsLoaded
    shared->>shared: set version and group, assert unique names
    opt Sonatype credentials present
        shared->>shared: apply nexus publish plugin on root
    end
```

Walkthrough: the settings plugin must read the TOML itself because catalogs are not available yet. Writing `micronaut-build-version` into `buildSrc`/`build-logic` keeps convention builds on the same plugin version. Details in [Settings plugins](components/settings-plugins.md).

## Binary compatibility check (`./gradlew check` on a module)

```mermaid
sequenceDiagram
    participant check as check task
    participant find as findBaseline
    participant url as ExternalURLService
    participant repo as repo1.maven.org
    participant res as detached resolver
    participant japi as japiCmp

    check->>find: depends on, via japiCmp
    find->>url: fetchFromURL maven-metadata.xml with retries
    url->>repo: GET group/artifact/maven-metadata.xml
    repo-->>url: release list
    url-->>find: bytes, cached per URI
    find->>find: pick previous release, write build/baseline.txt
    japi->>res: resolve group:artifact:baseline and @jar
    res->>repo: download baseline jar and deps
    japi->>japi: compare with jar or shadowJar, apply Micronaut rules
    alt no baseline archive resolved
        japi-->>check: fail and ask to rerun
    else compared
        japi-->>check: HTML report, fail on unaccepted errors
    end
```

Walkthrough: errors on `internal` packages or `@Internal` members become warnings; accepted changes come from `config/accepted-api-changes.json`. See [Publishing and binary compatibility](components/publishing-and-compat.md).

## BOM and catalog generation (`publish` on a `*-bom` project)

```mermaid
sequenceDiagram
    participant bom as MicronautBomPlugin
    participant conv as VersionCatalogConverter
    participant cat as generateCatalogAsToml
    participant pom as generatePomFile
    participant mc as Maven repositories
    participant chk as checkBom

    bom->>bom: afterEvaluate configureLate
    bom->>bom: add managed- constraints and boms- platforms
    bom->>bom: add constraints for publishable subprojects
    cat->>conv: populateModel
    conv->>mc: resolve catalogs and POMs of boms- entries
    conv->>conv: inline nested catalogs and BOMs, infer versions
    conv-->>cat: write libs.versions.toml variant
    pom->>pom: withXml replace versions by properties
    pom->>pom: append inlined properties and dependencies
    chk->>mc: download every referenced POM
    chk-->>bom: report missing or foreign-group entries
```

Walkthrough: aliases prefixed `managed-` and `boms-` in the project catalog drive what is published; the inlining log under `build/logs/` explains every include/exclude decision. See [BOM and version catalogs](components/bom-and-catalogs.md).

## Publishing a release

Two mechanisms coexist.

### Downstream Micronaut repositories: Central Publisher API bundle

```mermaid
sequenceDiagram
    participant ci as Release workflow
    participant sub as each subproject
    participant prep as prepareBundle
    participant task as publishToMavenCentral
    participant central as central.sonatype.com

    ci->>task: ./gradlew publishToMavenCentral
    task->>prep: depends on
    prep->>sub: publishAllPublicationsToBuildRepository
    sub-->>prep: signed artifacts in build/repo
    prep-->>task: maven-bundle tar.gz
    task->>central: POST /api/v1/publisher/upload
    central-->>task: deploymentId
    loop every 30 s, up to 100 times
        task->>central: POST /api/v1/publisher/status?id
        central-->>task: deploymentState
    end
```

The downstream workflow files themselves are not in this repository; the task wiring is in `MicronautParentPublishingPlugin`.

### This repository: Nexus staging

`.github/workflows/release.yml` runs on a published GitHub release: `micronaut-projects/github-actions/pre-release`, then decodes `GPG_FILE` into `secring.gpg` and runs `./gradlew publishToSonatype closeAndReleaseSonatypeStagingRepository` (nexus-publish plugin configured in `buildSrc/src/main/kotlin/io.micronaut.build.internal.parent.gradle.kts`), then `…/post-release`. Pushes to `master` / `N.N.x` branches run `./gradlew publish` after `check` (see [Development](development.md)).
